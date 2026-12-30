import Link from "next/link";
import type { BehaviorSelection } from "@/lib/behavior/period";
import { getDueReviews } from "@/lib/behavior/notes-store";
import { formatIsoDateVN } from "@/lib/date-time";
import { employeeBehaviorHref } from "./links";

/** Người đã tới ngày hẹn xem lại; không có ai thì không hiện gì. */
export default async function DueReviews({ today, selection }: { today: string; selection: BehaviorSelection }) {
  const reviews = await getDueReviews(today);
  if (reviews.length === 0) return null;
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 sm:px-5">
      <h2 className="font-bold">Đến hẹn xem lại ({reviews.length})</h2>
      <ul className="mt-1 flex flex-wrap gap-x-5">
        {reviews.map(({ user_id, full_name, review_on }) => (
          <li key={user_id}>
            <Link
              href={employeeBehaviorHref(user_id, selection)}
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-1.5 hover:underline mouse:min-h-8"
            >
              <span className="font-semibold">{full_name}</span>
              <span className="text-amber-900">hẹn {formatIsoDateVN(review_on)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
