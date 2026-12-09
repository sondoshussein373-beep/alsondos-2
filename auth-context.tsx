import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { disableDevicePush } from "./push-registration";
import { getSupabase } from "./supabase";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  initializing: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function describeAuthError(message: string): string {
  if (message.includes("Invalid login credentials")) return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (message.includes("User already registered")) return "هذا البريد مسجّل مسبقًا. جرّب تسجيل الدخول.";
  if (message.includes("Password should be at least")) return "كلمة المرور قصيرة جدًا. استخدم 6 أحرف على الأقل.";
  if (message.includes("valid email")) return "صيغة البريد الإلكتروني غير صحيحة.";
  if (message.includes("Email rate limit") || message.includes("Too many requests")) return "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.";
  return "تعذّر إكمال العملية. تأكد من اتصالك بالإنترنت وأعد المحاولة.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);

  const supabase = getSupabase();

  useEffect(() => {
    if (!supabase) {
      setInitializing(false);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then((result) => {
      if (!mounted) return;
      setSession(result.data.session ?? null);
      setInitializing(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const supabase = getSupabase();
    if (!supabase) return { error: "خدمة الحسابات غير مهيأة. أعد النشر مع إعدادات الاتصال." };
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: describeAuthError(error.message) };
    return { error: null };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabase();
    if (!supabase) return { error: "خدمة الحسابات غير مهيأة. أعد النشر مع إعدادات الاتصال." };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: describeAuthError(error.message) };
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    try { await disableDevicePush(session?.user.id); } catch (err) { console.error(err); }
    await supabase.auth.signOut();
  }, [session?.user.id]);

  const value = useMemo(
    () => ({ session, user: session?.user ?? null, initializing, signUp, signIn, signOut }),
    [session, initializing, signUp, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
