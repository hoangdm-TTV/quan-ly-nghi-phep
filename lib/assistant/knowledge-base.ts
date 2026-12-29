import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { asksAboutApprover, normalizeQuestion, normalizeText } from "@/lib/assistant/understand";
import type { UserRole } from "@/lib/types/user";

const KNOWLEDGE_DIR = path.join(process.cwd(), "docs");
const SUPPORTED_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".csv"]);
const MAX_CHUNK_CHARS = 1800;
const MAX_RESULTS = 6;
/** Bỏ đoạn có điểm < 40% đoạn tốt nhất: đoạn lạc đề làm AI trả lời lan man. */
const RELATIVE_SCORE_CUTOFF = 0.4;
/** Tổng ký tự tài liệu gửi AI (giữ prompt gọn, trả lời nhanh và đúng trọng tâm). */
const MAX_TOTAL_CHARS = 4500;
/** Đọc lại docs/ sau mỗi khoảng này (sửa tài liệu không cần khởi động lại server). */
const CACHE_MS = 60_000;
const STOP_WORDS = new Set([
  "va", "la", "cua", "cho", "toi", "minh", "ban", "co", "khong", "duoc", "gi", "nao",
  "nhu", "the", "mot", "cac", "nhung", "nay", "do", "khi", "thi", "hay", "can", "muon",
  "xin", "lam", "giup", "voi", "nhe", "a", "o", "di", "em", "anh", "chi", "boi", "vi",
  "tai", "trong", "tren", "duoi", "sau", "truoc", "them", "hay", "la", "du", "roi",
]);

const FAQ_PREFIX = "docs/faq/";
/**
 * Chỉ tài liệu viết cho người dùng mới được đưa vào câu trả lời: FAQ và các file docs/HUONG-DAN*.
 * Tài liệu kỹ thuật nội bộ để trong docs/ (vd. báo cáo phân tích mã nguồn, có nhắc lỗ hổng cũ) không được tra.
 */
const isUserDocument = (source: string) => source.startsWith(FAQ_PREFIX) || source.startsWith("docs/HUONG-DAN");
/** FAQ Nhân viên đúng với mọi vai trò khi họ tạo đơn cho chính mình → ai cũng tra được. */
const SHARED_FAQ = `${FAQ_PREFIX}staff.md`;
/** Điểm cộng cho FAQ đúng vai trò để ưu tiên câu trả lời theo quyền của người hỏi. */
const OWN_ROLE_FAQ_BONUS = 6;
const ROLE_FAQ_FILES: Record<UserRole, string> = {
  STAFF: "staff.md",
  TEAM_LEAD: "team-lead.md",
  MANAGER: "manager.md",
  ACCOUNTANT: "accountant.md",
  ADMIN: "admin.md",
  DIRECTOR: "director.md",
  SECURITY: "security.md",
};

type KnowledgeChunk = {
  source: string;
  heading: string;
  text: string;
};

function searchTerms(text: string): string[] {
  return Array.from(new Set(normalizeQuestion(text).split(" ").filter((term) => term.length > 1 && !STOP_WORDS.has(term))));
}

async function listKnowledgeFiles(directory: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const nested = await Promise.all(entries.map(async (entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listKnowledgeFiles(fullPath);
    if (entry.isFile() && SUPPORTED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) return [fullPath];
    return [];
  }));
  return nested.flat().sort((a, b) => a.localeCompare(b, "vi"));
}

