import { cn } from "@/lib/utils";

const sizeClasses = {
  sm: "text-base",
  md: "text-lg",
  lg: "text-xl",
  xl: "text-2xl",
};

export function Logo({ size = "lg", className }: { size?: keyof typeof sizeClasses; className?: string }) {
  return <span className={cn("font-display font-bold tracking-tight text-slate-900 dark:text-white", sizeClasses[size], className)}>CIT</span>;
}
