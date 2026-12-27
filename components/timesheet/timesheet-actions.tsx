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
            Đây sẽ là bảng công chính thức nhân viên xem được, và tháng này không đồng bộ nữa.
            {replaces && " Bản nhân viên đang xem của tháng này sẽ bị thay thế."}
            {unlinked > 0 && ` ${unlinked} người chưa gắn được tài khoản sẽ chưa xem được.`}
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

export function DeleteTimesheetButton({ id, label, isDraft }: Props & { isDraft: boolean }) {
  const [state, formAction] = useActionState(deleteTimesheetAction, null);
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="id" value={id} />
      <ConfirmSubmitButton
        variant="secondary"
        size={isDraft ? "md" : "sm"}
        title={isDraft ? `Xoá bản nháp ${label}?` : `Gỡ bảng công ${label}?`}
        message={
          isDraft
            ? "File Excel trên máy bạn không bị ảnh hưởng, có thể tải lên lại."
            : "Nhân viên không xem được công tháng này nữa, trừ khi tháng này được đồng bộ hoặc tải lên lại."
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
