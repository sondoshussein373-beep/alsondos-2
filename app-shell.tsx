import type { ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { BottomNav } from "./bottom-nav";
import { Logo } from "./logo";
import { useOnline } from "@/hooks/use-online";

interface AppShellProps {
  children: ReactNode;
  onQuickCapture: () => void;
  title?: string;
}

export function AppShell({ children, onQuickCapture, title }: AppShellProps) {
  const online = useOnline();

  return (
    <div className="min-h-screen bg-background pb-24">
      {!online && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-warning/15 px-4 py-1.5 text-xs font-medium text-foreground"
        >
          <WifiOff className="h-3.5 w-3.5" />
          <span>لا يوجد اتصال — تعديلات المهام تُحفظ على هذا الجهاز وتُزامَن عند عودة الاتصال</span>
        </div>
      )}
      <header className="flex items-center justify-between gap-4 bg-background/80 px-4 pb-2 pt-4 backdrop-blur" dir="rtl">
        <Logo size="sm" showWordmark={false} />
        {title && <h1 className="text-2xl font-bold">{title}</h1>}
      </header>
      <main className="mx-auto w-full max-w-lg px-4">{children}</main>
      <BottomNav onQuickCapture={onQuickCapture} />
    </div>
  );
}
