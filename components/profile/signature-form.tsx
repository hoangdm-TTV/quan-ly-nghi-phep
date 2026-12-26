"use client";

import { useEffect, useState, useActionState } from "react";
import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import SignatureField from "@/components/signature/signature-field";
import {
  saveSignatureAction,
  SignatureActionState,
} from "@/lib/signatures/actions";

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
      <PendingSubmitButton icon={Save}>Lưu chữ ký mẫu</PendingSubmitButton>
    </form>
  );
}
