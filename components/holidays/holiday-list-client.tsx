"use client";

import { useState } from "react";
import HolidayForm from "./holiday-form";
import DeleteHolidayButton from "./delete-holiday-button";
import { Plus, Calendar, Pencil, FileText } from "lucide-react";
import { formatIsoDateVN } from "@/lib/date-time";
import EmptyState from "@/components/shared/empty-state";
import Button from "@/components/ui/button";

interface HolidayItem {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export default function HolidayListClient({
  holidays,
  canManage,
}: {
  holidays: HolidayItem[];
  canManage: boolean;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<HolidayItem | null>(null);

  const dayCount = (start: string, end: string) => {
    const diff =
      Math.round(
        (new Date(end).getTime() - new Date(start).getTime()) / 86400000,
      ) + 1;
    return diff;
  };

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button
            icon={Plus}
            onClick={() => {
              setEditTarget(null);
              setShowForm(true);
            }}
          >
            Thêm ngày lễ
          </Button>
        </div>
      )}

      {showForm && (
        <HolidayForm
          mode={editTarget ? "edit" : "create"}
          holiday={editTarget || undefined}
          onCancel={() => {
            setShowForm(false);
            setEditTarget(null);
          }}
        />
      )}

      {holidays.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Chưa có ngày lễ nào"
          description="Thêm ngày lễ để hệ thống tự động trừ khi tính số ngày nghỉ phép."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Mobile: dạng thẻ */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold text-slate-900">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{h.name}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    <span className="whitespace-nowrap">
                      {formatIsoDateVN(h.start_date)} → {formatIsoDateVN(h.end_date)}
                    </span>{" "}
                    <span className="whitespace-nowrap text-slate-500">
                      · {dayCount(h.start_date, h.end_date)} ngày
                    </span>
                  </p>
                  <span
                    className={`mt-1.5 inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${
                      h.is_active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-100 text-slate-500"
                    }`}
                  >
                    {h.is_active ? "Đang áp dụng" : "Tạm tắt"}
                  </span>
                </div>
                {canManage && (
                  <div className="flex shrink-0 items-center">
                    <button
                      onClick={() => {
                        setEditTarget(h);
                        setShowForm(true);
                      }}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600"
                      title="Chỉnh sửa"
                      aria-label={`Chỉnh sửa ${h.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <DeleteHolidayButton holidayId={h.id} holidayName={h.name} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Tên ngày lễ</th>
                  <th className="px-6 py-3.5">Từ ngày</th>
                  <th className="px-6 py-3.5">Đến ngày</th>
                  <th className="px-6 py-3.5">Số ngày</th>
                  <th className="px-6 py-3.5">Trạng thái</th>
                  {canManage && (
                    <th className="px-6 py-3.5 text-right">Thao tác</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {holidays.map((h) => (
                  <tr
                    key={h.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        {h.name}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-700 whitespace-nowrap">
                      {formatIsoDateVN(h.start_date)}
                    </td>
                    <td className="px-6 py-4 text-slate-700 whitespace-nowrap">
                      {formatIsoDateVN(h.end_date)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">
                        {dayCount(h.start_date, h.end_date)}
                      </span>{" "}
                      ngày
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {h.is_active ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Đang áp dụng
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                          Tạm tắt
                        </span>
                      )}
                    </td>
                    {canManage && (
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => {
                            setEditTarget(h);
                            setShowForm(true);
                          }}
                          className="mr-2 inline-flex h-11 w-11 items-center justify-center text-slate-400 hover:text-blue-600 rounded-md hover:bg-blue-50 transition-colors mouse:h-9 mouse:w-9"
                          title="Chỉnh sửa"
                          aria-label={`Chỉnh sửa ${h.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <DeleteHolidayButton
                          holidayId={h.id}
                          holidayName={h.name}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
