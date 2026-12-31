import "server-only";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";

const TICK_MS = 60 * 60_000;

export const vietnamHour = (now: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23" }).format(now));

declare global {
  var __dailyJobs: Map<string, NodeJS.Timeout> | undefined;
}

/**
 * Chạy `run` mỗi ngày một lần, trong khoảng giờ Việt Nam từ `from` tới trước `until`; trả về false hoặc báo lỗi thì
 * lượt sau (mặc định một giờ, đổi bằng `everyMs`) chạy lại. Khởi động lại thì chạy lại trong ngày, nên `run` phải chạy hai lần cũng không sao.
 */
export function startDailyJob(
  name: string,
  { from, until, everyMs = TICK_MS }: { from: number; until: number; everyMs?: number },
  run: (today: string) => Promise<boolean>,
) {
  const jobs = (globalThis.__dailyJobs ??= new Map());
  if (jobs.has(name)) return;
  let running = false;
  let finishedDay = "";
  const tick = async () => {
    const now = new Date();
    const today = getVietnamDateOnly(now);
    const hour = vietnamHour(now);
    if (running || today === finishedDay || hour < from || hour >= until) return;
    running = true;
    try {
      if (await run(today)) finishedDay = today;
    } catch (error) {
      console.error(`[Daily Job Error] ${name}:`, error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };
  // Chạy ngay khi khởi động: máy chủ hay khởi động lại thì vẫn không bỏ sót ngày nào.
  void tick();
  const timer = setInterval(tick, everyMs);
  timer.unref();
  jobs.set(name, timer);
}
