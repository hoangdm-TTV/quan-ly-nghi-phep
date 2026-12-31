import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

type Rules = Record<string, Record<string, string>>;

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // Màu chủ đạo: bg-brand, hover:bg-brand-dark, ring-brand/20…
        brand: { DEFAULT: "#005a3c", dark: "#044e3f" },
      },
      // Code đang dùng một số class chỉ có ở Tailwind v4 (shadow-xs, shadow-2xs,
      // backdrop-blur-xs, border-l-3); khai báo lại với đúng giá trị của v4.
      boxShadow: {
        "2xs": "0 1px rgb(0 0 0 / 0.05)",
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
      },
      backdropBlur: {
        xs: "4px",
      },
      borderWidth: {
        3: "3px",
      },
    },
  },
  plugins: [
    // mouse: = màn hình từ 640px VÀ dùng chuột/bàn di. Dùng để thu nhỏ nút, ô nhập (mouse:min-h-0):
    // máy tính bảng tuy rộng nhưng bấm bằng ngón tay nên vẫn giữ cỡ ≥ 44px.
    plugin(({ addVariant }) => {
      addVariant("mouse", "@media (min-width: 640px) and (hover: hover) and (pointer: fine)");
    }),
    // iOS < 14.5, Chrome < 87 chưa có `inset`: khai báo thêm bốn cạnh.
    plugin(({ matchUtilities, theme }) => {
      matchUtilities(
        { inset: (value) => ({ "@supports not (inset: 0)": { top: value, right: value, bottom: value, left: value } }) },
        { values: theme("inset"), supportsNegativeValues: true },
      );
    }),
    // iOS < 14.5, Chrome < 84 chưa có `gap` cho flex: thay bằng margin khi lib/browser/old-browsers.ts đã đánh dấu.
    plugin(({ matchUtilities, theme }) => {
      const flex = (rest: string, child: string) =>
        [".flex", ".inline-flex"].map((display) => `[data-flex-gap="none"] &${display}${rest} > ${child}`).join(", ");
      const row = flex(":not(.flex-col):not(.flex-col-reverse):not(.flex-wrap)", "* + *:not(.ml-auto)");
      const column = flex(".flex-col", "* + *:not(.mt-auto)");
      const columnReverse = flex(".flex-col-reverse", "* + *");
      const wrap = flex(".flex-wrap", "*");
      // Biểu tượng đứng cạnh chữ trần: chữ không phải phần tử nên các luật trên không tách được.
      const loneIcon = flex("", "svg:only-child");
      const values = theme("gap");
      matchUtilities(
        {
          gap: (value): Rules => ({
            [row]: { marginLeft: value },
            [column]: { marginTop: value },
            [columnReverse]: { marginBottom: value },
            [wrap]: { marginRight: value, marginBottom: value },
            [loneIcon]: { marginLeft: value, marginRight: value },
          }),
          "gap-x": (value): Rules => ({ [row]: { marginLeft: value }, [wrap]: { marginRight: value } }),
          "gap-y": (value): Rules => ({ [column]: { marginTop: value }, [wrap]: { marginBottom: value } }),
        },
        { values },
      );
    }),
  ],
};
export default config;
