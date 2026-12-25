/** Một ô xám giữ chỗ. Kích thước/bo góc truyền qua `className`. */
export function SkeletonBox({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`bg-slate-200/80 motion-safe:animate-pulse ${className}`}
    />
  );
}

/** Thẻ trắng giữ chỗ cho một khối nội dung đang tải. */
export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <SkeletonBox className="h-5 w-40 max-w-full rounded-lg" />
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <SkeletonBox key={index} className="h-10 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

/** Bọc khung giữ chỗ, đọc `label` cho trình đọc màn hình. */
export function SkeletonRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
