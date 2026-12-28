"use client";

import { useActionState } from "react";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import { deleteTimesheetAction, publishTimesheetAction } from "@/lib/timesheet/actions";
import ActionMessage from "./action-message";

type Props = { id: string; label: string };

/** Nút chốt bản nháp hoặc bản tạm tính. `unlinked`: số dòng chưa gắn được tài khoản. */
export function PublishTimesheetButton({ id, label, unlinked, replaces }: Props & { unlinked: number; replaces: boolean }) {
  const [state, formAction] = useActionState(publishTimesheetAction, null);
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="id" value={id} />
      <ConfirmSubmitButton
        tone="primary"
        size="md"
        title={`Chốt công ${label}?`}
        message={
          <>
            Đây sẽ là bảng công chính thức, và tháng này không đồng bộ nữa.
            {replaces && " Bản đang dùng của tháng này sẽ bị thay thế."}
            {unlinked > 0 && ` ${unlinked} người chưa gắn được tài khoản.`}
          </>
        }
        confirmLabel="Chốt công"
        pendingLabel="Đang chốt..."
      >
        Chốt công
      </ConfirmSubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}

export function DeleteTimesheetButton({ id, label, isDraft, size = "md" }: Props & { isDraft: boolean; size?: "sm" | "md" }) {
  const [state, formAction] = useActionState(deleteTimesheetAction, null);
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="id" value={id} />
      <ConfirmSubmitButton
        variant="secondary"
        size={size}
        title={isDraft ? `Xoá bản nháp ${label}?` : `Gỡ bảng công ${label}?`}
        message={
          isDraft
            ? "File Excel trên máy bạn không bị ảnh hưởng, có thể tải lên lại."
            : "Tháng này sẽ hiện lại nếu còn trong Google Sheet hoặc được tải lên lại."
        }
        confirmLabel={isDraft ? "Xoá bản nháp" : "Gỡ bảng công"}
        pendingLabel="Đang xoá..."
      >
        {isDraft ? "Xoá bản nháp" : "Gỡ"}
      </ConfirmSubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
