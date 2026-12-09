import { Link, useLocation } from "@tanstack/react-router";
import { Calendar, CalendarDays, LayoutGrid, MoreHorizontal, Plus, Settings } from "lucide-react";

const ITEMS = [
  { to: "/today", label: "يومي", icon: CalendarDays },
  { to: "/calendar", label: "التقويم", icon: Calendar },
  { to: "/spaces", label: "المساحات", icon: LayoutGrid },
  { to: "/more", label: "المزيد", icon: MoreHorizontal },
] as const;

interface BottomNavProps {
  onQuickCapture: () => void;
}

export function BottomNav({ onQuickCapture }: BottomNavProps) {
  const location = useLocation();
  const pathname = location.pathname;

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-6 items-center px-2">
        {ITEMS.slice(0, 2).map((item) => (
          <NavItem key={item.to} {...item} active={pathname.startsWith(item.to)} />
        ))}

        <div className="flex justify-center">
          <button
            type="button"
            onClick={onQuickCapture}
            aria-label="إضافة سريعة"
            className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95"
          >
            <Plus className="h-7 w-7" strokeWidth={2.2} />
          </button>
        </div>

        <NavItem
          to="/settings"
          label="الإعدادات"
          icon={Settings}
          active={pathname.startsWith("/settings")}
        />
        {ITEMS.slice(2).map((item) => (
          <NavItem key={item.to} {...item} active={pathname.startsWith(item.to)} />
        ))}
      </div>
    </nav>
  );
}

function NavItem({
  to,
  label,
  icon: Icon,
  active,
}: {
  to: string;
  label: string;
  icon: typeof CalendarDays;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] transition-colors ${
        active ? "text-primary font-semibold" : "text-muted-foreground"
      }`}
    >
      <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.8} />
      <span>{label}</span>
    </Link>
  );
}
