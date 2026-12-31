"use client";

import { useActionState } from "react";
import Feedback from "@/components/admin/hr/feedback";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { agreePhotoNoticeAction } from "@/lib/photos/actions";
import { PHOTO_NOTICE_VERSION } from "@/lib/photos/rules";
import PhotoNotice from "./photo-notice";

/** Hiện thay cho nút chụp, nút gửi ảnh tới khi người dùng đồng ý; mỗi bản thông báo hỏi một lần. */
export default function PhotoConsentForm() {
  const [state, action] = useActionState(agreePhotoNoticeAction, {});
  return (
    <form action={action} className="space-y-4">
      <PhotoNotice />
      <input type="hidden" name="version" value={PHOTO_NOTICE_VERSION} />
      <PendingSubmitButton className="w-full sm:w-auto">Tôi đồng ý</PendingSubmitButton>
      <Feedback state={state} />
    </form>
  );
}
