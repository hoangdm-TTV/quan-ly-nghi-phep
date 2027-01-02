/** Chia người trong bảng lương theo chức vụ. Dùng được cả ở server và client. */

/** Khóa so chức vụ: "Bảo Vệ  VP" và "bảo vệ vp" là một. Rỗng: chưa có chức vụ. */
export const positionKey = (position: string | null | undefined) =>
  (position ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi");

export interface PositionGroup {
  key: string;
  label: string;
  count: number;
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase("vi") + text.slice(1);

/** Các chức vụ xếp theo tên, chưa có chức vụ đứng cuối. `savedKeys`: chức vụ đã có mức lương dù tháng này không có ai. */
export function positionGroups(people: Array<{ position: string }>, savedKeys: Iterable<string>): PositionGroup[] {
  const groups = new Map<string, PositionGroup>();
  for (const { position } of people) {
    const key = positionKey(position);
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { key, label: key ? position.replace(/\s+/g, " ").trim() : "Chưa có chức vụ", count: 1 });
  }
  for (const key of savedKeys) if (!groups.has(key)) groups.set(key, { key, label: capitalize(key), count: 0 });
  return [...groups.values()].sort((a, b) => Number(!a.key) - Number(!b.key) || a.label.localeCompare(b.label, "vi"));
}
