import CompanyMonthView, { type CompanyMonthSearchParams } from "@/components/timesheet/company-month-view";

export const metadata = { title: "Bảng công công ty" };

export default function CompanyTimesheetPage({ searchParams }: { searchParams?: CompanyMonthSearchParams }) {
  return <CompanyMonthView kind="company" searchParams={searchParams} />;
}
