import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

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
  ],
};
export default config;
