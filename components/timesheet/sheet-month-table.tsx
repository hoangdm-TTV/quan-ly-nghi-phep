import type { MonthColumn, MonthPerson, MonthView } from "@/lib/timesheet/month-view";
import type { SheetTabRow } from "@/lib/timesheet/read-tabs";
import CellNote from "./cell-note";
import { valueClass } from "./day-label";

/** Cột tên có độ rộng cố định để cột "Ca" ghim sát ngay sau nó (left-28 md:left-52). */
const NAME_WIDTH = "w-28 min-w-28 max-w-28 md:w-52 md:min-w-52 md:max-w-52";
const LINE = "border-b border-r border-slate-200";

const isSunday = (column: MonthColumn) => column.weekday.toUpperCase() === "CN";

function cellClass(column: MonthColumn, value: string) {
  if (value === "-") return "text-slate-400";
  // Cột tổng cuối bảng không có thứ: giữ màu chữ thường.
  return column.weekday && value ? valueClass(value) : "text-slate-800";
}

/** "8.00" → "8", "2.50" → "2.5": bớt số 0 thừa cho dễ đọc. */
const trimZeros = (value: string) => (/^\d+\.\d+$/.test(value) ? value.replace(/\.?0+$/, "") : value);

/** Dòng phụ trên tiêu đề chỉ có số thứ tự cột hoặc ngày, không có chữ. */
const isHelperRow = (row: SheetTabRow) => !row.notes && !/\p{L}/u.test(row.cells.join(""));

const linesOf = ({ rows }: MonthPerson) =>
  rows.length > 1 ? `dòng ${rows[0].n}–${rows[rows.length - 1].n}` : `dòng ${rows[0].n}`;

function Person({ person, view, showLines }: { person: MonthPerson; view: MonthView; showLines: boolean }) {
  const { shiftColumn, columns } = view;
  return (
    <tbody>
      {person.rows.map((row, index) => {
        // Kẻ đậm hơn ở dòng cuối để tách từng người.
        const line = index === person.rows.length - 1 ? "border-b border-r border-b-slate-400 border-r-slate-200" : LINE;
        return (
          <tr key={row.n}>
            {index === 0 && (
              <th
                scope="rowgroup"
                rowSpan={person.rows.length}
                className={`sticky left-0 z-10 bg-white px-2 py-2 text-left align-top md:px-3 font-normal ${NAME_WIDTH} border-b border-r border-b-slate-400 border-r-slate-200`}
              >
                {person.name && <span className="block text-sm font-semibold text-slate-900">{person.name}</span>}
                {person.details.length > 0 && <span className="block text-slate-600">{person.details.join(" · ")}</span>}
                {person.extra.length > 0 && (
                  <details className="text-slate-600">
                    <summary className="cursor-pointer py-2 text-xs font-medium text-emerald-800">Thông tin khác</summary>
                    {person.extra.map((item) => <span key={item} className="block break-words">{item}</span>)}
                  </details>
                )}
                <span className="block text-[11px] text-slate-500">
                  {[person.stt && `STT ${person.stt}`, showLines && linesOf(person)].filter(Boolean).join(" · ")}
                </span>
                {person.rows.flatMap((item) =>
                  Object.entries(item.notes ?? {})
                    .filter(([column]) => Number(column) < shiftColumn)
                    .map(([column, text]) => <CellNote key={`${item.n}-${column}`} text={text} />),
                )}
              </th>
            )}
            <th scope="row" className={`whitespace-nowrap bg-white sticky left-28 z-10 px-2 py-1.5 text-left align-top font-medium text-slate-600 md:left-52 ${line}`}>
              {/* Điện thoại: viết tắt để còn chỗ cho các ngày. */}
              <span className="md:hidden">{(row.cells[shiftColumn] ?? "").replace(/^tăng ca/i, "TC")}</span>
              <span className="hidden md:inline">{row.cells[shiftColumn]}</span>
              <CellNote text={row.notes?.[shiftColumn]} />
            </th>
            {columns.map((column) => {
              const value = row.cells[column.index] ?? "";
              return (
                <td
                  key={column.index}
                  className={`min-w-9 whitespace-nowrap px-1.5 py-1.5 text-center align-top tabular-nums ${line} ${isSunday(column) ? "bg-rose-50" : ""} ${cellClass(column, value)}`}
                >
                  {trimZeros(value)}
                  <CellNote text={row.notes?.[column.index]} />
                </td>
              );
            })}
          </tr>
        );
      })}
    </tbody>
  );
}

/** Bảng công một tháng: mỗi người một khối, ghim tên và tiêu đề khi cuộn. */
export default function SheetMonthTable({
  view,
  label = "Nội dung sheet",
  showLines = true,
}: {
  view: MonthView;
  label?: string;
  /** Hiện số dòng trong file Google Sheet; bảng do ứng dụng tính thì không có. */
  showLines?: boolean;
}) {
  const head = `sticky top-0 bg-slate-100 py-2 ${LINE}`;
  return (
    <>
      {view.intro.filter((row) => !isHelperRow(row)).map((row) => (
        <div key={row.n} className="border-b border-slate-200 px-4 py-2 text-xs text-slate-600">
          {row.cells.filter(Boolean).join(" · ")}
          {Object.entries(row.notes ?? {}).map(([column, text]) => <CellNote key={column} text={text} />)}
        </div>
      ))}
      <div className="isolate max-h-[75vh] overflow-auto" tabIndex={0} role="region" aria-label={label}>
        {/* border-separate: viền của ô ghim không bị mất khi cuộn. */}
        <table className="border-separate border-spacing-0 text-xs">
          <thead className="font-bold text-slate-700">
            <tr>
              <th scope="col" className={`left-0 z-30 px-2 text-left md:px-3 ${NAME_WIDTH} ${head}`}>Nhân viên</th>
              <th scope="col" className={`left-28 z-30 px-2 text-left md:left-52 ${head}`}>Ca</th>
              {view.columns.map((column) => (
                <th
                  key={column.index}
                  scope="col"
                  className={`z-20 whitespace-nowrap px-1.5 text-center ${head} ${isSunday(column) ? "text-rose-700" : ""}`}
                >
                  <span className="block">{column.label}</span>
                  {column.weekday && <span className="block text-[11px] font-medium">{column.weekday}</span>}
                </th>
              ))}
            </tr>
          </thead>
          {view.people.map((person) => <Person key={person.rows[0].n} person={person} view={view} showLines={showLines} />)}
        </table>
      </div>
    </>
  );
}
