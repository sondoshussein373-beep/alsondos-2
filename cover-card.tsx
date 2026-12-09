import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

interface CoverCardProps {
  title: string;
  subtitle?: string;
  current: number;
  completed: number;
  backgroundImage?: string | null | undefined;
  fallbackGradient?: string;
  badge?: string;
  footer?: string;
  children?: ReactNode;
}

export function CoverCard({
  title,
  subtitle,
  current,
  completed,
  backgroundImage,
  fallbackGradient,
  badge,
  footer,
  children,
}: CoverCardProps) {
  const total = current + completed;
  const progress = total === 0 ? 0 : Math.round((completed / total) * 100);

  return (
    <Card className="relative min-h-[188px] overflow-hidden rounded-3xl border-0 shadow-sm transition-transform hover:-translate-y-0.5 active:scale-[0.98]">
      {backgroundImage ? (
        <img
          src={backgroundImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              fallbackGradient ??
              "linear-gradient(135deg, var(--color-space-work), var(--primary))",
          }}
          aria-hidden
        />
      )}
      <div className="absolute inset-0 bg-primary/75" aria-hidden />
      <div className="relative flex min-h-[188px] flex-col justify-between gap-3 p-5 text-primary-foreground">
        <div>
          {badge && (
            <span className="mb-2 inline-block rounded-full bg-primary-foreground/20 px-3 py-1 text-[11px] font-semibold text-primary-foreground">
              {badge}
            </span>
          )}
          <p className="text-lg font-bold leading-tight">{title}</p>
          {subtitle && (
            <p className="mt-1 line-clamp-2 text-xs text-primary-foreground/80">{subtitle}</p>
          )}
          <p className="mt-2 text-xs text-primary-foreground/85">
            {current} حالية · {completed} مكتملة
          </p>
        </div>
        <div>
          {footer && (
            <div className="mb-2 text-xs text-primary-foreground/90">{footer}</div>
          )}
          <div
            className="h-1.5 overflow-hidden rounded-full bg-primary-foreground/25"
            role="progressbar"
            aria-label={`نسبة إنجاز ${title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className="h-full rounded-full bg-primary-foreground transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          {children && <div className="mt-2">{children}</div>}
        </div>
      </div>
    </Card>
  );
}
