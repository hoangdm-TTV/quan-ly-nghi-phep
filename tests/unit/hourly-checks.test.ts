import { describe, expect, it } from "vitest";
import { HOURLY_GROUPS, missedHours, shiftOf, slotStatus } from "@/lib/hourly-checks/rules";
import type { Session } from "@/lib/timesheet/work-rules";

const at = (hour: number, minute = 0) => hour * 60 + minute;
const REQUIRED = HOURLY_GROUPS.RECEPTION.hours;
const full: Session = [at(5, 30), at(22)];
const punched = (except: number[] = []) => new Map(REQUIRED.filter((hour) => !except.includes(hour)).map((hour) => [hour, 3]));

describe("giờ thiếu lần chấm", () => {
  it("chấm trong 15 phút đầu là đúng giờ, muộn hơn hoặc không chấm là thiếu", () => {
    expect([undefined, 0, 15, 16].map(slotStatus)).toEqual(["NONE", "ON_TIME", "ON_TIME", "LATE"]);
    expect(missedHours(REQUIRED, punched(), full)).toEqual([]);
    expect(missedHours(REQUIRED, punched([10, 15]).set(15, 20), full)).toEqual([10, 15]);
  });

  it("giờ chưa vào hoặc đã về không tính: phần đó luật đã trừ", () => {
    expect(missedHours(REQUIRED, new Map(), [at(9, 30), at(15, 10)])).toEqual([10, 11, 12, 14]);
    expect(missedHours(REQUIRED, new Map(), [at(8), at(9, 15)])).toEqual([8, 9]);
  });

  it("giờ đang ra ngoài có đơn không tính, việc công lẫn việc riêng", () => {
    const outings = { work: [[at(9), at(11)]] as Session[], personal: [[at(14, 10), at(15)]] as Session[] };
    expect(missedHours([8, 9, 10, 11, 14, 15], new Map([[8, 1]]), full, outings)).toEqual([11, 15]);
  });

  it("đọc giờ vào ra; thiếu một lần hoặc ca qua đêm thì chưa tính", () => {
    expect(shiftOf(["05:30", "22:00", "", ""])).toEqual(full);
    expect([shiftOf(["05:30", "", "", ""]), shiftOf(["19:00", "07:00", "", ""]), shiftOf(["P", "", "", ""]), shiftOf(undefined)]).toEqual([null, null, null, null]);
  });
});
