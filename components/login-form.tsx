"use client";

import { useEffect, useActionState } from "react";
import { loginAction, ActionState } from "@/lib/auth/actions";
import { Mail, Lock, ArrowRight, AlertCircle } from "lucide-react";
import PasswordInput from "@/components/ui/password-input";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { keepFormValues } from "@/components/shared/form-error-alert";
import { isConnectionError } from "@/components/shared/error-fallback";
import { clearAllChatHistory } from "@/components/assistant/chat-storage";

/** Mất mạng lúc bấm đăng nhập: báo ngay trong form thay vì thay cả trang bằng màn hình lỗi. */
async function submitLogin(previous: ActionState, formData: FormData): Promise<ActionState> {
  try {
    return await loginAction(previous, formData);
  } catch (error) {
    if (!isConnectionError(error)) throw error;
    return { error: "Không kết nối được máy chủ. Hãy kiểm tra mạng rồi bấm đăng nhập lại." };
  }
}

export default function LoginForm({ next }: { next: string }) {
  const initialState: ActionState = {};
  const [state, formAction] = useActionState(submitLogin, initialState);

  // Mọi kiểu đăng xuất (bấm nút, hết phiên, bị đặt lại mật khẩu) đều về trang này:
  // xoá lịch sử chat AI còn sót trong tab (có thể chứa số liệu đồng nghiệp).
  useEffect(() => {
    clearAllChatHistory();
  }, []);

  return (
    <form action={formAction} ref={keepFormValues} className="space-y-6 sm:space-y-5">
      <input type="hidden" name="next" value={next} />
      {state.error && (
        <div className="flex items-center p-4 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-2xl">
          <AlertCircle className="w-5 h-5 mr-2.5 flex-shrink-0" />
          <span>{state.error}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="identifier"
          className="block text-sm sm:text-xs font-bold text-slate-700 uppercase tracking-wider mb-2"
        >
          Tên đăng nhập
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Mail className="w-5 h-5" />
          </div>
          <input
            id="identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            required
            placeholder="Ví dụ: hoangdm"
            className="block w-full pl-12 pr-4 py-3.5 sm:py-3 border border-slate-300 rounded-2xl sm:rounded-xl text-base sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-sm sm:text-xs font-bold text-slate-700 uppercase tracking-wider mb-2"
        >
          Mật khẩu
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 z-10 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Lock className="w-5 h-5" />
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            placeholder="••••••••"
            className="block w-full pl-12 py-3.5 sm:py-3 border border-slate-300 rounded-2xl sm:rounded-xl text-base sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
        </div>
      </div>

      <div className="pt-1 sm:pt-2">
        <PendingSubmitButton
          size="lg"
          pendingLabel="Đang xác thực tài khoản..."
          className="w-full touch-manipulation shadow-xs"
        >
          Đăng nhập hệ thống
          <ArrowRight className="h-4 w-4" aria-hidden />
        </PendingSubmitButton>
      </div>
    </form>
  );
}
