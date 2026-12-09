import { createFileRoute, redirect } from "@tanstack/react-router";
import { SplashScreen } from "@/components/splash-screen";

export const Route = createFileRoute("/")({
  // "/" is not a page of its own: send visitors straight to the daily screen.
  beforeLoad: () => {
    throw redirect({ to: "/today", replace: true });
  },
  // Rendered only in the rare moment before the redirect completes (e.g. SSR
  // hydration); keeps the screen branded instead of blank.
  component: SplashScreen,
});
