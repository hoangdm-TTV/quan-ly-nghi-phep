import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import PersonalSummary from "@/components/dashboard/home/personal-summary";
import type { DashboardStats } from "@/lib/dashboard/queries";

// Vitest dịch JSX thành React.createElement nhưng không tự thêm React như Next.
vi.stubGlobal("React", React);

it("thẻ đơn cá nhân: nói rõ đếm từ đầu năm nào và mở danh sách từ đúng ngày đó", () => {
  const stats = { myLeaveTotal: 3, myOutOfficeTotal: 8 } as DashboardStats;
  const html = renderToStaticMarkup(React.createElement(PersonalSummary, { stats, yearStart: "2027-01-01" }));

  expect(html).toContain("Số đơn từ đầu năm 2027");
  expect(html).toContain("Ra ngoài, đi muộn, về sớm từ đầu năm 2027");
  expect([...html.matchAll(/href="(\/dashboard\/details[^"]*)"/g)].map(([, href]) => href.replaceAll("&amp;", "&"))).toEqual([
    "/dashboard/details?type=leave&scope=mine&status=ALL&from=2027-01-01",
    "/dashboard/details?type=out-office&scope=mine&status=ALL&from=2027-01-01",
  ]);
});
