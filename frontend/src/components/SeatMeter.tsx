import { cn } from "../lib/utils";

interface SeatMeterProps {
  capacity: number;
  seatsTaken: number;
  className?: string;
}

/** Thin occupancy bar + plain-language seat count. Terracotta at <= 3 left; "Full" at 0. */
export function SeatMeter({ capacity, seatsTaken, className }: SeatMeterProps) {
  const safeCap = Math.max(1, capacity);
  const clampedTaken = Math.min(safeCap, Math.max(0, seatsTaken));
  const seatsLeft = Math.max(0, safeCap - clampedTaken);
  const pct = Math.round((clampedTaken / safeCap) * 100);
  const isFull = seatsLeft === 0;
  const isLow = seatsLeft > 0 && seatsLeft <= 3;

  const label = isFull
    ? "Full"
    : seatsLeft === 1
      ? "1 seat left"
      : `${seatsLeft} seats left`;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between text-xs">
        <span
          className={cn(
            "font-medium",
            isFull || isLow ? "text-terracotta-600" : "text-stone-600"
          )}
        >
          {label}
        </span>
        <span className="tabular-nums text-stone-500">
          {clampedTaken}/{safeCap}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={safeCap}
        aria-valuenow={clampedTaken}
        aria-label={`${label} out of ${safeCap} seats`}
        className="h-1.5 w-full overflow-hidden rounded-full bg-ivory"
      >
        <div
          className={cn(
            "h-full rounded-full transition-smooth",
            isFull || isLow ? "bg-terracotta-500" : "bg-forest"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
