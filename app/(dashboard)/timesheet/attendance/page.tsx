import CompanyMonthView, { type CompanyMonthSearchParams } from "@/components/timesheet/company-month-view";

export const metadata = { title: "Dữ liệu chấm công" };

export default function AttendancePage({ searchParams }: { searchParams?: CompanyMonthSearchParams }) {
  return <CompanyMonthView kind="attendance" searchParams={searchParams} />;
}
