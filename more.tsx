import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, ExternalLink, ShieldCheck, ArchiveRestore, LogIn, LogOut, UserRound, CloudUpload, RefreshCw, CloudCheck, CloudOff, TriangleAlert } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { TaskSheet } from "@/components/task-sheet";
import { CompletedHistory } from "@/components/completed-history";
import { SplashScreen } from "@/components/splash-screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApp } from "@/lib/app-context";
import { useAuth } from "@/lib/auth-context";
import { migrateLocalDataToCloud, type MigrationResult } from "@/lib/sync-migrate";
import { getLastSyncState, type SyncState } from "@/lib/sync-engine";
import { exportAllData } from "@/lib/db";
import type { Task } from "@/lib/types";

export const Route = createFileRoute("/more")({
  component: MoreRoute,
});

function formatSyncTime(at: number | null): string {
  if (at === null) return "لم تتم بعد";
  try {
    return new Date(at).toLocaleString("ar", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return new Date(at).toISOString();
  }
}

function MoreRoute() {
  const app = useApp();
  const { user, signOut } = useAuth();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrationResult, setMigrationResult] = useState<MigrationResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [syncState, setSyncState] = useState<SyncState>(() => getLastSyncState());
  const [syncing, setSyncing] = useState(false);

  if (!app.ready) return <SplashScreen />;

  const downloadBackup = async () => {
    const json = await exportAllData();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    link.download = `السندس-نسخة-احتياطية-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setMessage("تم تنزيل النسخة الاحتياطية.");
  };

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)} title="المزيد">
      <div className="space-y-4 pb-4 pt-4" dir="rtl">
        {message && <p className="rounded-2xl bg-primary/10 px-4 py-3 text-center text-sm text-primary" role="status">{message}</p>}
        <Card className="rounded-3xl">
          <CardHeader><CardTitle>الحساب</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {user ? (
              <>
                <div className="rounded-2xl bg-muted/60 p-3">
                  <div className="flex items-center gap-2">
                    <UserRound className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold" dir="ltr">{user.email}</p>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">مسجّل الدخول. المزامنة التلقائية بين هذا الجهاز وحسابك مفعّلة: أي إضافة أو تعديل أو حذف أو إكمال يُرفع إلى حسابك، وما يُضاف من جهاز آخر ينزل هنا تلقائيًا.</p>
                  <div className="mt-3 rounded-2xl border border-border/70 bg-background p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        {syncState.lastError ? (
                          <><TriangleAlert className="h-4 w-4 text-destructive" />حدثت مشكلة في المزامنة</>
                        ) : syncState.lastSyncedAt !== null ? (
                          <><CloudCheck className="h-4 w-4 text-primary" />تتم المزامنة تلقائيًا</>
                        ) : (
                          <><CloudOff className="h-4 w-4 text-muted-foreground" />لم تتم المزامنة بعد</>
                        )}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={syncing}
                        onClick={() => {
                          setSyncing(true);
                          void app.sync().then(() => {
                            setSyncState(getLastSyncState());
                            setSyncing(false);
                          });
                        }}
                      >
                        <RefreshCw className={`ml-1 h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                        مزامنة الآن
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">آخر مزامنة ناجحة: {formatSyncTime(syncState.lastSyncedAt)}</p>
                    {syncState.pendingCount > 0 && (
                      <p className="text-xs text-warning">تغييرات بانتظار الرفع: {syncState.pendingCount}</p>
                    )}
                    {syncState.lastError && (
                      <p className="text-xs text-destructive" dir="ltr">{syncState.lastError}</p>
                    )}
                  </div>
                </div>
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold"><CloudUpload className="h-4 w-4 text-primary" />نقل بيانات هذا الجهاز إلى حسابك</p>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">يرفع جميع بياناتك المحلية (المهام والمساحات والمشاريع والمسارات والإعدادات) إلى حسابك بنفس المعرفات والعلاقات، دون أي حذف أو استبدال محلي. لا يبدأ أي مزامنة تلقائية.</p>
                  <Button
                    className="mt-2 w-full"
                    disabled={migrating}
                    onClick={() => {
                      if (!user) return;
                      if (!window.confirm("سيتم رفع جميع بيانات هذا الجهاز إلى حسابك. لا يتم حذف أو تغيير أي شيء محليًا. هل تريد المتابعة؟")) return;
                      setMigrating(true);
                      setMigrationResult(null);
                      void migrateLocalDataToCloud(user).then((result) => {
                        setMigrationResult(result);
                        setMigrating(false);
                      });
                    }}
                  >
                    {migrating ? "جارٍ النقل والتحقق…" : "بدء النقل الآمن"}
                  </Button>
                  {migrationResult && (
                    migrationResult.ok ? (
                      migrationResult.countsMatch ? (
                        <p className="mt-2 rounded-2xl bg-primary/10 px-3 py-2 text-xs text-primary" role="status">تم النقل بنجاح، وتحقق الأعداد: جميع الجداول مطابقة بين جهازك والحساب.</p>
                      ) : (
                        <div className="mt-2 rounded-2xl bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">
                          <p>اكتمل الرفع لكن التحقق وجد فروقات — راجعها قبل المتابعة:</p>
                          <ul className="mt-1 list-disc space-y-1 pe-4">
                            {migrationResult.mismatches?.map((m) => <li key={m} dir="ltr">{m}</li>)}
                          </ul>
                        </div>
                      )
                    ) : (
                      <p className="mt-2 rounded-2xl bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">فشل النقل: {migrationResult.error} — بياناتك المحلية لم تُمسّ.</p>
                    )
                  )}
                </div>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => void signOut()}
                >
                  <LogOut className="ml-1 h-4 w-4" />
                  تسجيل الخروج
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">لم تسجّل الدخول بعد. أنشئ حسابًا لتمهيد المزامنة بين اللابتوب والآيفون.</p>
                <Link to="/auth" className="block">
                  <Button className="w-full">
                    <LogIn className="ml-1 h-4 w-4" />
                    تسجيل الدخول / إنشاء حساب
                  </Button>
                </Link>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>عن السندس</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm leading-7">
            <p>السندس مساحة شخصية لترتيب يومك وحياتك في مكان واحد.</p>
            <div className="flex items-center justify-between rounded-2xl bg-muted/60 px-3 py-2"><span>الإصدار</span><span className="font-semibold">1.0.0</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-muted/60 px-3 py-2"><span>عدد المساحات</span><span className="font-semibold">{app.spaces.length}</span></div>
            <div className="flex items-center justify-between rounded-2xl bg-muted/60 px-3 py-2"><span>عدد المهام</span><span className="font-semibold">{app.tasks.length}</span></div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>ملفك الشخصي</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-2xl bg-muted/60 p-3">
              <p className="font-semibold">{app.profile?.displayName || "لم تُضف اسمك بعد"}</p>
              {app.profile?.jobTitle && <p className="mt-1 text-xs text-muted-foreground">{app.profile.jobTitle}</p>}
            </div>
            <Link to="/settings" className="block"><Button variant="outline" className="w-full">تعديل الملف والإعدادات</Button></Link>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary" />بياناتك وخصوصيتك</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm leading-7">
            <p>بيانات المهام والمساحات والإعدادات تُحفظ محلياً على جهازك. لا يحتاج التطبيق إلى حساب أو خدمة سحابية.</p>
            <p className="text-xs text-muted-foreground">يمكنك تصدير نسخة JSON من إعداداتك ومهامك والاحتفاظ بها، ثم استيرادها لاحقاً دون حذف بياناتك الموجودة.</p>
            <Button variant="secondary" className="w-full" onClick={downloadBackup}><Download className="ml-1 h-4 w-4" />تنزيل نسخة احتياطية</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader className="flex flex-row items-center gap-2">
            <ArchiveRestore className="h-5 w-5 text-primary" />
            <CardTitle>سجل المهام المكتملة ({app.tasks.filter((t) => t.status === "completed").length})</CardTitle>
          </CardHeader>
          <CardContent>
            <CompletedHistory
              tasks={app.tasks}
              tracks={app.workTracks}
              projects={app.workProjects}
              spaces={app.spaces}
              today={app.today}
              onRestore={(task) => void app.toggleComplete(task)}
              onOpenTask={(task) => {
                setEditingTask(task);
                setTaskSheetOpen(true);
              }}
            />
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>روابط سريعة</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            <Link to="/today"><Button variant="outline" className="w-full">يومي</Button></Link>
            <Link to="/spaces"><Button variant="outline" className="w-full">المساحات</Button></Link>
          </CardContent>
        </Card>
      </div>
      <QuickCaptureSheet open={captureOpen} onOpenChange={setCaptureOpen} spaces={app.spaces} subLists={app.subLists} workProjects={app.workProjects} workTracks={app.workTracks} onSaveTask={app.createTask} onSaved={() => app.refresh()} />
      <TaskSheet
        open={taskSheetOpen}
        onOpenChange={setTaskSheetOpen}
        task={editingTask}
        spaces={app.spaces}
        subLists={app.subLists}
        workProjects={app.workProjects}
        workTracks={app.workTracks}
        onSave={async (task) => {
          await app.saveTask(task);
          setEditingTask(null);
        }}
        onDelete={async (id) => {
          await app.removeTask(id);
          setEditingTask(null);
        }}
      />
    </AppShell>
  );
}
