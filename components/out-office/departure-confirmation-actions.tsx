"use client";

import { useActionState } from "react";
import { confirmOutOfficeDepartureAction } from "@/lib/out-office/actions";
import type { OutOfficeActionState } from "@/lib/out-office/actions";
import { CheckCircle2 } from "lucide-react";
import PendingSubmitButton from "@/components/shared/pending-submit-button";

export default function DepartureConfirmationActions({ requestId }: { requestId: string }) {
  const [state, action] = useActionState(confirmOutOfficeDepartureAction, {} as OutOfficeActionState);
  return <form action={action} className="space-y-2">
    <input type="hidden" name="requestId" value={requestId} />
    {state.error && <p role="alert" className="text-xs text-rose-700">{state.error}</p>}
    {state.success && <p role="status" className="text-xs text-emerald-700">Đã ghi nhận thời điểm ra.</p>}
    <PendingSubmitButton
      size="sm"
      icon={CheckCircle2}
      pendingLabel="Đang ghi nhận..."
      className="px-4 sm:min-h-11"
    >
      Xác nhận nhân viên bắt đầu ra
    </PendingSubmitButton>
  </form>;
}
