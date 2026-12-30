import StatusBadge from "@/components/shared/status-badge";
import { noteEffect, type NoteEffect } from "@/lib/behavior/notes";
import type { BehaviorNote } from "@/lib/behavior/notes-store";
import type { SignalEvent } from "@/lib/behavior/queries";
import { formatIsoDateVN } from "@/lib/date-time";
import { AddNoteForm, NoteActions } from "./note-forms";

function Effect({ effect }: { effect: NoteEffect | null }) {
  if (!effect) return <p className="text-xs text-slate-500">Chưa đủ 7 ngày để so sánh trước và sau.</p>;
  const { days, before, after } = effect;
  const tone = after < before ? "text-emerald-700" : after > before ? "text-rose-700" : "text-slate-600";
  return (
    <p className={`text-sm font-medium ${tone}`}>
      {days} ngày trước: {before} dấu hiệu, {days} ngày sau: {after} dấu hiệu
    </p>
  );
}

/** `events` phải gồm cả các dấu hiệu quanh ngày trao đổi của mọi ghi chú. */
export default function EmployeeNotes({
  userId,
  notes,
  events,
  today,
}: {
  userId: string;
  notes: BehaviorNote[];
  events: SignalEvent[];
  today: string;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <h2 className="font-bold text-slate-900">Ghi chú nhắc nhở</h2>
      <p className="mb-3 text-xs text-slate-500">Chỉ Admin thấy, nhân viên không nhận thông báo.</p>
      <AddNoteForm userId={userId} today={today} />
      {notes.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100">
          {notes.map((note) => (
            <li key={note.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold text-slate-900">Đã trao đổi {formatIsoDateVN(note.talked_on)}</span>
                {note.created_by_name && <span className="text-xs text-slate-500">{note.created_by_name} ghi</span>}
                {note.review_on && (
                  <StatusBadge
                    label={note.is_reviewed ? "Đã xem lại" : `Hẹn xem lại ${formatIsoDateVN(note.review_on)}`}
                    tone={note.is_reviewed ? "neutral" : note.review_on <= today ? "danger" : "warning"}
                  />
                )}
              </div>
              <p className="whitespace-pre-line break-words text-sm text-slate-700">{note.reason}</p>
              <Effect effect={noteEffect(events, note.talked_on, today)} />
              <NoteActions id={note.id} canReview={Boolean(note.review_on) && !note.is_reviewed} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
