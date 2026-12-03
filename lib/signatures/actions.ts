"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { parseSignatureDataUrl, saveUserSignature } from "./server";

export type SignatureActionState = {
  success?: boolean;
  error?: string;
};

/** Lưu chữ ký mẫu của người đang đăng nhập (trang Hồ sơ). */
export async function saveSignatureAction(
  _prevState: SignatureActionState | null,
  formData: FormData,
): Promise<SignatureActionState> {
  const user = await requireAuth();
  const signature = parseSignatureDataUrl(formData.get("signatureData"));
  if (!signature) {
    return { error: "Vui lòng ký vào ô chữ ký trước khi lưu." };
  }
  try {
    await saveUserSignature(user.id, signature);
  } catch (error) {
    console.error("[Save Signature Error]", error);
    return { error: "Không thể lưu chữ ký lúc này. Vui lòng thử lại sau." };
  }
  revalidatePath("/profile");
  return { success: true };
}
