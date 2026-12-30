import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "group relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-smooth focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:pointer-events-none disabled:border-linen disabled:bg-linen disabled:text-stone-500 disabled:shadow-none active:scale-[0.98]",
  {
    variants: {
      variant: {
        primary: "bg-forest text-cream shadow-soft hover:bg-sage-700",
        secondary: "border border-linen bg-ivory text-ink hover:bg-linen",
        outline: "border border-stone-300 bg-white text-ink hover:border-olive hover:bg-ivory",
        ghost: "text-stone-600 hover:bg-ivory hover:text-ink disabled:bg-transparent",
        danger: "border border-status-danger/30 bg-terracotta-50 text-status-danger hover:bg-status-danger/10",
        link: "rounded-none bg-transparent px-0 text-forest underline-offset-4 hover:underline active:scale-100 disabled:bg-transparent",
      },
      size: {
        sm: "h-9 px-4 text-xs",
        md: "h-11 px-5 text-sm",
        lg: "h-[52px] px-7 text-sm",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      onClick,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        onClick={(e) => {
          if (loading) {
            e.preventDefault();
            return;
          }
          onClick?.(e);
        }}
        className={cn(
          buttonVariants({ variant, size }),
          variant === "link" && "h-auto min-h-[44px] px-0",
          className
        )}
        {...props}
      >
        {loading && (
          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
        )}
        <span
          className={cn(
            "inline-flex items-center justify-center gap-2",
            loading && "invisible"
          )}
        >
          {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
          {children}
          {rightIcon && (
            <span className="inline-flex shrink-0 transition-smooth group-hover:translate-x-[3px]">
              {rightIcon}
            </span>
          )}
        </span>
      </button>
    );
  }
);
Button.displayName = "Button";
