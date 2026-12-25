/**
 * Webpack loader: backport bản vá facebook/react#36134 vào react-dom đóng kèm Next 15.5.
 *
 * Lỗi (vercel/next.js#86151): khi trang có <Suspense>/loading.tsx, dữ liệu về đúng lúc
 * React đang render thì tín hiệu "có dữ liệu" bị bỏ qua → lọc, gửi form, Back bị treo.
 * Bản vá ghi lại tín hiệu đó để React render lại.
 *
 * Bản vá này KHÔNG đủ cho loading.tsx: bấm Back nhanh vẫn giữ nội dung trang cũ
 * (lỗi React khác) → không thêm loading.tsx khi còn dùng Next 15.5.
 *
 * Next ≥ 16.3 đã có sẵn bản vá: khi nâng cấp, build sẽ báo lỗi ở đây → xoá file này
 * và phần `webpack` trong next.config.mjs.
 */
const PATCHES = [
  // react-dom-client.production.js
  [
    "? 0 === (executionContext & 2) && prepareFreshStack(root, 0)",
    "? 0 === (executionContext & 2) ? prepareFreshStack(root, 0) : (workInProgressRootPingedLanes |= pingedLanes)",
  ],
  // react-dom-client.development.js
  [
    "? (executionContext & RenderContext) === NoContext && prepareFreshStack(root, 0)",
    "? (executionContext & RenderContext) === NoContext ? prepareFreshStack(root, 0) : (workInProgressRootPingedLanes |= pingedLanes)",
  ],
];

module.exports = function patchReactSuspense(source) {
  for (const [before, after] of PATCHES) {
    // Bản development xuống dòng giữa biểu thức: so khớp không phụ thuộc khoảng trắng.
    const pattern = new RegExp(
      before.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"),
      "g",
    );
    if ((source.match(pattern) || []).length === 1) {
      return source.replace(pattern, () => after);
    }
  }
  throw new Error(
    "Không tìm thấy đoạn cần vá trong react-dom của Next (vừa đổi phiên bản?). " +
      "Xem hướng dẫn trong scripts/patch-react-suspense-loader.cjs.",
  );
};