function splitDocument(source: string, content: string): KnowledgeChunk[] {
  const sections: Array<{ heading: string; lines: string[] }> = [];
  const headingStack: string[] = [];
  let currentLines: string[] = [];
  let currentHeading = source;

  const flush = () => {
    if (currentLines.some((line) => line.trim())) {
      sections.push({ heading: currentHeading, lines: currentLines });
    }
    currentLines = [];
  };

  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (match) {
      flush();
      const level = match[1].length;
      headingStack.length = level - 1;
      headingStack[level - 1] = match[2].trim();
      currentHeading = headingStack.filter(Boolean).join(" › ");
    } else {
      currentLines.push(line);
    }
  }
  flush();
  if (sections.length === 0 && content.trim()) sections.push({ heading: source, lines: [content] });

  const chunks: KnowledgeChunk[] = [];
  for (const section of sections) {
    const paragraphs = section.lines.join("\n").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
    let buffer = "";
    const add = (text: string) => {
      chunks.push({ source, heading: section.heading, text: text.trim() });
    };

    for (const paragraph of paragraphs) {
      // Mỗi cặp hỏi–đáp là một đoạn riêng, câu hỏi làm tiêu đề: tìm trúng hơn và không kéo theo câu không liên quan.
      const faqQuestion = paragraph.match(/^\*\*H:\*\*\s*(.+)/)?.[1];
      if (faqQuestion && paragraph.length <= MAX_CHUNK_CHARS) {
        if (buffer) { add(buffer); buffer = ""; }
        chunks.push({ source, heading: `${section.heading} › ${faqQuestion.trim()}`, text: paragraph });
        continue;
      }
      if (paragraph.length > MAX_CHUNK_CHARS) {
        if (buffer) { add(buffer); buffer = ""; }
        for (let offset = 0; offset < paragraph.length; offset += MAX_CHUNK_CHARS) {
          add(paragraph.slice(offset, offset + MAX_CHUNK_CHARS));
        }
        continue;
      }
      if (buffer && buffer.length + paragraph.length + 2 > MAX_CHUNK_CHARS) {
        add(buffer);
        buffer = paragraph;
      } else {
        buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
      }
    }
    if (buffer) add(buffer);
  }
  return chunks;
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let offset = 0;
  while ((offset = haystack.indexOf(needle, offset)) !== -1) {
    count += 1;
    offset += needle.length;
  }
  return count;
}

/** Từ xuất hiện trong ít đoạn (vd. "chữ ký", "mật khẩu") quan trọng hơn từ có ở khắp nơi (vd. "đơn", "nhân viên"). */
function termWeights(chunks: IndexedChunk[], terms: string[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const term of terms) {
    const padded = ` ${term} `;
    const df = chunks.reduce((count, chunk) => count + (chunk.body.includes(padded) || chunk.heading.includes(padded) ? 1 : 0), 0);
    weights.set(term, df === 0 ? 0 : Math.log(1 + chunks.length / df));
  }
  return weights;
}

function rankChunk(chunk: IndexedChunk, terms: string[], weights: Map<string, number>, queryPhrases: string[]): number {
  let score = 0;
  let covered = 0;
  let total = 0;
  for (const term of terms) {
    const bodyHits = Math.min(3, countOccurrences(chunk.body, ` ${term} `));
    const headingHits = countOccurrences(chunk.heading, ` ${term} `);
    const weight = weights.get(term) ?? 0;
    score += (bodyHits * 2 + Math.min(1, headingHits) * 4) * weight;
    total += weight;
    if (bodyHits || headingHits) covered += weight;
  }
  for (const phrase of queryPhrases) {
    if (phrase.length >= 5 && chunk.body.includes(phrase)) score += 5;
  }
  // Đoạn khớp đủ các ý của câu hỏi hơn hẳn đoạn chỉ lặp nhiều lần một từ.
  return total ? score * (0.4 + 0.6 * (covered / total)) : 0;
}

type IndexedChunk = KnowledgeChunk & { body: string; heading: string; rawHeading: string };
let chunkCache: { chunks: IndexedChunk[]; expiresAt: number } | null = null;

async function loadChunks(): Promise<IndexedChunk[]> {
  if (chunkCache && chunkCache.expiresAt > Date.now()) return chunkCache.chunks;
  const files = (await listKnowledgeFiles(KNOWLEDGE_DIR)).filter((filePath) => isUserDocument(path.relative(process.cwd(), filePath).replace(/\\/g, "/")));
  const chunks = (await Promise.all(files.map(async (filePath) => {
    const source = path.relative(process.cwd(), filePath).replace(/\\/g, "/");
    return splitDocument(source, await readFile(filePath, "utf8"));
  }))).flat().map((chunk) => ({
    ...chunk,
    rawHeading: chunk.heading,
    body: ` ${normalizeText(chunk.text)} `,
    heading: ` ${normalizeText(chunk.heading)} `,
  }));
  chunkCache = { chunks, expiresAt: Date.now() + CACHE_MS };
  return chunks;
}

