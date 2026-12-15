import { Fragment, ReactNode } from "react";

/**
 * Hiển thị markdown tối giản cho câu trả lời của trợ lý: **đậm**, gạch đầu dòng (- / * / •),
 * danh sách số (1.), tiêu đề # (hiện thành chữ đậm). Chỉ dựng phần tử React, không chèn HTML.
 */

const BULLET_RE = /^\s*[-*•]\s+(.*)$/;
const NUMBERED_RE = /^\s*\d+[.)]\s+(.*)$/;
const HEADING_RE = /^\s*#{1,6}\s+(.*)$/;

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4
      ? <strong key={index} className="font-semibold">{part.slice(2, -2)}</strong>
      : <Fragment key={index}>{part}</Fragment>,
  );
}

type Block =
  | { type: "p"; text: string }
  | { type: "heading"; text: string }
  | { type: "ul" | "ol"; items: string[] };

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!line.trim()) continue;
    const bullet = line.match(BULLET_RE);
    const numbered = bullet ? null : line.match(NUMBERED_RE);
    const listType = bullet ? "ul" : numbered ? "ol" : null;
    if (listType) {
      const item = (bullet || numbered)![1];
      const last = blocks[blocks.length - 1];
      if (last && last.type === listType) last.items.push(item);
      else blocks.push({ type: listType, items: [item] });
      continue;
    }
    const heading = line.match(HEADING_RE);
    blocks.push(heading ? { type: "heading", text: heading[1] } : { type: "p", text: line.trim() });
  }
  return blocks;
}

export default function SimpleMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-1.5 break-words">
      {toBlocks(text).map((block, index) => {
        if ("items" in block) {
          const ListTag = block.type;
          return (
            <ListTag key={index} className={`space-y-0.5 pl-5 ${block.type === "ul" ? "list-disc" : "list-decimal"}`}>
              {block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}
            </ListTag>
          );
        }
        if (block.type === "heading") return <p key={index} className="font-semibold">{renderInline(block.text)}</p>;
        return <p key={index}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
