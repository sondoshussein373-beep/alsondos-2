import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AppPreferences,
  DayKind,
  Profile,
  SpaceKey,
  SpaceMeta,
  SubList,
  Task,
  WeekdaySetting,
  WorkMetric,
  WorkProject,
  WorkTrack,
} from "./types";
import {
  archiveSpace,
  deleteSubList,
  detachSubListFromTasks,
  getAllSpaces,
  getAllSubLists,
  getAllTasks,
  getAllWorkMetrics,
  getAllWorkProjects,
  getAllWorkTracks,
  getDayStatus,
  getSetting,
  putSpace,
  putSubList,
  putWorkMetric,
  putWorkProject,
  putWorkTrack,
  archiveWorkProject,
  archiveWorkTrack,
  seedIfNeeded,
  setDayStatus,
  setSetting,
  todayStr,
  uuid,
} from "./db";
import { DEFAULT_PREFERENCES } from "./types";
import { dueTaskIds, dueTimeNow, filterUnnotified, notificationPermissionGranted, showNotification } from "./notifications";
import { backgroundPushEnabled } from "./push-registration";
import { useTaskActions } from "./use-app-data";
import { DIRTY_EVENT, getPendingCount, markTableDirty, recordDeletion, runSyncCycle } from "./sync-engine";
import { useAuth } from "./auth-context";
import { useOnline } from "../hooks/use-online";

interface AppContextValue {
  ready: boolean;
  error: string | null;
  tasks: Task[];
  spaces: SpaceMeta[];
  subLists: SubList[];
  workProjects: WorkProject[];
  workTracks: WorkTrack[];
  workMetrics: WorkMetric[];
  profile: Profile | null;
  schedule: WeekdaySetting[] | null;
  preferences: AppPreferences;
  dayKind: DayKind;
  today: string;
  refresh: () => Promise<void>;
  setDayKind: (kind: DayKind) => void;
  saveTask: (task: Task) => Promise<void>;
  createTask: ReturnType<typeof useTaskActions>["createTask"];
  toggleComplete: (task: Task) => Promise<void>;
  removeTask: (id: string) => Promise<void>;
  saveProfile: (profile: Profile) => Promise<void>;
  sync: () => Promise<void>;
  pendingCount: number;
  saveSchedule: (schedule: WeekdaySetting[]) => Promise<void>;
  savePreferences: (preferences: AppPreferences) => Promise<void>;
  addSpace: (name: string, color: string) => Promise<void>;
  saveSpace: (space: SpaceMeta) => Promise<void>;
  removeSpace: (key: SpaceKey) => Promise<void>;
  addSubList: (spaceKey: SpaceKey, name: string) => Promise<void>;
  saveSubList: (subList: SubList) => Promise<void>;
  removeSubList: (id: string) => Promise<void>;
  reorderSubLists: (spaceKey: SpaceKey, orderedIds: string[]) => Promise<void>;
  addWorkProject: (name: string, description: string) => Promise<void>;
  saveWorkProject: (project: WorkProject) => Promise<void>;
  removeWorkProject: (id: string) => Promise<void>;
  addWorkTrack: (projectId: string, name: string, description: string) => Promise<void>;
  saveWorkTrack: (track: WorkTrack) => Promise<void>;
  removeWorkTrack: (id: string) => Promise<void>;
  saveWorkMetric: (metric: WorkMetric) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const online = useOnline();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [spaces, setSpaces] = useState<SpaceMeta[]>([]);
  const [subLists, setSubLists] = useState<SubList[]>([]);
  const [workProjects, setWorkProjects] = useState<WorkProject[]>([]);
  const [workTracks, setWorkTracks] = useState<WorkTrack[]>([]);
  const [workMetrics, setWorkMetrics] = useState<WorkMetric[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [schedule, setSchedule] = useState<WeekdaySetting[] | null>(null);
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [dayKind, setDayKindState] = useState<DayKind>("work");
  const [today, setToday] = useState(() => todayStr());

  const refresh = useCallback(async () => {
    try {
      const [t, loadedSpaces, sl, loadedProjects, loadedTracks, loadedMetrics, p, sched, savedPreferences, ds] = await Promise.all([
        getAllTasks(),
        getAllSpaces(),
        getAllSubLists(),
        getAllWorkProjects(),
        getAllWorkTracks(),
        getAllWorkMetrics(),
        getSetting<Profile>("profile"),
        getSetting<WeekdaySetting[]>("work_schedule"),
        getSetting<AppPreferences>("preferences"),
        getDayStatus(todayStr()),
      ]);
      setTasks(t);
      setSpaces(loadedSpaces);
      setSubLists(sl);
      setWorkProjects(loadedProjects);
      setWorkTracks(loadedTracks);
      setWorkMetrics(loadedMetrics);
      setProfile(p);
      setSchedule(sched);
      setPreferences(savedPreferences ?? DEFAULT_PREFERENCES);
      if (ds) setDayKindState(ds.kind);
      setError(null);
    } catch (err) {
      console.error(err);
      setError("تعذّر تحميل البيانات من جهازك.");
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await seedIfNeeded();
      } catch (err) {
        console.error(err);
        setError("تعذّر تهيئة التطبيق لأول مرة.");
      }
      await refresh();
    })();
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = todayStr();
      setToday((previous) => (previous !== now ? now : previous));
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Automatic two-way sync: runs when signed in, on reconnect, on any local
  // change, and on a 60s interval. After each successful cycle the UI is
  // refreshed so pulled changes appear immediately.
  const [syncTick, setSyncTick] = useState(0);
  const [pendingCount, setPendingCount] = useState(() => getPendingCount());
  const syncingRef = useRef(false);
  const sync = useCallback(async () => {
    if (!user || !online || syncingRef.current) return;
    syncingRef.current = true;
    try {
      const report = await runSyncCycle(user);
      if (report.ok && report.pulled > 0) await refresh();
      setPendingCount(getPendingCount());
    } finally {
      syncingRef.current = false;
    }
  }, [user, online, refresh]);

  useEffect(() => {
    if (!user || !online) return;
    void sync();
  }, [user, online, sync, syncTick]);

  useEffect(() => {
    if (!user || !online) return;
    const onDirty = () => {
      setPendingCount(getPendingCount());
      setSyncTick((tick) => tick + 1);
    };
    window.addEventListener(DIRTY_EVENT, onDirty);
    const timer = setInterval(onDirty, 60000);
    return () => {
      window.removeEventListener(DIRTY_EVENT, onDirty);
      clearInterval(timer);
    };
  }, [user, online]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", preferences.theme === "dark");
  }, [preferences.theme]);

