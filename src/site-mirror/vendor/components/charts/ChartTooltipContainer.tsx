// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import type { ReactNode } from "react";
import { useScreenSize } from "@/site-mirror/vendor/hooks/useScreenSize";
import { cn } from "@/site-mirror/vendor/lib/utils";

export function ChartTooltipContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { isMobile } = useScreenSize();

  return (
    <div
      className={cn(
        isMobile ? "max-w-[280px]" : "max-w-[400px]",
        "bg-black-1 px-4 py-3 rounded-level-2",
        "z-[60] relative text-xs text-grey",
        className,
      )}
    >
      {children}
    </div>
  );
}
