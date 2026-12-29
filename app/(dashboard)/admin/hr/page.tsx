import Form from "next/form";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import { getHrAdminData, getLeaveEntitlements } from "@/lib/admin/queries";
import HrAdminPanel from "@/components/admin/hr-admin-panel";
import { canManageHr } from "@/lib/auth/admin-account";
import { parseEmployeeFilters } from "@/lib/employees/filters";

export const metadata = { title: "Quản trị nhân sự | Tri Thức Việt" };

export default async function HrAdminPage(
  props: {
    searchParams?: Promise<{
      year?: string;
      q?: string;
      departmentId?: string;
      teamId?: string;
      position?: string;
      unassignedOnly?: string;
      employmentStatus?: string;
      page?: string;
      pageSize?: string;
      section?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");
  const currentYear = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
    }).format(new Date()),
  );
  const requestedYear = Number(searchParams?.year);
  const year =
    Number.isInteger(requestedYear) &&
    requestedYear >= 2000 &&
    requestedYear <= 2200
      ? requestedYear
      : currentYear;
  const pageNumber = Number(searchParams?.page);
  const requestedPageSize = Number(searchParams?.pageSize);
  const pageSize = [10, 20, 50].includes(requestedPageSize)
    ? requestedPageSize
    : 20;
  const filters = parseEmployeeFilters(searchParams ?? {});
  const [
    { users, departments, teams, managers, positions, total, hasNext, page },
    entitlements,
  ] = await Promise.all([
    getHrAdminData({
      ...filters,
      page: Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1,
      pageSize,
    }),
    getLeaveEntitlements(year),
  ]);
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
          Khu vực quản trị
        </p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Quản lý nhân sự
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Quản lý tài khoản, phòng ban, team, quản lý trực tiếp và hạn mức phép
          theo năm.
        </p>
        <Form key={year} action="/admin/hr" prefetch={false} className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          {/* Năm chỉ dùng cho phần hạn mức nên mở luôn phần đó. */}
          <input type="hidden" name="section" value="leave" />
          <label htmlFor="year" className="font-semibold text-slate-700">
            Năm phép
          </label>
          <input
            id="year"
            name="year"
            type="number"
            min="2000"
            max="2200"
            defaultValue={year}
            className="min-h-11 mouse:min-h-10 w-28 rounded-lg border border-slate-300 px-3 py-2"
          />
          <button className="min-h-11 rounded-lg bg-brand px-3 py-2 text-sm font-bold text-white hover:bg-brand-dark mouse:min-h-10">
            Xem năm
          </button>
        </Form>
      </header>
      <HrAdminPanel
        users={users}
        managers={managers}
        departments={departments}
        teams={teams}
        positions={positions}
        entitlements={entitlements}
        year={year}
        total={total}
        hasNext={hasNext}
        page={page}
        pageSize={pageSize}
        filters={filters}
        section={searchParams?.section || "employees"}
      />
    </div>
  );
}
