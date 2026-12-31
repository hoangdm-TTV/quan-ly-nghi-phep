/** Cài đặt giờ tự nhắc đơn chờ quá 24 giờ, Admin sửa trên web. Dùng được cả ở server và client. */

export type ReminderSettings = { enabled: boolean; hour: number };

/** Từ giờ này trở đi thì để sáng hôm sau, không làm phiền buổi tối. */
export const LAST_REMINDER_HOUR = 18;
const DEFAULT_HOUR = 8;

/** Dùng khi Admin chưa lưu gì trên web: `REMINDER_HOUR` là giờ hợp lệ thì bật vào giờ đó, còn lại (vd. off) là tắt. */
export function defaultReminderSettings(value = process.env.REMINDER_HOUR): ReminderSettings {
  const hour = value?.trim() ? Number(value) : NaN;
  const isValid = Number.isInteger(hour) && hour >= 0 && hour < LAST_REMINDER_HOUR;
  return { enabled: isValid, hour: isValid ? hour : DEFAULT_HOUR };
}

/**
 * Máy để trống `REMINDER_HOUR` thì không bao giờ tự nhắc, dù Admin đã bật trên web: bản chạy thử hay dùng bản sao database
 * thật và chung khóa thông báo đẩy, nhắc ở đó sẽ nhắn tới điện thoại của người thật. deploy.sh đặt sẵn biến này trên VPS.
 */
export const canSendReminders = (value = process.env.REMINDER_HOUR) => Boolean(value?.trim());
