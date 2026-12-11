import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { UserRole } from "@/lib/types/user";

const KNOWLEDGE_DIR = path.join(process.cwd(), "docs");
const SUPPORTED_EXTENSIONS = new Set([".md", ".markdown", ".txt", ".csv"]);
const MAX_CHUNK_CHARS = 1800;
const MAX_RESULTS = 5;
const STOP_WORDS = new Set([
  "va", "la", "cua", "cho", "toi", "minh", "ban", "co", "khong", "duoc", "gi", "nao",
  "nhu", "the", "mot", "cac", "nhung", "nay", "do", "khi", "thi", "hay", "can", "muon",
  "xin", "lam", "giup", "voi", "nhe", "a", "o", "di", "em", "anh", "chi", "boi", "vi",
  "tai", "trong", "tren", "duoi", "sau", "truoc", "them", "hay", "la", "du", "roi",
]);

const FAQ_PREFIX = "docs/faq/";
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

function normalize(text: string): string {
  return text
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function searchTerms(text: string): string[] {
  return Array.from(new Set(normalize(text).split(/\s+/).filter((term) => term.length > 1 && !STOP_WORDS.has(term))));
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

function rankChunk(chunk: KnowledgeChunk, terms: string[], queryPhrases: string[]): number {
  const body = normalize(chunk.text);
  const heading = normalize(chunk.heading);
  let score = 0;
  for (const term of terms) {
    const bodyHits = Math.min(3, countOccurrences(` ${body} `, ` ${term} `));
    const headingHits = countOccurrences(` ${heading} `, ` ${term} `);
    score += bodyHits * 2 + headingHits * 4;
  }
  for (const phrase of queryPhrases) {
    if (phrase.length >= 5 && body.includes(phrase)) score += 5;
  }
  return score;
}

/** Retrieves only the best matching text passages from docs/ for a given user question. */
export async function searchInternalKnowledgeBase(
  question: string,
  roles: UserRole[] = [],
): Promise<string> {
  const terms = searchTerms(question);
  if (terms.length === 0) return "Không tìm thấy từ khóa nghiệp vụ đủ cụ thể để truy xuất tài liệu.";

  const normalizedQuery = normalize(question);
  const queryPhrases = normalizedQuery.split(/\s+/).filter((word) => word.length > 1)
    .slice(0, -1).map((word, index, words) => `${word} ${words[index + 1]}`);
  const files = await listKnowledgeFiles(KNOWLEDGE_DIR);
  const chunks = (await Promise.all(files.map(async (filePath) => {
    const source = path.relative(process.cwd(), filePath).replace(/\\/g, "/");
    return splitDocument(source, await readFile(filePath, "utf8"));
  }))).flat();

  // FAQ của vai trò khác bị loại để không hướng dẫn thao tác người hỏi không có quyền.
  const ownFaqs = new Set(
    roles.map((role) => `${FAQ_PREFIX}${ROLE_FAQ_FILES[role]}`),
  );
  const ranked = chunks
    .filter(
      (chunk) =>
        !roles.length ||
        !chunk.source.startsWith(FAQ_PREFIX) ||
        ownFaqs.has(chunk.source),
    )
    .map((chunk) => {
      const score = rankChunk(chunk, terms, queryPhrases);
      return {
        chunk,
        score:
          score > 0 && ownFaqs.has(chunk.source)
            ? score + OWN_ROLE_FAQ_BONUS
            : score,
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.chunk.source.localeCompare(b.chunk.source, "vi"))
    .slice(0, MAX_RESULTS);

  if (ranked.length === 0) return "Không tìm thấy đoạn tài liệu phù hợp với câu hỏi trong docs/.";
  return ranked.map(({ chunk }, index) =>
    `[Đoạn ${index + 1} | Nguồn: ${chunk.source} | Mục: ${chunk.heading}]\n${chunk.text}`,
  ).join("\n\n---\n\n");
}
