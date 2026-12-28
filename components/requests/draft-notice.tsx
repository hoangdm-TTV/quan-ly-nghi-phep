/** Báo đã nạp lại nội dung nhập dở, kèm nút làm lại từ đầu. */
export default function DraftNotice({ onDiscard }: { onDiscard: () => void }) {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1 text-sm text-sky-900"
    >
      <span>Đã khôi phục nội dung bạn nhập dở.</span>
      <button
        type="button"
        onClick={onDiscard}
        className="min-h-11 shrink-0 px-2 font-semibold underline"
      >
        Nhập lại từ đầu
      </button>
    </div>
  );
}
