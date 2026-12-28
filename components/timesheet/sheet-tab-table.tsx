import { Fragment } from "react";
import type { SheetTabRow } from "@/lib/timesheet/read-tabs";
import type { TabBlock } from "@/lib/timesheet/tab-view";
import CellNote from "./cell-note";

/** Ô dài hơn thế này (địa chỉ, ghi chú vi phạm...) thì xuống dòng, ngắn hơn thì giữ một dòng. */
const LONG_TEXT = 40;
const NAME_LABEL = /^họ (và )?tên$/i;
/** Cột giờ của sheet chấm theo tiếng: "0h".."23h". */
const HOUR_LABEL = /^\d{1,2}h$/;

const LINE = "border-b border-r border-slate-200";

type RowProps = {
  row: SheetTabRow;
  /** Dòng tiêu đề của phần chứa dòng này. */
  header: SheetTabRow | undefined;
  columns: number;
  isHeader?: boolean;
};

function Row({ row, header, columns, isHeader = false }: RowProps) {
  // Tiêu đề ghim ở mép trên; sang phần khác thì tiêu đề mới đè lên. Dòng tiêu đề thứ hai không ghim.
  const pinnedTop = isHeader && row === header;
  return (
    <tr className={isHeader ? "font-bold text-slate-700" : "text-slate-800"}>
      <th scope="row" className={`${LINE} bg-slate-50 px-2 py-1.5 text-right font-normal text-slate-500 ${pinnedTop ? "sticky top-0 z-20" : ""}`}>
        {row.n}
      </th>
      {Array.from({ length: columns }, (_, column) => {
        const value = row.cells[column];
        const label = header?.cells[column] ?? "";
        const isName = NAME_LABEL.test(label);
        const pinned = [pinnedTop && "top-0", isName && "left-0"].filter(Boolean).join(" ");
        const layer = pinnedTop && isName ? "z-30" : pinnedTop ? "z-20" : "z-10";
        return (
          <td
            key={column}
            className={`${LINE} px-2 py-1.5 align-top ${isHeader ? "bg-slate-100" : isName ? "bg-white" : ""} ${
              pinned && `sticky ${pinned} ${layer}`
            } ${HOUR_LABEL.test(label) ? "text-center" : ""} ${isName && !isHeader ? "font-semibold" : ""} ${
              (value?.length ?? 0) > LONG_TEXT ? "min-w-64 whitespace-pre-line" : isHeader ? "" : "whitespace-pre"
            }`}
          >
            {/* Tiêu đề dài ("Tổng số lần chấm công") xuống dòng để cột không rộng hơn số liệu. */}
            {isHeader ? <span className={HOUR_LABEL.test(label) ? "block" : "block w-max max-w-24"}>{value}</span> : value}
            <CellNote text={row.notes?.[column]} />
          </td>
        );
      })}
    </tr>
  );
}

/** Nội dung sheet như trong file, kèm số dòng; ghi chú của ô nằm ngay dưới ô (nền vàng). */
export default function SheetTabTable({ blocks }: { blocks: TabBlock[] }) {
  const columns = Math.max(
    0,
    ...blocks.flatMap((block) => [...(block.header ?? []), ...block.rows].map((row) => row.cells.length)),
  );
  return (
    <div className="isolate max-h-[75vh] overflow-auto" tabIndex={0} role="region" aria-label="Nội dung sheet">
      <table className="border-separate border-spacing-0 text-xs">
        <tbody>
          {blocks.map((block, index) => (
            <Fragment key={block.rows[0].n}>
              {/* Nhắc lại tiêu đề ở đầu trang và mỗi khi sang phần khác của sheet. */}
              {block.header && block.header !== blocks[index - 1]?.header &&
                block.header.map((row) => <Row key={row.n} row={row} header={block.header?.[0]} columns={columns} isHeader />)}
              {block.rows.map((row) => <Row key={row.n} row={row} header={block.header?.[0]} columns={columns} />)}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
