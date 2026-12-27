"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useOptimistic, useTransition, type ComponentProps } from "react";

/**
 * Chuyển trang từ menu: `target` là mục vừa bấm, có giá trị ngay lúc bấm và tự về null khi
 * trang mới đã mở. Menu tô sáng theo `target` nên không cần vòng xoay hay vạch chờ.
 */
export function useMenuNavigation() {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [target, setTarget] = useOptimistic<string | null>(null);
  const navigate = useCallback(
    (href: string) =>
      startTransition(() => {
        setTarget(href);
        router.push(href);
      }),
    [router, setTarget],
  );
  return { target, navigate };
}

type MenuLinkProps = Omit<ComponentProps<typeof Link>, "href" | "prefetch" | "onNavigate"> & {
  href: string;
  /** Lấy từ useMenuNavigation khi menu cần tô sáng mục vừa bấm. */
  navigate?: (href: string) => void;
};

/**
 * Link của menu: rê chuột, chạm hoặc focus là tải trước cả dữ liệu, nên lúc bấm trang đã sẵn.
 * Dữ liệu tải trước dùng tối đa 30 giây (`staleTimes.static` trong next.config.mjs).
 * Next tắt tải trước khi chạy `npm run dev`; muốn thấy đúng tốc độ phải build.
 */
export default function MenuLink({ href, navigate, ...props }: MenuLinkProps) {
  const router = useRouter();
  const preload = () => router.prefetch(href);
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onMouseEnter={preload}
      onTouchStart={preload}
      onFocus={preload}
      onNavigate={(event) => {
        if (!navigate) return;
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
