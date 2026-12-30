import { expect, it } from "vitest";
import { pageOf, paginate, parsePageRequest } from "@/lib/pagination";

const rows = Array.from({ length: 45 }, (_, index) => index + 1);

it("đọc trang từ URL, giá trị lạ về mặc định", () => {
  expect(parsePageRequest({ page: "3", pageSize: "50" })).toEqual({ page: 3, pageSize: 50 });
  for (const params of [{}, { page: "abc", pageSize: "7" }, { page: "-2", pageSize: "" }]) {
    expect(parsePageRequest(params)).toEqual({ page: 1, pageSize: 20 });
  }
});

it("cắt trang, trang vượt quá thì về trang cuối", () => {
  expect(paginate(rows, { page: 1, pageSize: 20 }).controls).toEqual({ page: 1, pageSize: 20, total: 45, hasNext: true });
  const last = paginate(rows, { page: 99, pageSize: 20 });
  expect(last.items).toEqual([41, 42, 43, 44, 45]);
  expect(last.controls).toMatchObject({ page: 3, hasNext: false });
  expect(paginate([], { page: 2, pageSize: 10 })).toEqual({ items: [], controls: { page: 1, pageSize: 10, total: 0, hasNext: false } });
});

it("vị trí đọc từ DB theo trang, trang vượt quá thì về trang cuối", () => {
  expect(pageOf({ page: 2, pageSize: 20 }, 45).rowLimit).toEqual({ limit: 20, offset: 20 });
  expect(pageOf({ page: 9, pageSize: 20 }, 45).rowLimit).toEqual({ limit: 20, offset: 40 });
  expect(pageOf({ page: 9, pageSize: 20 }, 0)).toEqual({
    controls: { page: 1, pageSize: 20, total: 0, hasNext: false },
    rowLimit: { limit: 20, offset: 0 },
  });
});
