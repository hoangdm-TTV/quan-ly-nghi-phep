import type { ChainEntry } from "@/lib/assistant/model-chain";

/** Thứ tự máy chủ thực sự gọi model (gồm model tự thêm làm đường lui và model luôn xếp cuối). */
export default function ModelChainPreview({ chain, unsaved }: { chain: ChainEntry[]; unsaved: boolean }) {
  const hasAuto = chain.some((entry) => entry.origin === "auto");
  const hasDemoted = chain.some((entry) => entry.demoted);
  return (
    <section aria-label="Thứ tự máy chủ sẽ gọi" className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-semibold text-slate-700">
        Thứ tự máy chủ sẽ gọi ({chain.length} model)
        {unsaved && <span className="ml-1 font-normal text-amber-700">· theo form, chưa lưu</span>}
      </p>
      <ol className="mt-2 flex flex-wrap gap-1.5">
        {chain.map((entry, index) => (
          <li
            key={entry.model}
            className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
              entry.demoted
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : entry.origin === "auto"
                  ? "border-dashed border-slate-300 bg-white text-slate-600"
                  : "border-emerald-200 bg-white text-slate-900"
            }`}
          >
            <span className="font-semibold">{index + 1}.</span>
            <span className="truncate">{entry.model}</span>
            {entry.origin === "auto" && <span className="text-slate-500">(tự thêm)</span>}
            {entry.demoted && <span>(luôn cuối)</span>}
          </li>
        ))}
      </ol>
      {(hasAuto || hasDemoted) && (
        <p className="mt-2 text-xs text-slate-500">
          {hasAuto && "“Tự thêm” = model đề xuất chưa có trong danh sách, chỉ gọi khi mọi model phía trên lỗi; muốn bỏ thì thêm model đó vào danh sách rồi tắt. "}
          {hasDemoted && "“Luôn cuối” = model trả lời kém, máy chủ luôn gọi sau cùng."}
        </p>
      )}
    </section>
  );
}
