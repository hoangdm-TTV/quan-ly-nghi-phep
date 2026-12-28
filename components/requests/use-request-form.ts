"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { clearRequestDraft } from "@/components/requests/request-draft";
import { keepFormValues } from "@/components/shared/form-error-alert";
import { sendUsageEvent } from "@/components/requests/usage-client";
import type { UsageForm } from "@/lib/usage/events";

const CONNECTION_ERROR =
  "Chưa nhận được phản hồi từ máy chủ. Nội dung vẫn được giữ; hãy kiểm tra mạng và danh sách đơn của bạn trước khi gửi lại.";

/** Lỗi redirect của Next có dạng "NEXT_REDIRECT;push;/leave;307;". */
function isLoginRedirect(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && /;(https?:\/\/[^/;]+)?\/login([?;]|$)/.test(digest);
}

/**
 * Luồng gửi chung của hai form tạo đơn: bấm gửi → xem lại → xác nhận → server action.
 * Gửi được (action chuyển trang) thì xoá nháp; lỗi hoặc mất mạng thì ở lại form.
 */
export function useRequestForm<State extends { error?: string }>({
  form,
  draftKey,
  action,
  onReview,
}: {
  form: UsageForm;
  draftKey: string;
  action: (previous: State, data: FormData) => Promise<State>;
  /** Lấy dữ liệu cho hộp xem lại; trả false để không mở. */
  onReview: (data: FormData) => boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const openedAtRef = useRef(0);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => keepFormValues(formRef.current), []);

  useEffect(() => {
    openedAtRef.current = Date.now();
    sendUsageEvent({ event: "FORM_OPEN", form });
  }, [form]);

  const [state, formAction] = useActionState(
    async (previous: Awaited<State>, data: FormData): Promise<State> => {
      try {
        const result = await action(previous as State, data);
        if (result.error) sendUsageEvent({ event: "SUBMIT_REJECTED", form });
        return result;
      } catch (error) {
        try {
          unstable_rethrow(error);
        } catch (redirectError) {
          // Hết phiên cũng là một lần chuyển trang: giữ nháp để đăng nhập lại gửi tiếp.
          if (!isLoginRedirect(error)) {
            clearRequestDraft(draftKey);
            const seconds = Math.round((Date.now() - openedAtRef.current) / 1000);
            sendUsageEvent({
              event: "SUBMIT_OK",
              form,
              durationSeconds: Math.min(seconds, 86_400),
            });
          }
          throw redirectError;
        }
        sendUsageEvent({ event: "SUBMIT_FAILED", form });
        return { error: CONNECTION_ERROR } as State;
      }
    },
    {} as Awaited<State>,
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }
    event.preventDefault();
    if (onReview(new FormData(event.currentTarget))) setReviewOpen(true);
  }

  function confirmSubmit() {
    confirmedRef.current = true;
    setReviewOpen(false);
    formRef.current?.requestSubmit();
    // Trình duyệt chặn gửi (ô không hợp lệ) thì onSubmit không chạy: lần sau vẫn phải xem lại.
    confirmedRef.current = false;
  }

  return {
    state,
    formAction,
    formRef,
    handleSubmit,
    reviewOpen,
    closeReview: () => setReviewOpen(false),
    confirmSubmit,
  };
}
