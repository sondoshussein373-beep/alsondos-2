import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogIn, UserPlus } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/auth")({
  component: AuthRoute,
});

function AuthRoute() {
  const { user, initializing, signUp, signIn } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (initializing) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background" dir="rtl">
        <Logo size="lg" />
      </div>
    );
  }

  if (user) {
    void navigate({ to: "/more", replace: true });
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error: signUpError } = await signUp(email.trim(), password);
        if (signUpError) {
          setError(signUpError);
        } else {
          setMode("signin");
          setNotice("تم إنشاء الحساب. سجّل الدخول الآن بالبريد وكلمة المرور.");
        }
      } else {
        const { error: signInError } = await signIn(email.trim(), password);
        if (signInError) {
          setError(signInError);
        } else {
          await navigate({ to: "/more", replace: true });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4" dir="rtl">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2">
          <Logo size="lg" />
        </div>
        <Card className="rounded-3xl">
          <CardContent className="pt-6">
            <h1 className="text-center text-xl font-semibold text-foreground">
              {mode === "signin" ? "تسجيل الدخول" : "إنشاء حساب جديد"}
            </h1>
            <p className="mt-2 text-center text-sm leading-6 text-muted-foreground">
              {mode === "signin"
                ? "سجّل الدخول لمزامنة بياناتك بين أجهزتك لاحقًا."
                : "أنشئ حسابك بالبريد الإلكتروني وكلمة مرور."}
            </p>
            {error && (
              <p className="mt-4 rounded-2xl bg-destructive/10 px-4 py-3 text-center text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="mt-4 rounded-2xl bg-primary/10 px-4 py-3 text-center text-sm text-primary" role="status">
                {notice}
              </p>
            )}
            <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="auth-email">البريد الإلكتروني</Label>
                <Input
                  id="auth-email"
                  type="email"
                  dir="ltr"
                  className="text-right"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="auth-password">كلمة المرور</Label>
                <Input
                  id="auth-password"
                  type="password"
                  dir="ltr"
                  className="text-right"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? (
                  "جارٍ المعالجة…"
                ) : mode === "signin" ? (
                  <>
                    <LogIn className="ml-1 h-4 w-4" />
                    تسجيل الدخول
                  </>
                ) : (
                  <>
                    <UserPlus className="ml-1 h-4 w-4" />
                    إنشاء الحساب
                  </>
                )}
              </Button>
            </form>
            <div className="mt-6 text-center">
              <button
                type="button"
                className="text-sm text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setMode((m) => (m === "signin" ? "signup" : "signin"));
                  setError(null);
                  setNotice(null);
                }}
              >
                {mode === "signin" ? "ليس لديك حساب؟ أنشئ حسابًا جديدًا" : "لديك حساب بالفعل؟ سجّل الدخول"}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