/** Điểm của từ khoá lấy từ câu hỏi trước (câu nối tiếp) so với câu đang hỏi. */
const CONTEXT_WEIGHT = 0.5;

type RankedChunk = { chunk: IndexedChunk; score: number };

/** Các đoạn tài liệu khớp nhất với câu hỏi, theo vai trò người hỏi. `context` = câu hỏi trước, để hiểu câu nối tiếp. */
export async function findRelevantChunks(question: string, roles: UserRole[] = [], context = ""): Promise<RankedChunk[]> {
  const terms = searchTerms(question);
  const contextTerms = searchTerms(context).filter((term) => !terms.includes(term));
  if (!terms.length && !contextTerms.length) return [];

  const words = normalizeQuestion(question).split(" ").filter((word) => word.length > 1);
  const queryPhrases = words.slice(0, -1).map((word, index) => `${word} ${words[index + 1]}`);
  const ownFaqs = new Set(roles.map((role) => `${FAQ_PREFIX}${ROLE_FAQ_FILES[role]}`));
  // FAQ của vai trò khác bị loại để không hướng dẫn thao tác người hỏi không có quyền (trừ FAQ dùng chung).
  const chunks = (await loadChunks()).filter(
    (chunk) => !roles.length || !chunk.source.startsWith(FAQ_PREFIX) || chunk.source === SHARED_FAQ || ownFaqs.has(chunk.source),
  );
  const allTerms = [...terms, ...contextTerms];
  const weights = termWeights(chunks, allTerms);
  for (const term of contextTerms) weights.set(term, (weights.get(term) ?? 0) * CONTEXT_WEIGHT);

  const scored = chunks
    .map((chunk) => {
      const score = rankChunk(chunk, allTerms, weights, queryPhrases);
      return { chunk, score: score > 0 && ownFaqs.has(chunk.source) ? score + OWN_ROLE_FAQ_BONUS : score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.chunk.source.localeCompare(b.chunk.source, "vi"));

  const topScore = scored[0]?.score ?? 0;
  const ranked: RankedChunk[] = [];
  let totalChars = 0;
  for (const item of scored) {
    if (ranked.length >= MAX_RESULTS || item.score < topScore * RELATIVE_SCORE_CUTOFF) break;
    if (ranked.length > 0 && totalChars + item.chunk.text.length > MAX_TOTAL_CHARS) continue;
    ranked.push(item);
    totalChars += item.chunk.text.length;
  }
  return ranked;
}

/** Đoạn tài liệu đưa sẵn vào lời dặn; null khi không có đoạn nào khớp. */
export async function buildDocumentContext(question: string, roles: UserRole[], context = ""): Promise<string | null> {
  // Hỏi "ai duyệt" thì lời dặn đã có tên người duyệt thật; câu FAQ chung ("Quản lý trực tiếp hoặc Giám đốc") chỉ làm AI trả lời chung chung.
  const aboutApprover = asksAboutApprover(question);
  const ranked = (await findRelevantChunks(question, roles, context))
    .filter(({ chunk }) => !aboutApprover || !asksAboutApprover(chunk.rawHeading.split(" › ").pop() ?? ""));
  return ranked.length ? ranked.map(({ chunk }) => `[${chunk.rawHeading}]\n${chunk.text}`).join("\n\n") : null;
}

/** Kết quả cho công cụ tra tài liệu (AI tự chọn từ khoá). */
export async function searchInternalKnowledgeBase(question: string, roles: UserRole[] = []): Promise<string> {
  if (!searchTerms(question).length) return "Không tìm thấy từ khóa nghiệp vụ đủ cụ thể để truy xuất tài liệu.";
  const ranked = await findRelevantChunks(question, roles);
  if (!ranked.length) return "Không tìm thấy đoạn tài liệu phù hợp với câu hỏi.";
  return ranked.map(({ chunk }, index) => `[Đoạn ${index + 1} | Mục: ${chunk.rawHeading}]\n${chunk.text}`).join("\n\n---\n\n");
}

/* ---------- Trả lời thẳng từ FAQ (không gọi AI) ---------- */

/** Câu hỏi phải gần như trùng câu H: trong FAQ (tỉ lệ từ khoá trùng nhau) mới trả thẳng; thấp hơn thì để AI trả lời. */
const DIRECT_FAQ_MIN_SIMILARITY = 0.8;
/** Câu hỏi số liệu/đơn của chính người hỏi cần dữ liệu thật → luôn để AI tra (FAQ chỉ có hướng dẫn chung). */
const PERSONAL_DATA_CUES = ["bao nhieu", "may ngay", "may lan", "con lai", "cua toi", "trang thai", "thong ke", "ai dang", "danh sach", "hom nay", "tuan nay", "thang nay"];

type FaqPair = { source: string; question: string; answer: string; terms: Set<string> };
let faqCache: { pairs: FaqPair[]; expiresAt: number } | null = null;

async function loadFaqPairs(): Promise<FaqPair[]> {
  if (faqCache && faqCache.expiresAt > Date.now()) return faqCache.pairs;
  const files = await listKnowledgeFiles(path.join(KNOWLEDGE_DIR, "faq"));
  const pairs = (await Promise.all(files.map(async (filePath) => {
    const source = path.relative(process.cwd(), filePath).replace(/\\/g, "/");
    const content = (await readFile(filePath, "utf8")).replace(/\r\n/g, "\n");
    const found: FaqPair[] = [];
    // Mỗi cặp: "**H:** câu hỏi" + dòng kế "**Đ:** trả lời" (trả lời kéo đến dòng trống hoặc câu H: kế tiếp).
    const pattern = /^\*\*H:\*\*\s*(.+)\n\*\*Đ:\*\*\s*([\s\S]+?)(?=\n\s*\n|\n\*\*H:\*\*|\n#|$(?![\s\S]))/gm;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      found.push({ source, question: match[1].trim(), answer: match[2].trim(), terms: new Set(searchTerms(match[1])) });
    }
    return found;
  }))).flat();
  faqCache = { pairs, expiresAt: Date.now() + CACHE_MS };
  return pairs;
}

/**
 * Câu hỏi gần như trùng một câu trong FAQ của đúng vai trò người hỏi → trả câu trả lời FAQ ngay (dưới 0,1s).
 * Không chắc (giống ít, hoặc 2 câu FAQ khác nhau cùng khớp) → null để AI trả lời như bình thường.
 */
export async function findDirectFaqAnswer(question: string, roles: UserRole[]): Promise<{ answer: string; source: string } | null> {
  if (!roles.length) return null;
  if (asksAboutApprover(question)) return null;
  const normalizedQuestion = ` ${normalizeQuestion(question)} `;
  if (PERSONAL_DATA_CUES.some((cue) => normalizedQuestion.includes(` ${cue} `))) return null;
  const terms = new Set(searchTerms(question));
  if (terms.size < 2) return null;
  const ownFaqs = new Set(roles.map((role) => `${FAQ_PREFIX}${ROLE_FAQ_FILES[role]}`));
  const asksAboutAssistant = normalizedQuestion.includes(" tro ly ");
  // FAQ trả lời kiểu "trợ lý AI cũng tra được…" → để AI tra dữ liệu thật thay vì đưa câu hướng dẫn chung.
  const pairs = (await loadFaqPairs()).filter((pair) =>
    ownFaqs.has(pair.source) && (asksAboutAssistant || !/trợ lý/i.test(pair.answer)));

  let best: FaqPair | null = null;
  let bestScore = 0;
  let tie = false;
  for (const pair of pairs) {
    let shared = 0;
    terms.forEach((term) => { if (pair.terms.has(term)) shared += 1; });
    const score = shared / (terms.size + pair.terms.size - shared); // Jaccard
    if (score > bestScore) {
      best = pair;
      bestScore = score;
      tie = false;
    } else if (score === bestScore && best && pair.answer !== best.answer) {
      tie = true;
    }
  }
  if (!best || tie || bestScore < DIRECT_FAQ_MIN_SIMILARITY) return null;
  return { answer: best.answer, source: best.source };
}
