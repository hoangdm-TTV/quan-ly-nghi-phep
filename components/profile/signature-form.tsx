"use client";

import { useEffect, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2, Loader2, Save } from "lucide-react";
import SignatureField from "@/components/signature/signature-field";
import {
  saveSignatureAction,
  SignatureActionState,
} from "@/lib/signatures/actions";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center rounded-lg bg-[#005a3c] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#044e3f] disabled:opacity-50 sm:min-h-0"
    >
      {pending ? (
        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
      ) : (
        <Save className="mr-1.5 h-4 w-4" />
      )}
      Lưu chữ ký mẫu
    </button>
  );
}

export default function SignatureForm() {
  const initialState: SignatureActionState = {};
  const [state, formAction] = useActionState(saveSignatureAction, initialState);
  const [version, setVersion] = useState(0);

  // Lưu xong thì nạp lại ô chữ ký để hiển thị chữ ký mẫu mới.
  useEffect(() => {
    if (state.success) setVersion((value) => value + 1);
  }, [state]);

  return (
    <form action={formAction} className="space-y-3">
      <SignatureField key={version} label="Chữ ký mẫu" />
      {state.error && (
        <div className="flex items-center rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <AlertCircle className="mr-1.5 h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}
      {state.success && (
        <div className="flex items-center rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="mr-1.5 h-4 w-4 shrink-0" />
          <span>Đã lưu chữ ký mẫu.</span>
        </div>
      )}
      <SaveButton />
    </form>
  );
}