  // Notification cycle: while the app is open, check every 30s for tasks due
  // this minute and show a local notification. Requires granted permission
  // (requested from the settings toggle) and notificationsEnabled preference.
  useEffect(() => {
    if (!preferences.notificationsEnabled || !notificationPermissionGranted()) return;
    const check = () => {
      if (backgroundPushEnabled(user?.id) && navigator.onLine) return;
      const time = dueTimeNow(new Date());
      const ids = filterUnnotified(dueTaskIds(tasks, today, time));
      for (const id of ids) {
        const task = tasks.find((t) => t.id === id);
        if (task) void showNotification("حان وقت المهمة", task.title).catch(console.error);
      }
    };
    check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [preferences.notificationsEnabled, tasks, today, user?.id]);


  const setDayKind = useCallback((kind: DayKind) => {
    setDayKindState(kind);
    setDayStatus({ date: todayStr(), kind }).catch(console.error);
    markTableDirty("day_status");
  }, []);

  const {
    saveTask: saveTaskLocal,
    createTask: createTaskLocal,
    toggleComplete: toggleCompleteLocal,
    removeTask: removeTaskLocal,
  } = useTaskActions(refresh);

  const saveTask = useCallback(
    async (task: Task) => {
      await saveTaskLocal(task);
      markTableDirty("tasks");
    },
    [saveTaskLocal],
  );

  const createTask = useCallback(
    async (...args: Parameters<typeof createTaskLocal>) => {
      const task = await createTaskLocal(...args);
      markTableDirty("tasks");
      return task;
    },
    [createTaskLocal],
  );

  const toggleComplete = useCallback(
    async (task: Task) => {
      await toggleCompleteLocal(task);
      markTableDirty("tasks");
    },
    [toggleCompleteLocal],
  );

  const removeTask = useCallback(
    async (id: string) => {
      await removeTaskLocal(id);
      recordDeletion("tasks", id);
    },
    [removeTaskLocal],
  );

  const saveProfile = useCallback(async (value: Profile) => {
    await setSetting("profile", value);
    setProfile(value);
    markTableDirty("user_profiles");
  }, []);

  const saveSchedule = useCallback(async (value: WeekdaySetting[]) => {
    await setSetting("work_schedule", value);
    setSchedule(value);
    markTableDirty("work_schedule_rows");
  }, []);

  const savePreferences = useCallback(async (value: AppPreferences) => {
    await setSetting("preferences", value);
    setPreferences(value);
    markTableDirty("user_preferences");
  }, []);

  const addSpace = useCallback(async (name: string, color: string) => {
    await putSpace({
      key: `custom-${uuid()}`,
      name: name.trim(),
      color,
      defaultSubLists: [],
      isDefault: false,
    });
    markTableDirty("spaces");
    await refresh();
  }, [refresh]);

  const saveSpace = useCallback(async (space: SpaceMeta) => {
    await putSpace(space);
    markTableDirty("spaces");
    await refresh();
  }, [refresh]);

  const removeSpace = useCallback(async (key: SpaceKey) => {
    await archiveSpace(key);
    markTableDirty("spaces");
    await refresh();
  }, [refresh]);

  const addSubList = useCallback(async (spaceKey: SpaceKey, name: string) => {
    const order = subLists.filter((list) => list.spaceKey === spaceKey).length;
    await putSubList({
      id: uuid(),
      spaceKey,
      name: name.trim(),
      sortOrder: order,
      isDefault: false,
    });
    markTableDirty("sub_lists");
    await refresh();
  }, [refresh, subLists]);

  const saveSubList = useCallback(async (subList: SubList) => {
    await putSubList(subList);
    markTableDirty("sub_lists");
    await refresh();
  }, [refresh]);

  const removeSubList = useCallback(async (id: string) => {
    await detachSubListFromTasks(id);
    await deleteSubList(id);
    recordDeletion("sub_lists", id);
    markTableDirty("tasks");
    await refresh();
  }, [refresh]);

  const reorderSubLists = useCallback(async (spaceKey: SpaceKey, orderedIds: string[]) => {
    const current = subLists.filter((list) => list.spaceKey === spaceKey);
    await Promise.all(
      orderedIds.map((id, index) => {
        const list = current.find((item) => item.id === id);
        return list ? putSubList({ ...list, sortOrder: index }) : Promise.resolve();
      }),
    );
    markTableDirty("sub_lists");
    await refresh();
  }, [refresh, subLists]);

  const addWorkProject = useCallback(async (name: string, description: string) => {
    await putWorkProject({
      id: `work-project-${uuid()}`,
      spaceKey: "work",
      name: name.trim(),
      description: description.trim(),
      sortOrder: workProjects.length,
      isDefault: false,
      backgroundImage: null,
    });
    markTableDirty("work_projects");
    await refresh();
  }, [refresh, workProjects.length]);

  const saveWorkProject = useCallback(async (project: WorkProject) => {
    await putWorkProject(project);
    markTableDirty("work_projects");
    await refresh();
  }, [refresh]);

  const removeWorkProject = useCallback(async (id: string) => {
    await archiveWorkProject(id);
    markTableDirty("work_projects");
    await refresh();
  }, [refresh]);

  const addWorkTrack = useCallback(async (projectId: string, name: string, description: string) => {
    const order = workTracks.filter((track) => track.projectId === projectId).length;
    await putWorkTrack({
      id: `work-track-${uuid()}`,
      projectId,
      name: name.trim(),
      description: description.trim(),
      sortOrder: order,
      isDefault: false,
      backgroundImage: null,
    });
    markTableDirty("work_tracks");
    await refresh();
  }, [refresh, workTracks]);

  const saveWorkTrack = useCallback(async (track: WorkTrack) => {
    await putWorkTrack(track);
    markTableDirty("work_tracks");
    await refresh();
  }, [refresh]);

  const removeWorkTrack = useCallback(async (id: string) => {
    await archiveWorkTrack(id);
    markTableDirty("work_tracks");
    await refresh();
  }, [refresh]);

  const saveWorkMetric = useCallback(async (metric: WorkMetric) => {
    await putWorkMetric(metric);
    markTableDirty("work_metrics");
    await refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({
      ready,
      error,
      tasks,
      spaces,
      subLists,
      workProjects,
      workTracks,
      workMetrics,
      profile,
      schedule,
      preferences,
      dayKind,
      today,
      refresh,
      sync,
      pendingCount,
      setDayKind,
      saveTask,
      createTask,
      toggleComplete,
      removeTask,
      saveProfile,
      saveSchedule,
      savePreferences,
      addSpace,
      saveSpace,
      removeSpace,
      addSubList,
      saveSubList,
      removeSubList,
      reorderSubLists,
      addWorkProject,
      saveWorkProject,
      removeWorkProject,
      addWorkTrack,
      saveWorkTrack,
      removeWorkTrack,
      saveWorkMetric,
    }),
    [
      ready,
      error,
      tasks,
      spaces,
      subLists,
      workProjects,
      workTracks,
      workMetrics,
      profile,
      schedule,
      preferences,
      dayKind,
      today,
      refresh,
      sync,
      pendingCount,
      setDayKind,
      saveTask,
      createTask,
      toggleComplete,
      removeTask,
      saveProfile,
      saveSchedule,
      savePreferences,
      addSpace,
      saveSpace,
      removeSpace,
      addSubList,
      saveSubList,
      removeSubList,
      reorderSubLists,
      addWorkProject,
      saveWorkProject,
      removeWorkProject,
      addWorkTrack,
      saveWorkTrack,
      removeWorkTrack,
      saveWorkMetric,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
}
