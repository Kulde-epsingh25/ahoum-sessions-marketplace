import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "../../lib/utils";

interface BaseFieldProps {
  label?: string;
  helper?: string;
  error?: string;
  id?: string;
  className?: string;
}

const inputBaseCls =
  "w-full rounded-[14px] border bg-white px-3.5 text-sm text-ink placeholder:text-stone-400 transition-smooth focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:opacity-55";

function FieldMeta({
  id,
  helper,
  error,
  counter,
}: {
  id: string;
  helper?: string;
  error?: string;
  counter?: string;
}) {
  if (!helper && !error && !counter) return null;
  return (
    <div className="mt-1.5 flex items-start justify-between gap-2 text-xs">
      <div className="min-w-0">
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="flex items-start gap-1 font-medium text-terracotta-600"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : helper ? (
          <p id={`${id}-helper`} className="text-stone-500">
            {helper}
          </p>
        ) : null}
      </div>
      {counter && (
        <span className="shrink-0 tabular-nums text-stone-500" aria-live="polite">
          {counter}
        </span>
      )}
    </div>
  );
}

function describedBy(id: string, helper?: string, error?: string): string | undefined {
  if (error) return `${id}-error`;
  if (helper) return `${id}-helper`;
  return undefined;
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    BaseFieldProps {
  showCount?: boolean;
  currentLength?: number;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, helper, error, id, className, showCount, currentLength, maxLength, ...props }, ref) => {
    const autoId = React.useId();
    const fieldId = id || autoId;
    const counter =
      showCount && maxLength ? `${currentLength ?? 0}/${maxLength}` : undefined;

    return (
      <div>
        {label && (
          <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-ink">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={fieldId}
          maxLength={maxLength}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, helper, error)}
          className={cn(
            inputBaseCls,
            "h-11",
            error ? "border-terracotta-500" : "border-linen hover:border-sand-300",
            className
          )}
          {...props}
        />
        <FieldMeta id={fieldId} helper={helper} error={error} counter={counter} />
      </div>
    );
  }
);
Input.displayName = "Input";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    BaseFieldProps {
  showCount?: boolean;
  currentLength?: number;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, helper, error, id, className, showCount, currentLength, maxLength, rows = 3, ...props }, ref) => {
    const autoId = React.useId();
    const fieldId = id || autoId;
    const counter =
      showCount && maxLength ? `${currentLength ?? 0}/${maxLength}` : undefined;

    return (
      <div>
        {label && (
          <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-ink">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={fieldId}
          rows={rows}
          maxLength={maxLength}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, helper, error)}
          className={cn(
            inputBaseCls,
            "py-2.5",
            error ? "border-terracotta-500" : "border-linen hover:border-sand-300",
            className
          )}
          {...props}
        />
        <FieldMeta id={fieldId} helper={helper} error={error} counter={counter} />
      </div>
    );
  }
);
Textarea.displayName = "Textarea";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    BaseFieldProps {}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, helper, error, id, className, children, ...props }, ref) => {
    const autoId = React.useId();
    const fieldId = id || autoId;

    return (
      <div>
        {label && (
          <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-ink">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, helper, error)}
          className={cn(
            inputBaseCls,
            "h-11 pr-8",
            error ? "border-terracotta-500" : "border-linen hover:border-sand-300",
            className
          )}
          {...props}
        >
          {children}
        </select>
        <FieldMeta id={fieldId} helper={helper} error={error} />
      </div>
    );
  }
);
Select.displayName = "Select";

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">,
    BaseFieldProps {}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, helper, error, id, className, ...props }, ref) => {
    const autoId = React.useId();
    const fieldId = id || autoId;

    return (
      <div>
        <label
          htmlFor={fieldId}
          className={cn("inline-flex min-h-[44px] cursor-pointer items-center gap-2.5", className)}
        >
          <input
            ref={ref}
            id={fieldId}
            type="checkbox"
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy(fieldId, helper, error)}
            className="h-4 w-4 rounded border-sand-300 text-forest accent-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            {...props}
          />
          {label && <span className="text-sm text-ink">{label}</span>}
        </label>
        <FieldMeta id={fieldId} helper={helper} error={error} />
      </div>
    );
  }
);
Checkbox.displayName = "Checkbox";

export interface SwitchProps extends BaseFieldProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({
  label,
  helper,
  error,
  id,
  checked,
  onCheckedChange,
  disabled,
  className,
}: SwitchProps) {
  const autoId = React.useId();
  const fieldId = id || autoId;

  return (
    <div className={className}>
      <div className="flex min-h-[44px] items-center justify-between gap-3">
        {label && (
          <label htmlFor={fieldId} className="cursor-pointer text-sm font-medium text-ink">
            {label}
          </label>
        )}
        <button
          id={fieldId}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, helper, error)}
          disabled={disabled}
          onClick={() => onCheckedChange(!checked)}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-smooth focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:opacity-50",
            checked ? "border-forest bg-forest" : "border-linen bg-ivory"
          )}
        >
          <span
            className={cn(
              "inline-block h-4 w-4 rounded-full bg-white shadow-soft transition-smooth",
              checked ? "translate-x-6" : "translate-x-1"
            )}
          />
        </button>
      </div>
      <FieldMeta id={fieldId} helper={helper} error={error} />
    </div>
  );
}

export interface DateTimeFieldProps extends Omit<InputProps, "type"> {
  timeZone: string;
}

export const DateTimeField = React.forwardRef<HTMLInputElement, DateTimeFieldProps>(
  ({ timeZone, helper, ...props }, ref) => (
    <Input
      ref={ref}
      type="datetime-local"
      helper={helper ?? `Creator time zone: ${timeZone}`}
      {...props}
    />
  )
);
DateTimeField.displayName = "DateTimeField";

export interface PriceFieldProps extends Omit<BaseFieldProps, "id"> {
  id?: string;
  name?: string;
  valuePaise: number;
  onPaiseChange: (paise: number) => void;
  onBlur?: () => void;
  disabled?: boolean;
  placeholder?: string;
}

/** Displays and accepts rupees (e.g. 499 or 499.50), emits integer paise (49900 / 49950). */
export function PriceField({
  label,
  helper = "Enter amount in rupees (0 for Free)",
  error,
  id,
  name,
  valuePaise,
  onPaiseChange,
  onBlur,
  disabled,
  placeholder = "0",
  className,
}: PriceFieldProps) {
  const autoId = React.useId();
  const fieldId = id || autoId;
  const [text, setText] = React.useState(() =>
    valuePaise > 0 ? String(valuePaise / 100) : "0"
  );

  React.useEffect(() => {
    const parsed = Math.round((Number(text) || 0) * 100);
    if (parsed !== valuePaise) {
      setText(valuePaise > 0 ? String(valuePaise / 100) : "0");
    }
  }, [valuePaise]);

  return (
    <div className={className}>
      {label && (
        <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-stone-500"
        >
          ₹
        </span>
        <input
          id={fieldId}
          name={name}
          type="number"
          min={0}
          step="1"
          inputMode="numeric"
          disabled={disabled}
          placeholder={placeholder}
          value={text}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(fieldId, helper, error)}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            const rupees = Number(raw);
            onPaiseChange(Number.isFinite(rupees) && rupees >= 0 ? Math.round(rupees * 100) : 0);
          }}
          onBlur={onBlur}
          className={cn(
            inputBaseCls,
            "h-11 pl-8 tabular-nums",
            error ? "border-terracotta-500" : "border-linen hover:border-sand-300"
          )}
        />
      </div>
      <FieldMeta id={fieldId} helper={helper} error={error} />
    </div>
  );
}
