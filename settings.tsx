import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, FileSpreadsheet, FileText, GripVertical, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { SplashScreen } from "@/components/splash-screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth-context";
import { backgroundPushConfigured, disableDevicePush, enableDevicePush } from "@/lib/push-registration";
import { useApp } from "@/lib/app-context";
import { ensureNotificationPermission, sendTestNotification } from "@/lib/notifications";
import { exportAllData, getSetting, importAllData, setSetting } from "@/lib/db";
import {
  commitExcelImport,
  exportExcel,
  exportPdf,
  parseExcelImport,
  type ExcelImportRow,
} from "@/lib/reports";
import {
  CUSTOM_COLOR_OPTIONS,
  DEFAULT_PREFERENCES,
  type AppPreferences,
  type Profile,
  type SpaceKey,
  type SpaceMeta,
  type SubList,
  type Task,
  type WeekdaySetting,
  type WorkProject,
  type WorkTrack,
  DEFAULT_WORK_SCHEDULE,
  WEEKDAY_NAMES,
} from "@/lib/types";

export const Route = createFileRoute("/settings")({
  component: SettingsRoute,
});

function SettingsRoute() {
  return <SettingsScreen />;
}

function SettingsScreen() {
  const app = useApp();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [reportStatus, setReportStatus] = useState<Task["status"] | "all">("all");
  const [reportProject, setReportProject] = useState<string>("all");
  const [reportTrack, setReportTrack] = useState<string>("all");
  const [importPreview, setImportPreview] = useState<ExcelImportRow[] | null>(null);
  const [geminiKeyDraft, setGeminiKeyDraft] = useState<string>("");
  const [geminiSaved, setGeminiSaved] = useState(false);
  const [profileDraft, setProfileDraft] = useState<Profile | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState<WeekdaySetting[]>(() => DEFAULT_WORK_SCHEDULE.map((day) => ({ ...day })));
  const [preferencesDraft, setPreferencesDraft] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [spaceNames, setSpaceNames] = useState<Record<SpaceKey, string>>({});
  const [listNames, setListNames] = useState<Record<string, string>>({});
  const [newSpaceName, setNewSpaceName] = useState("");
  const [newSpaceColor, setNewSpaceColor] = useState("space-mind");
  const [newListNames, setNewListNames] = useState<Record<SpaceKey, string>>({});
  const [newProjectName, setNewProjectName] = useState("");
  const [newTrackNames, setNewTrackNames] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [deleteRequest, setDeleteRequest] = useState<
    | { type: "space"; key: SpaceKey; label: string }
    | { type: "list"; id: string; label: string }
    | { type: "project"; id: string; label: string }
    | { type: "track"; id: string; label: string }
    | null
  >(null);

  useEffect(() => {
    if (app.profile) setProfileDraft(app.profile);
    if (app.schedule) setScheduleDraft(app.schedule);
    setPreferencesDraft(app.preferences);
    setSpaceNames(Object.fromEntries(app.spaces.map((space) => [space.key, space.name])));
    setListNames(Object.fromEntries(app.subLists.map((list) => [list.id, list.name])));
  }, [app.profile, app.schedule, app.preferences, app.spaces, app.subLists]);

  useEffect(() => {
    getSetting<string>("gemini_api_key").then((value) => {
      if (value) {
        setGeminiKeyDraft(value);
        setGeminiSaved(true);
      }
    });
  }, []);

  if (!app.ready || !profileDraft) return <SplashScreen />;

  const saveProfile = async () => {
    await app.saveProfile(profileDraft);
    setMessage("تم حفظ بيانات الملف الشخصي.");
  };

  const saveSchedule = async () => {
    await app.saveSchedule(scheduleDraft);
    setMessage("تم حفظ جدول العمل.");
  };

  const savePreferences = async () => {
    await app.savePreferences(preferencesDraft);
    setMessage("تم حفظ التفضيلات.");
  };

  const handleNotificationToggle = async (checked: boolean) => {
    setNotificationBusy(true);
    try {
      if (!checked) {
        await disableDevicePush(user?.id);
        await app.savePreferences({ ...preferencesDraft, notificationsEnabled: false });
        setMessage("أُوقفت التنبيهات.");
        return;
      }
      if (!await ensureNotificationPermission()) {
        setMessage("لم يُمنح إذن الإشعارات. تحقّقي من إعدادات المتصفح. على الآيفون افتحي التطبيق المثبت على الشاشة الرئيسية.");
        return;
      }
      await app.savePreferences({ ...preferencesDraft, notificationsEnabled: true });
      if (backgroundPushConfigured() && user) {
        await enableDevicePush(user.id);
        setMessage("سُجّل هذا الجهاز لدى خادم التنبيهات. اختبري مهمة على النسخة المنشورة.");
      } else {
        setMessage("الإذن ممنوح. تنبيه الخلفية يحتاج تسجيل الدخول وتهيئة الخادم؛ حاليًا التنبيه أثناء فتح التطبيق فقط.");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "تعذّر ضبط التنبيهات.");
    } finally {
      setNotificationBusy(false);
    }
  };

  const handleTestNotification = async () => {
    setNotificationBusy(true);
    try {
      const result = await sendTestNotification();
      setMessage(result.detail);
    } finally {
      setNotificationBusy(false);
    }
  };

  const handleExport = async () => {
    const json = await exportAllData();
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `السندس-نسخة-احتياطية-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage("تم تنزيل النسخة الاحتياطية.");
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (!window.confirm("سيتم دمج النسخة الاحتياطية مع البيانات الموجودة، مع الحفاظ على المعرّفات. هل تريدين المتابعة؟")) return;
      await importAllData(await file.text());
      await app.refresh();
      setMessage("تم استيراد البيانات ودمجها مع بياناتك الحالية.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّر استيراد الملف.");
    }
  };

  const updateDay = (weekday: number, patch: Partial<WeekdaySetting>) => {
    setScheduleDraft((days) => days.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)));
  };

  const saveSpaceName = async (space: SpaceMeta) => {
    const name = spaceNames[space.key]?.trim();
    if (!name) return;
    await app.saveSpace({ ...space, name });
    setMessage("تم حفظ اسم المساحة.");
  };

  const addSpace = async () => {
    if (!newSpaceName.trim()) return;
    await app.addSpace(newSpaceName, newSpaceColor);
    setNewSpaceName("");
    setMessage("تمت إضافة المساحة الجديدة.");
  };

  const changeSpaceImage = async (space: SpaceMeta, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("اختاري ملف صورة صالحاً.");
      return;
    }
    const backgroundImage = await readImageAsDataUrl(file);
    await app.saveSpace({ ...space, backgroundImage });
    setMessage("تم حفظ صورة المساحة.");
  };

  const removeSpaceImage = async (space: SpaceMeta) => {
    await app.saveSpace({ ...space, backgroundImage: null });
    setMessage("تمت إزالة الصورة والعودة للخلفية الافتراضية.");
  };

  const addProject = async () => {
    if (!newProjectName.trim()) return;
    await app.addWorkProject(newProjectName, "");
    setNewProjectName("");
    setMessage("تمت إضافة المشروع إلى مساحة العمل.");
  };

  const addTrack = async (projectId: string) => {
    const name = newTrackNames[projectId]?.trim();
    if (!name) return;
    await app.addWorkTrack(projectId, name, "");
    setNewTrackNames((values) => ({ ...values, [projectId]: "" }));
    setMessage("تمت إضافة المسار.");
  };

  const changeProjectImage = async (project: WorkProject, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("اختاري ملف صورة صالحاً.");
      return;
    }
    const backgroundImage = await readImageAsDataUrl(file);
    await app.saveWorkProject({ ...project, backgroundImage });
    setMessage("تم حفظ صورة المشروع.");
  };

  const removeProjectImage = async (project: WorkProject) => {
    await app.saveWorkProject({ ...project, backgroundImage: null });
    setMessage("تمت إزالة صورة المشروع.");
  };

  const changeTrackImage = async (track: WorkTrack, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("اختاري ملف صورة صالحاً.");
      return;
    }
    const backgroundImage = await readImageAsDataUrl(file);
    await app.saveWorkTrack({ ...track, backgroundImage });
    setMessage("تم حفظ صورة المسار.");
  };

  const removeTrackImage = async (track: WorkTrack) => {
    await app.saveWorkTrack({ ...track, backgroundImage: null });
    setMessage("تمت إزالة صورة المسار.");
  };

  const addSubList = async (spaceKey: SpaceKey) => {
    const name = newListNames[spaceKey]?.trim();
    if (!name) return;
    await app.addSubList(spaceKey, name);
    setNewListNames((values) => ({ ...values, [spaceKey]: "" }));
    setMessage("تمت إضافة القائمة.");
  };

  const saveListName = async (list: SubList) => {
    const name = listNames[list.id]?.trim();
    if (!name) return;
    await app.saveSubList({ ...list, name });
    setMessage("تم حفظ اسم القائمة.");
  };

  const moveList = async (spaceKey: SpaceKey, id: string, direction: -1 | 1) => {
    const ids = app.subLists
      .filter((list) => list.spaceKey === spaceKey)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((list) => list.id);
    const index = ids.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= ids.length) return;
    const currentId = ids[index];
    const nextId = ids[next];
    if (!currentId || !nextId) return;
    [ids[index], ids[next]] = [nextId, currentId];
    await app.reorderSubLists(spaceKey, ids);
  };

  const reportFilter = () => ({
    status: reportStatus === "all" ? null : reportStatus,
    projectId: reportProject === "all" ? null : reportProject,
    trackId: reportTrack === "all" ? null : reportTrack,
  });

  const handleExcelImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const rows = await parseExcelImport(file, {
        tasks: app.tasks,
        projects: app.workProjects,
        tracks: app.workTracks,
        spaces: app.spaces,
        subLists: app.subLists,
      });
      setImportPreview(rows);
      setMessage("تم قراءة الملف — راجعي المعاينة ثم أكدي الاستيراد.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّر قراءة ملف Excel.");
    }
  };

  const confirmExcelImport = async () => {
    if (!importPreview) return;
    const added = await commitExcelImport(importPreview, {
      tasks: app.tasks,
      projects: app.workProjects,
      tracks: app.workTracks,
      spaces: app.spaces,
      subLists: app.subLists,
    }, app.saveTask, app.refresh);
    setImportPreview(null);
    setMessage(`تم استيراد ${added} مهمة جديدة. لم يتم تعديل أو حذف أي بيانات موجودة.`);
  };

  const saveGeminiKey = async () => {
    const trimmed = geminiKeyDraft.trim();
    await setSetting("gemini_api_key", trimmed);
    setGeminiSaved(Boolean(trimmed));
    setMessage(
      trimmed
        ? "تم حفظ المفتاح على جهازك فقط — يمكنك الآن تجربة المساعد الذكي."
        : "تم مسح المفتاح — المساعد يعمل بالتحليل المحلي.",
    );
  };

  const confirmDelete = async () => {
    if (!deleteRequest) return;
    if (deleteRequest.type === "space") {
      await app.removeSpace(deleteRequest.key);
    } else if (deleteRequest.type === "project") {
      await app.removeWorkProject(deleteRequest.id);
    } else if (deleteRequest.type === "track") {
      await app.removeWorkTrack(deleteRequest.id);
    } else {
      await app.removeSubList(deleteRequest.id);
    }
    setDeleteRequest(null);
    setMessage("تم حذف العنصر مع الحفاظ على المهام والبيانات.");
  };

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)} title="الإعدادات">
      <div className="space-y-4 pb-4 pt-4" dir="rtl">
        {message && (
          <p className="rounded-2xl bg-primary/10 px-4 py-3 text-center text-sm text-primary" role="status">
            {message}
          </p>
        )}

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>بياناتك</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="display-name">الاسم الظاهر</Label>
              <Input id="display-name" value={profileDraft.displayName} onChange={(event) => setProfileDraft({ ...profileDraft, displayName: event.target.value })} placeholder="اكتبي اسمك" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="job-title">المسمى أو الدور</Label>
              <Input id="job-title" value={profileDraft.jobTitle} onChange={(event) => setProfileDraft({ ...profileDraft, jobTitle: event.target.value })} placeholder="اختياري" />
            </div>
            <Button onClick={saveProfile} className="w-full">حفظ بياناتي</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>النوم والهدوء</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <TimeField label="وقت الاستيقاظ" value={profileDraft.wakeTime} onChange={(value) => setProfileDraft({ ...profileDraft, wakeTime: value })} />
              <TimeField label="وقت النوم" value={profileDraft.sleepTime} onChange={(value) => setProfileDraft({ ...profileDraft, sleepTime: value })} />
              <TimeField label="بداية الهدوء" value={profileDraft.quietStart ?? ""} onChange={(value) => setProfileDraft({ ...profileDraft, quietStart: value || null })} />
              <TimeField label="نهاية الهدوء" value={profileDraft.quietEnd ?? ""} onChange={(value) => setProfileDraft({ ...profileDraft, quietEnd: value || null })} />
            </div>
            <Button onClick={saveProfile} variant="secondary" className="w-full">حفظ أوقات النوم</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>جدول العمل</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {scheduleDraft.map((day) => (
              <div key={day.weekday} className="rounded-2xl border border-border/70 p-3">
                <div className="flex items-center justify-between gap-3">
                  <Label>{(WEEKDAY_NAMES[day.weekday] ?? "")}</Label>
                  <Switch checked={day.isWorkday} onCheckedChange={(checked) => updateDay(day.weekday, { isWorkday: checked, startTime: checked ? day.startTime ?? "09:00" : null, endTime: checked ? day.endTime ?? "17:00" : null })} aria-label={`يوم عمل: ${(WEEKDAY_NAMES[day.weekday] ?? "")}`} />
                </div>
                {day.isWorkday && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <TimeField label="من" value={day.startTime ?? "09:00"} onChange={(value) => updateDay(day.weekday, { startTime: value })} />
                    <TimeField label="إلى" value={day.endTime ?? "17:00"} onChange={(value) => updateDay(day.weekday, { endTime: value })} />
                  </div>
                )}
              </div>
            ))}
            <Button onClick={saveSchedule} className="w-full">حفظ جدول العمل</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>التنبيهات والمظهر</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div><p className="text-sm font-semibold">التنبيهات</p><p className="text-xs text-muted-foreground">اضبطي الإذن على كل جهاز. تنبيه الخلفية يحتاج الإنترنت.</p></div>
              <Switch checked={preferencesDraft.notificationsEnabled} onCheckedChange={handleNotificationToggle} disabled={notificationBusy} aria-label="تفعيل التنبيهات" />
            </div>
            {preferencesDraft.notificationsEnabled && (
              <Button type="button" size="sm" variant="outline" disabled={notificationBusy}
                onClick={() => void handleNotificationToggle(true)} className="w-full">
                تفعيل التنبيهات على هذا الجهاز
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={handleTestNotification} disabled={notificationBusy} className="w-full">
              {notificationBusy ? "جارٍ الإرسال..." : "إرسال إشعار تجريبي"}
            </Button>
            <div className="space-y-1.5">
              <Label>المظهر</Label>
              <Select value={preferencesDraft.theme} onValueChange={(theme: AppPreferences["theme"]) => setPreferencesDraft({ ...preferencesDraft, theme })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="light">فاتح</SelectItem><SelectItem value="dark">داكن</SelectItem></SelectContent>
              </Select>
            </div>
            <Button onClick={savePreferences} className="w-full">حفظ التفضيلات</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>المساحات والقوائم</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {app.spaces.map((space) => {
              const lists = app.subLists.filter((list) => list.spaceKey === space.key).sort((a, b) => a.sortOrder - b.sortOrder);
              return (
                <div key={space.key} className="rounded-2xl border border-border/70 p-3">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 shrink-0 rounded-xl" style={{ backgroundColor: `var(--color-${space.color})` }} aria-hidden />
                    {space.isDefault ? <p className="flex-1 text-sm font-semibold">{space.name}</p> : <Input value={spaceNames[space.key] ?? space.name} onChange={(event) => setSpaceNames({ ...spaceNames, [space.key]: event.target.value })} aria-label={`اسم ${space.name}`} />}
                    {!space.isDefault && <Button size="sm" variant="outline" onClick={() => saveSpaceName(space)}>حفظ</Button>}
                    {!space.isDefault && <Button size="icon" variant="ghost" onClick={() => setDeleteRequest({ type: "space", key: space.key, label: space.name })} aria-label={`حذف ${space.name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium transition-colors hover:bg-muted">
                      <Upload className="h-3.5 w-3.5" />
                      {space.backgroundImage ? "تغيير الصورة" : "إضافة صورة"}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          void changeSpaceImage(space, file);
                        }}
                      />
                    </label>
                    {space.backgroundImage && (
                      <Button variant="ghost" size="sm" onClick={() => void removeSpaceImage(space)}>
                        <Trash2 className="ml-1 h-3.5 w-3.5" />
                        إزالة الصورة
                      </Button>
                    )}
                  </div>
                  {space.backgroundImage && (
                    <img
                      src={space.backgroundImage}
                      alt={`صورة خلفية ${space.name}`}
                      className="mt-3 h-24 w-full rounded-2xl object-cover"
                    />
                  )}
                  <div className="mt-3 space-y-2">
                    {lists.map((list, index) => (
                      <div key={list.id} className="flex items-center gap-1">
                        <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <Input value={listNames[list.id] ?? list.name} onChange={(event) => setListNames({ ...listNames, [list.id]: event.target.value })} aria-label={`اسم قائمة ${list.name}`} className="h-9" />
                        <Button size="sm" variant="ghost" onClick={() => saveListName(list)}>حفظ</Button>
                        <Button size="icon" variant="ghost" disabled={index === 0} onClick={() => moveList(space.key, list.id, -1)} aria-label="تحريك القائمة للأعلى">↑</Button>
                        <Button size="icon" variant="ghost" disabled={index === lists.length - 1} onClick={() => moveList(space.key, list.id, 1)} aria-label="تحريك القائمة للأسفل">↓</Button>
                        <Button size="icon" variant="ghost" onClick={() => setDeleteRequest({ type: "list", id: list.id, label: list.name })} aria-label={`حذف ${list.name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      <Input value={newListNames[space.key] ?? ""} onChange={(event) => setNewListNames({ ...newListNames, [space.key]: event.target.value })} placeholder="قائمة جديدة" aria-label={`إضافة قائمة إلى ${space.name}`} />
                      <Button variant="secondary" onClick={() => addSubList(space.key)} disabled={!newListNames[space.key]?.trim()}><Plus className="ml-1 h-4 w-4" />إضافة</Button>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="rounded-2xl border border-dashed border-primary/40 p-3">
              <p className="mb-3 text-sm font-semibold">إضافة مساحة جديدة</p>
              <div className="space-y-2">
                <Input value={newSpaceName} onChange={(event) => setNewSpaceName(event.target.value)} placeholder="اسم المساحة" aria-label="اسم المساحة الجديدة" />
                <Select value={newSpaceColor} onValueChange={setNewSpaceColor}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CUSTOM_COLOR_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select>
                <Button onClick={addSpace} disabled={!newSpaceName.trim()} className="w-full"><Plus className="ml-1 h-4 w-4" />إضافة مساحة</Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>مشاريع ومسارات العمل</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs leading-6 text-muted-foreground">
              أديري مشاريع مساحة العمل ومساراتها وصور خلفياتها من هنا دون تعديل الكود.
            </p>
            {app.workProjects.map((project) => {
              const projectTracks = app.workTracks
                .filter((track) => track.projectId === project.id)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              return (
                <div key={project.id} className="rounded-2xl border border-border/70 p-3">
                  <div className="flex items-center gap-2">
                    <p className="flex-1 text-sm font-semibold">{project.name}</p>
                    {!project.isDefault && (
                      <Button size="icon" variant="ghost" onClick={() => setDeleteRequest({ type: "project", id: project.id, label: project.name })} aria-label={`حذف ${project.name}`}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium transition-colors hover:bg-muted">
                      <Upload className="h-3.5 w-3.5" />
                      {project.backgroundImage ? "تغيير صورة المشروع" : "إضافة صورة للمشروع"}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          void changeProjectImage(project, file);
                        }}
                      />
                    </label>
                    {project.backgroundImage && (
                      <Button variant="ghost" size="sm" onClick={() => void removeProjectImage(project)}>
                        <Trash2 className="ml-1 h-3.5 w-3.5" />
                        إزالة الصورة
                      </Button>
                    )}
                  </div>
                  {project.backgroundImage && (
                    <img src={project.backgroundImage} alt={`صورة خلفية ${project.name}`} className="mt-3 h-24 w-full rounded-2xl object-cover" />
                  )}
                  <div className="mt-3 space-y-2">
                    {projectTracks.map((track) => (
                      <div key={track.id} className="flex items-center gap-2 rounded-2xl border border-border/60 p-2">
                        <p className="flex-1 truncate text-xs font-medium">{track.name}</p>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-border bg-card px-2 py-1.5 text-[11px] font-medium transition-colors hover:bg-muted">
                          <Upload className="h-3 w-3" />
                          {track.backgroundImage ? "تغيير" : "صورة"}
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              event.target.value = "";
                              void changeTrackImage(track, file);
                            }}
                          />
                        </label>
                        {track.backgroundImage && (
                          <Button size="sm" variant="ghost" onClick={() => void removeTrackImage(track)} aria-label={`إزالة صورة ${track.name}`}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {!track.isDefault && (
                          <Button size="icon" variant="ghost" onClick={() => setDeleteRequest({ type: "track", id: track.id, label: track.name })} aria-label={`حذف ${track.name}`}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      <Input
                        value={newTrackNames[project.id] ?? ""}
                        onChange={(event) => setNewTrackNames({ ...newTrackNames, [project.id]: event.target.value })}
                        placeholder="مسار جديد داخل المشروع"
                        aria-label={`إضافة مسار إلى ${project.name}`}
                      />
                      <Button variant="secondary" onClick={() => addTrack(project.id)} disabled={!newTrackNames[project.id]?.trim()}>
                        <Plus className="ml-1 h-4 w-4" />إضافة
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="rounded-2xl border border-dashed border-primary/40 p-3">
              <p className="mb-2 text-sm font-semibold">إضافة مشروع جديد</p>
              <div className="space-y-2">
                <Input value={newProjectName} onChange={(event) => setNewProjectName(event.target.value)} placeholder="اسم المشروع" aria-label="اسم المشروع الجديد" />
                <Button onClick={addProject} disabled={!newProjectName.trim()} className="w-full"><Plus className="ml-1 h-4 w-4" />إضافة مشروع</Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle>إدارة البيانات والتقارير</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Select value={reportProject} onValueChange={setReportProject} dir="rtl">
                <SelectTrigger dir="rtl"><SelectValue placeholder="كل المشاريع" /></SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="all">كل المشاريع</SelectItem>
                  {app.workProjects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={reportTrack} onValueChange={setReportTrack} dir="rtl">
                <SelectTrigger dir="rtl"><SelectValue placeholder="كل المسارات" /></SelectTrigger>
                <SelectContent dir="rtl">
                  <SelectItem value="all">كل المسارات</SelectItem>
                  {app.workTracks
                    .filter((track) => reportProject === "all" || track.projectId === reportProject)
                    .map((track) => (
                      <SelectItem key={track.id} value={track.id}>{track.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <Select value={reportStatus} onValueChange={(value) => setReportStatus(value as Task["status"] | "all")} dir="rtl">
              <SelectTrigger dir="rtl"><SelectValue /></SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="all">كل المهام</SelectItem>
                <SelectItem value="current">المهام الحالية والمتأخرة</SelectItem>
                <SelectItem value="completed">المهام المكتملة</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => exportPdf(app.tasks, { tasks: app.tasks, projects: app.workProjects, tracks: app.workTracks, spaces: app.spaces, subLists: app.subLists }, reportFilter())}>
                <FileText className="ml-1 h-4 w-4" />تصدير PDF
              </Button>
              <Button variant="secondary" onClick={() => exportExcel(app.tasks, { tasks: app.tasks, projects: app.workProjects, tracks: app.workTracks, spaces: app.spaces, subLists: app.subLists }, reportFilter())}>
                <FileSpreadsheet className="ml-1 h-4 w-4" />تصدير Excel
              </Button>
            </div>
            <Button variant="outline" className="w-full" onClick={() => excelInputRef.current?.click()}>
              <Upload className="ml-1 h-4 w-4" />استيراد Excel
            </Button>
            <input ref={excelInputRef} type="file" accept=".xlsx,.xls" onChange={handleExcelImport} className="hidden" />
            {importPreview && (
              <div className="space-y-2 rounded-2xl border border-border/70 p-3">
                <p className="text-sm font-semibold">معاينة الاستيراد ({importPreview.length} صف)</p>
                {importPreview.filter((row) => !row.valid).length > 0 && (
                  <p className="text-xs text-destructive">
                    {importPreview.filter((row) => !row.valid).length} صف غير صالح أو مكرر — لن يتم استيراده.
                  </p>
                )}
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {importPreview.slice(0, 20).map((row, index) => (
                    <p key={index} className={`text-[11px] leading-5 ${row.valid ? "text-muted-foreground" : "text-destructive"}`}>
                      {index + 1}. {row.title || "(بلا عنوان)"}
                      {row.duplicate ? " — مكررة" : ""}
                      {row.problem ? ` — ${row.problem}` : ""}
                    </p>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" onClick={confirmExcelImport}>تأكيد الاستيراد</Button>
                  <Button size="sm" variant="outline" onClick={() => setImportPreview(null)}>إلغاء</Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              مساعد السُندس و Gemini
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs leading-6 text-muted-foreground">
              المساعد يعمل تلقائياً بالتحليل المحلي دون أي خدمة خارجية. لتفعيل إجابات Gemini ألصقي مفتاح API هنا — يُحفَظ على جهازك فقط ولا يُرسَل إلى أي مكان آخر.
            </p>
            <Input
              type="password"
              value={geminiKeyDraft}
              onChange={(event) => setGeminiKeyDraft(event.target.value)}
              placeholder="مفتاح Gemini API (اختياري)"
              aria-label="مفتاح Gemini API"
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={saveGeminiKey}>حفظ المفتاح</Button>
              {geminiSaved && (
                <span className="rounded-full bg-success/15 px-3 py-1 text-[11px] font-semibold text-success">
                  Gemini مُهيّأ
                </span>
              )}
              <Link to="/assistant" className="mr-auto">
                <Button size="sm" variant="ghost">فتح المساعد</Button>
              </Link>
            </div>
            <p className="text-[11px] leading-5 text-muted-foreground">
              ملاحظة: استخدام Gemini قد يخضع لشروط وأسعار Google — لا يتم أي اشتراك أو دفع من داخل التطبيق. المساعد لا يعدّل أو يحذف مهامك تلقائياً.
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader><CardTitle>النسخ الاحتياطي</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs leading-6 text-muted-foreground">تُحفظ بياناتك على هذا الجهاز. صدّري نسخة للاحتفاظ بها أو استوردي نسخة سابقة دون حذف بياناتك الحالية.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={handleExport}><Download className="ml-1 h-4 w-4" />تصدير JSON</Button>
              <Button variant="outline" onClick={() => fileInputRef.current?.click()}><Upload className="ml-1 h-4 w-4" />استيراد JSON</Button>
            </div>
            <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={handleImport} className="hidden" />
            {(() => {
              const subListIds = new Set(app.subLists.map((s) => s.id));
              const trackIds = new Set(app.workTracks.map((t) => t.id));
              const projectIds = new Set(app.workProjects.map((p) => p.id));
              const orphaned = app.tasks.filter(
                (t) =>
                  (t.trackId && !trackIds.has(t.trackId)) ||
                  (t.projectId && !projectIds.has(t.projectId)) ||
                  (t.subListId && !subListIds.has(t.subListId)),
              );
              if (orphaned.length === 0) return null;
              return (
                <p className="rounded-2xl bg-warning/10 px-3 py-2 text-xs text-foreground">
                  {orphaned.length} مهمة لها مراجع ناقصة (قائمة أو مشروع أو مسار محذوف). البيانات محفوظة — يمكنك تصدير نسخة احتياطية أولاً ثم مراجعتها يدوياً.
                </p>
              );
            })()}
          </CardContent>
        </Card>
      </div>

      <QuickCaptureSheet open={captureOpen} onOpenChange={setCaptureOpen} spaces={app.spaces} subLists={app.subLists} workProjects={app.workProjects} workTracks={app.workTracks} onSaveTask={app.createTask} onSaved={() => app.refresh()} />
      <ConfirmDeleteDialog open={deleteRequest !== null} onOpenChange={(open) => !open && setDeleteRequest(null)} title="تأكيد الحذف" description={deleteRequest ? `هل تريدين حذف «${deleteRequest.label}»؟ ستبقى المهام والبيانات محفوظة.` : ""} onConfirm={confirmDelete} />
    </AppShell>
  );
}

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("تعذّر قراءة الصورة."));
    reader.readAsDataURL(file);
  });
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input type="time" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
