import { z } from "zod";
import { USAGE_DEVICES, USAGE_EVENTS, USAGE_FORMS } from "./events";

const MAX_DURATION_SECONDS = 24 * 60 * 60;

/** Tách khỏi events.ts để form tạo đơn ở trình duyệt không phải tải zod. */
export const usageEventSchema = z
  .object({
    event: z.enum(USAGE_EVENTS),
    form: z.enum(USAGE_FORMS),
    device: z.enum(USAGE_DEVICES),
    durationSeconds: z.number().int().min(0).max(MAX_DURATION_SECONDS).optional(),
  })
  .strict();
