import { Fragment } from "react";
import type { SheetTabRow } from "@/lib/timesheet/read-tabs";
import type { TabBlock } from "@/lib/timesheet/tab-view";

/** Ô dài hơn thế này (địa chỉ, ghi chú vi phạm...) thì xuống dòng, ngắn hơn thì giữ một dòng. */
const LONG_TEXT = 40;

function Row({ row, columns, isHeader = false }: { row: SheetTabRow; columns: number; isHeader?: boolean }) {
  return (
    <tr className={isHeader ? "bg-slate-100 font-bold text-slate-700" : "text-slate-800"}>
      <th scope="row" className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-right font-normal text-slate-400">
        {row.n}
      </th>
      {Array.from({ length: columns }, (_, column) => (
        <td
          key={column}
          className={`border border-slate-200 px-2 py-1.5 align-top ${
            (row.cells[column]?.length ?? 0) > LONG_TEXT ? "min-w-64 whitespace-pre-line" : "whitespace-pre"
          }`}
        >
          {row.cells[column]}
          {row.notes?.[column] && (
            <span className="mt-0.5 block w-40 whitespace-pre-line rounded bg-amber-50 px-1.5 py-0.5 font-normal text-amber-900">
              {row.notes[column]}
            </span>
          )}
        </td>
      ))}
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
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Nội dung sheet">
      <table className="border-collapse text-xs">
        <tbody>
          {blocks.map((block, index) => (
            <Fragment key={block.rows[0].n}>
              {/* Nhắc lại tiêu đề ở đầu trang và mỗi khi sang phần khác của sheet. */}
              {block.header && block.header !== blocks[index - 1]?.header &&
                block.header.map((row) => <Row key={row.n} row={row} columns={columns} isHeader />)}
              {block.rows.map((row) => <Row key={row.n} row={row} columns={columns} />)}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
