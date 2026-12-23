"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { confirmOutOfficeDepartureAction } from "@/lib/out-office/actions";
import type { OutOfficeActionState } from "@/lib/out-office/actions";
import { CheckCircle2, Loader2 } from "lucide-react";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
    {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
    {pending ? "Đang ghi nhận..." : "Xác nhận nhân viên bắt đầu ra"}
  </button>;
}

export default function DepartureConfirmationActions({ requestId }: { requestId: string }) {
  const [state, action] = useActionState(confirmOutOfficeDepartureAction, {} as OutOfficeActionState);
  return <form action={action} className="space-y-2">
    <input type="hidden" name="requestId" value={requestId} />
    {state.error && <p role="alert" className="text-xs text-rose-700">{state.error}</p>}
    {state.success && <p role="status" className="text-xs text-emerald-700">Đã ghi nhận thời điểm ra.</p>}
    <SubmitButton />
  </form>;
}
