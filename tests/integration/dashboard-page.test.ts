/** Trang Tổng quan của người không có báo cáo: số trên thẻ cá nhân phải bằng danh sách mà thẻ mở ra. */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import DashboardPage from "@/app/(dashboard)/page";
import PersonalSummary from "@/components/dashboard/home/personal-summary";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { pool } from "@/lib/db/pool";
import { getSafeUserById } from "@/lib/db/queries/users";
import { countScopedLeaveRequests } from "@/lib/leave/queries";
import { countScopedOutOfficeRequests } from "@/lib/out-office/queries";
import { actAs, createWorld, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

// Vitest dịch JSX thành React.createElement nhưng không tự thêm React như Next.
vi.stubGlobal("React", React);

beforeAll(createWorld);
afterAll(() => pool.end());

/** Lấy riêng một khối của trang: các khối <Suspense> chỉ dựng được trong Next. */
function findBlock(node: React.ReactNode, type: unknown): React.ReactElement | undefined {
  if (!React.isValidElement<React.PropsWithChildren>(node)) return undefined;
  if (node.type === type) return node;
  for (const child of React.Children.toArray(node.props.children)) {
    const found = findBlock(child, type);
    if (found) return found;
  }
  return undefined;
}

it.each<UserKey>(["staffA", "security"])("thẻ cá nhân của %s: đếm từ đầu năm nay, bằng danh sách mở ra", async (key) => {
  const year = Number(getVietnamCurrentDate().slice(0, 4));
  await newLeave(key, { start_date: `${year - 1}-12-30`, end_date: `${year - 1}-12-31`, status: "COMPLETED" });
  await newLeave(key, { start_date: `${year - 1}-12-31`, end_date: `${year}-01-02`, status: "COMPLETED" });
  await newLeave(key, { start_date: `${year + 1}-01-05`, end_date: `${year + 1}-01-05` }); // vừa xin cho năm sau
  await newOutOffice(key, { request_date: `${year - 1}-12-31`, status: "COMPLETED" });
  await newOutOffice(key, { request_date: `${year}-01-01` });

  actAs(key);
  const html = renderToStaticMarkup(findBlock(await DashboardPage({}), PersonalSummary));
  const totals = [...html.replace(/<[^>]+>/g, " ").matchAll(/(\d+)\s+đơn/g)].map(([, total]) => Number(total));
  expect(totals).toEqual([2, 1]);

  const user = (await getSafeUserById(ids[key]))!;
  const [leaves, outOffices] = [...html.matchAll(/href="(\/dashboard\/details[^"]*)"/g)].map(([, href]) => {
    const params = new URL(href.replaceAll("&amp;", "&"), "http://localhost").searchParams;
    return { status: params.get("status")!, employeeId: user.id, fromDate: params.get("from") ?? undefined };
  });
  expect(await countScopedLeaveRequests(user, leaves)).toBe(2);
  expect(await countScopedOutOfficeRequests(user, outOffices)).toBe(1);
});
