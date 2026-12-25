import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";

/** Nội dung trang 404, dùng chung cho toàn app và trong khung dashboard. */
export default function NotFoundMessage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#005a3c]">
        <FileQuestion className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="mt-4 text-lg font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#005a3c] px-4 text-sm font-semibold text-white hover:bg-[#044e3f] sm:w-auto"
      >
        <Home className="h-4 w-4" aria-hidden />
        Về trang chủ
      </Link>
    </div>
  );
}
