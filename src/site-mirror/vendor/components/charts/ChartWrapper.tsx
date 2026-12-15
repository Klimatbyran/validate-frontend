// @ts-nocheck -- copied from Klimatbyran/frontend by scripts/sync-site-mirror.mjs
import React from "react";
import { cn } from "@/site-mirror/vendor/lib/utils";

interface ChartWrapperProps {
  children: React.ReactNode;
  className?: string;
}

export const ChartWrapper: React.FC<ChartWrapperProps> = ({
  children,
  className = "",
}) => {
  return (
    <div
      className={cn("w-full h-full flex flex-col overflow-visible", className)}
    >
      {children}
    </div>
  );
};
