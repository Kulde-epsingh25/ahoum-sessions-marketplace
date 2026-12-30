import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface HoldCountdownProps {
  expiresAt: string;
}

export function HoldCountdown({ expiresAt }: HoldCountdownProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, new Date(expiresAt).getTime() - Date.now())
  );

  useEffect(() => {
    const tick = () => {
      setRemainingMs(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (remainingMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
        <Clock className="h-3.5 w-3.5" />
        Hold expired — refreshing shortly
      </span>
    );
  }

  const totalSec = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, "0");

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
      <Clock className="h-3.5 w-3.5" />
      Seat held: {mins}:{secs} left
    </span>
  );
}
