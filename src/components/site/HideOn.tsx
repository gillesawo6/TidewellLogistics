"use client";
import { usePathname } from "next/navigation";

/** Renders its children except on the listed paths (no wrapper element, so layouts stay intact). */
export function HideOn({ paths, children }: { paths: string[]; children: React.ReactNode }) {
  const pathname = usePathname();
  return paths.includes(pathname) ? null : <>{children}</>;
}
