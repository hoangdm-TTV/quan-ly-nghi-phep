import { expect, test } from "@playwright/test";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/**
 * Chụp ảnh chấm công trên nhân của iPhone (WebKit) và Android. Máy ảnh là hình vẽ giả, nên vẫn phải thử máy thật
 * theo docs/KIEM-THU-DIEN-THOAI.md.
 */
test.use({ geolocation: { latitude: 21.028511, longitude: 105.854167, accuracy: 15 }, permissions: ["geolocation"] });

test.afterAll(async () => {
  await db().query("DELETE FROM hourly_checks");
  await db().query("DELETE FROM hourly_check_members");
  await closeDb();
});

test("nhân viên chụp, gửi và xem lại ảnh; ảnh quá hạn thì báo đã tự xóa", async ({ page }) => {
  const { staff } = fixtures().users;
  await db().query("DELETE FROM hourly_checks");
  await db().query("DELETE FROM hourly_check_members");
  await db().query(
    "INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct) VALUES ($1, '2026-01-01', '{8,9}', TRUE)",
    [staff.id],
  );
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    setInterval(() => {
      context.fillStyle = `hsl(${Date.now() % 360} 70% 50%)`;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }, 50);
    const media = navigator.mediaDevices ?? {};
    if ("captureStream" in canvas && "MediaStream" in window) {
      media.getUserMedia = async () => canvas.captureStream(20);
    } else {
      // WebKit trên Windows không có luồng hình: thay thẻ video bằng hình vẽ, phần đóng dấu ảnh và gửi vẫn chạy thật.
      media.getUserMedia = async () => ({ getTracks: () => [] }) as unknown as MediaStream;
      const video = HTMLVideoElement.prototype;
      Object.defineProperty(HTMLMediaElement.prototype, "srcObject", { configurable: true, get: () => null, set: () => undefined });
      Object.defineProperty(video, "videoWidth", { configurable: true, get: () => canvas.width });
      Object.defineProperty(video, "videoHeight", { configurable: true, get: () => canvas.height });
      video.play = async () => undefined;
      const draw = CanvasRenderingContext2D.prototype.drawImage as (...args: unknown[]) => void;
      CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, source: unknown, ...rest: unknown[]) {
        draw.call(this, source instanceof HTMLVideoElement ? canvas : source, ...rest);
      } as typeof CanvasRenderingContext2D.prototype.drawImage;
    }
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: media });
  });
  await page.route("**/api/hourly-checks/address?*", (route) => route.fulfill({ json: { address: "Phố Đinh Tiên Hoàng" } }));

  await loginAs(page, staff);
  await page.goto("/hourly-check");
  await page.getByRole("button", { name: "Chụp ảnh chấm công" }).click();
  const dialog = page.getByRole("dialog", { name: "Chụp ảnh chấm công" });
  await dialog.getByRole("button", { name: "Chụp", exact: true }).click();
  await expect(dialog.getByAltText("Ảnh vừa chụp")).toBeVisible();
  const send = dialog.getByRole("button", { name: "Gửi chấm công" });
  await expect(send).toBeInViewport({ ratio: 1 });
  await send.click();
  await expect(page.getByRole("status").filter({ hasText: "Đã chấm khung giờ" })).toBeVisible();

  const slot = page.getByRole("button", { name: /Xem ảnh khung giờ/ });
  await slot.click();
  const photo = page.getByAltText("Ảnh chấm công");
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(300);

  await db().query("UPDATE hourly_checks SET photo_data = NULL");
  await page.reload();
  await slot.click();
  await expect(page.getByText("Ảnh đã tự xóa vì hết hạn giữ.")).toBeVisible();
  await expect(photo).toHaveCount(0);
});
