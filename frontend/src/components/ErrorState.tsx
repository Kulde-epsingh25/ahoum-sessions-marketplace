import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
  className?: string;
}

/** Calm error state with plain-language message (never raw error codes) and optional retry. */
export function ErrorState({
  message = "Something went quiet on our side. Please try again.",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start justify-between gap-4 rounded-[20px] border border-terracotta-500/35 bg-terracotta-50 px-5 py-4 sm:flex-row sm:items-center",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-terracotta-600"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-ink">{message}</p>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          className="shrink-0"
        >
          Try again
        </Button>
      )}
    </div>
  );
}
