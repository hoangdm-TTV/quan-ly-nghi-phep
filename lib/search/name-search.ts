/** Bỏ dấu, chữ thường, gộp khoảng trắng — để tìm tên không phân biệt dấu. */
export function normalizeNameSearch(value: string) {
  return stripMarks(lowerWords(value));
}

function lowerWords(value: string) {
  return value.toLocaleLowerCase("vi").normalize("NFC").replace(/\s+/g, " ").trim();
}

function stripMarks(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");
}

/**
 * Lọc + xếp hạng theo tên. Mọi từ gõ vào phải nằm đâu đó trong chuỗi (bỏ dấu).
 * Thứ tự ưu tiên (số nhỏ đứng trước):
 *  - đúng dấu như gõ ("nguyên" ≠ "nguyễn") trước, bỏ dấu mới khớp sau;
 *  - khớp nguyên cả từ trước, khớp một phần từ sau;
 *  - khớp vào TÊN (từ cuối của họ tên) trước, khớp vào họ/đệm sau.
 * Nhờ vậy gõ "nguyên" sẽ ra người tên Nguyên trước cả trăm người họ Nguyễn.
 */
export function rankByName<T>(
  items: T[],
  query: string,
  getName: (item: T) => string,
  getExtra: (item: T) => string = () => "",
): T[] {
  const exactQuery = lowerWords(query);
  if (!exactQuery) return items;
  const exactWords = exactQuery.split(" ");
  const plainWords = exactWords.map(stripMarks);

  const scored: Array<{ item: T; score: number; name: string }> = [];
  for (const item of items) {
    const name = getName(item);
    const exactName = lowerWords(name);
    const plainName = stripMarks(exactName);
    const plainAll = `${plainName} ${stripMarks(lowerWords(getExtra(item)))}`;
    if (!plainWords.every((word) => plainAll.includes(word))) continue;

    const exactTokens = exactName.split(" ");
    const plainTokens = plainName.split(" ");
    const lastExact = exactTokens[exactTokens.length - 1] || "";
    const lastPlain = plainTokens[plainTokens.length - 1] || "";

    let score = 0;
    for (let i = 0; i < exactWords.length; i++) {
      const ew = exactWords[i];
      const pw = plainWords[i];
      if (exactTokens.includes(ew)) score += ew === lastExact ? 0 : 1;
      else if (exactName.includes(ew)) score += 2;
      else if (plainTokens.includes(pw)) score += pw === lastPlain ? 3 : 4;
      else if (plainName.includes(pw)) score += 5;
      else score += 6; // chỉ khớp mã NV/thông tin phụ
    }
    scored.push({ item, score, name: exactName });
  }
  scored.sort(
    (a, b) => a.score - b.score || a.name.localeCompare(b.name, "vi"),
  );
  return scored.map((entry) => entry.item);
}
