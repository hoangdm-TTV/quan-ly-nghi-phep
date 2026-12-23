"use client";

import { useEffect, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, ActionState } from "@/lib/auth/actions";
import { Mail, Lock, Loader2, ArrowRight, AlertCircle } from "lucide-react";
import PasswordInput from "@/components/ui/password-input";
import { clearAllChatHistory } from "@/components/assistant/chat-storage";

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full min-h-[52px] sm:min-h-0 flex items-center justify-center py-3.5 sm:py-3 px-4 rounded-2xl sm:rounded-xl shadow-xs text-base sm:text-sm font-bold text-white bg-[#005a3c] hover:bg-[#044e3f] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#005a3c] disabled:opacity-50 transition-all touch-manipulation"
    >
      {pending ? (
        <>
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          Đang xác thực tài khoản...
        </>
      ) : (
        <>
          Đăng nhập hệ thống
          <ArrowRight className="w-4 h-4 ml-2" />
        </>
      )}
    </button>
  );
}

export default function LoginForm() {
  const initialState: ActionState = {};
  const [state, formAction] = useActionState(loginAction, initialState);

  // Mọi kiểu đăng xuất (bấm nút, hết phiên, bị đặt lại mật khẩu) đều về trang này:
  // xoá lịch sử chat AI còn sót trong tab (có thể chứa số liệu đồng nghiệp).
  useEffect(() => {
    clearAllChatHistory();
  }, []);

  return (
    <form action={formAction} className="space-y-6 sm:space-y-5">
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
            className="block w-full pl-12 pr-4 py-3.5 sm:py-3 border border-slate-300 rounded-2xl sm:rounded-xl text-base sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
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
            className="block w-full pl-12 py-3.5 sm:py-3 border border-slate-300 rounded-2xl sm:rounded-xl text-base sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
          />
        </div>
      </div>

      <div className="pt-1 sm:pt-2">
        <SubmitButton />
      </div>
    </form>
  );
}
