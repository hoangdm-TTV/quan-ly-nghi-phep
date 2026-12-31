import sharp from "sharp";

/** Ảnh nằm ngang 1600x1200, nặng và nhiều chi tiết như ảnh điện thoại; tệp ghi giờ chụp (giờ Việt Nam) và vị trí. */
export function phonePhoto(takenAt: Date) {
  const localTime = new Date(takenAt.getTime() + 7 * 60 * 60_000).toISOString().slice(0, 19);
  return sharp({
    create: {
      width: 1600, height: 1200, channels: 3, background: "#888",
      noise: { type: "gaussian", mean: 128, sigma: 20 },
    },
  })
    .withExif({
      IFD2: { DateTimeOriginal: localTime.replaceAll("-", ":").replace("T", " ") },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "21/1 1/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "105/1 51/1 0/1" },
    })
    .jpeg({ quality: 90 });
}
