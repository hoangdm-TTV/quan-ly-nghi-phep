"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import PasswordInput from "@/components/ui/password-input";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import {
  changePasswordAction,
  ProfileActionState,
} from "@/lib/profile/actions";

export default function PasswordForm() {
  const [state, action] = useActionState(
    changePasswordAction,
    {} as ProfileActionState,
  );
  return (
    <form action={action} className="space-y-4">
      {state.error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Đổi mật khẩu thành công.
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700 sm:col-span-2">
          Mật khẩu hiện tại
          <div className="mt-1.5">
            <PasswordInput
              name="currentPassword"
              autoComplete="current-password"
              required
              className="block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </label>
        <label className="text-xs font-bold text-slate-700">
          Mật khẩu mới
          <div className="mt-1.5">
            <PasswordInput
              name="newPassword"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              className="block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </label>
        <label className="text-xs font-bold text-slate-700">
          Nhập lại mật khẩu mới
          <div className="mt-1.5">
            <PasswordInput
              name="confirmPassword"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              className="block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </label>
      </div>
      <p className="text-xs text-slate-500">
        Mật khẩu mới cần có ít nhất 8 ký tự, tối đa 72 byte và khác mật khẩu
        hiện tại. Các phiên đăng nhập khác sẽ bị đăng xuất.
      </p>
      <PendingSubmitButton pendingLabel="Đang cập nhật...">Đổi mật khẩu</PendingSubmitButton>
    </form>
  );
}
