import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Award,
  BookOpenCheck,
  ClipboardCheck,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCw,
  Users,
} from "lucide-react";
import { absenteesOn, todayISO } from "@/lib/hajiri/data";
import { useHajiri } from "@/lib/hajiri/store";
import { cn } from "@/lib/utils";
import { Button, inputClass } from "@/components/hajiri/ui";
import { ResultPortal } from "@/components/hajiri/result-portal";

const NAV = [
  { to: "/", label: "Register", icon: BookOpenCheck, principalOnly: false },
  { to: "/alerts", label: "Parents", icon: MessageCircle, principalOnly: true },
  { to: "/principal", label: "Principal", icon: FileSpreadsheet, principalOnly: true },
  { to: "/students", label: "Students", icon: Users, principalOnly: false },
  { to: "/exams", label: "Exam Marks", icon: ClipboardCheck, principalOnly: false },
  { to: "/half-yearly", label: "Half Yearly", icon: Award, principalOnly: false },
] as const;

function LoginGate({ schoolName, syncLabel }: { schoolName: string; syncLabel: string }) {
  const loginWithCode = useHajiri((state) => state.loginWithCode);
  const resultPortalLive = useHajiri((state) => state.resultPortalLive ?? true);
  const resultPortalMessage = useHajiri((state) => state.resultPortalMessage ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);

  if (showResult && resultPortalLive) {
    return <ResultPortal onBack={() => setShowResult(false)} />;
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const err = loginWithCode(code);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setCode("");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-10 text-ink">
      <div className="w-full max-w-sm rounded-card border border-line bg-page p-6 shadow-sm">
        <div className="flex items-center gap-3 text-navy">
          <img
            src="/pps-logo.jpg"
            alt="PPS NOSRA Logo"
            className="size-12 shrink-0 rounded-full border border-line bg-white object-cover"
          />
          <div>
            <p className="font-display text-2xl italic leading-none">PPS NOSRA</p>
            <p className="mt-1 text-xs text-muted">Pragya Public School, Nosra</p>
          </div>
        </div>
        <p className="mt-1 text-sm text-muted">
          {schoolName}
          {syncLabel}
        </p>

        <form onSubmit={onSubmit} className="mt-6 grid gap-4">
          <label className="grid gap-1.5 text-sm font-semibold text-ink">
            <span>Enter Staff or Principal Code</span>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              placeholder="e.g. 4821"
              className={inputClass}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
            />
          </label>
          {error ? <p className="text-sm font-semibold text-clay">{error}</p> : null}
          <Button type="submit" className="w-full justify-center">
            Unlock Register
          </Button>
        </form>

        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2 text-center text-xs font-semibold text-muted">
            Parents Portal (No Login Required)
          </p>
          <Button
            type="button"
            variant="navy"
            disabled={!resultPortalLive}
            className={cn(
              "w-full justify-center",
              !resultPortalLive &&
                "grayscale opacity-50 bg-neutral-300 text-neutral-700 hover:bg-neutral-300 cursor-not-allowed",
            )}
            onClick={() => resultPortalLive && setShowResult(true)}
          >
            <Award className="size-4" aria-hidden="true" />
            Half yearly 2026 Result
          </Button>
          {resultPortalMessage ? (
            <p className="mt-2 rounded-lg border border-line bg-paper px-3 py-2 text-center text-xs font-semibold text-ink">
              {resultPortalMessage}
            </p>
          ) : !resultPortalLive ? (
            <p className="mt-2 text-center text-xs text-muted">
              Result link is currently closed by the Principal.
            </p>
          ) : null}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-muted">
          Staff actions are saved with your staff code so the Principal can verify entries.
        </p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hydrated = useHajiri((state) => state.hydrated);
  const syncStatus = useHajiri((state) => state.syncStatus);
  const pullFromServer = useHajiri((state) => state.pullFromServer);
  const schoolName = useHajiri((state) => state.school.name);
  const principalName = useHajiri((state) => state.school.principalName);
  const notice = useHajiri((state) => state.notice);
  const setNotice = useHajiri((state) => state.setNotice);
  const currentUser = useHajiri((state) => state.currentUser);
  const logout = useHajiri((state) => state.logout);
  const pending = useHajiri((state) =>
    state.hydrated
      ? absenteesOn(state, todayISO()).filter((item) => !item.alertedAt).length
      : 0,
  );

  useEffect(() => {
    const mark = () => useHajiri.setState({ hydrated: true });
    const unsub = useHajiri.persist.onFinishHydration(mark);
    if (useHajiri.persist.hasHydrated()) mark();
    return unsub;
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let lastPull = Date.now();
    void pullFromServer();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        lastPull = Date.now();
        void pullFromServer();
      }
    }, 180000);
    const onFocus = () => {
      if (Date.now() - lastPull < 30000) return;
      lastPull = Date.now();
      void pullFromServer();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [hydrated, pullFromServer]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(timer);
  }, [notice, setNotice]);

  const ready = hydrated;
  const syncSuffix =
    syncStatus === "synced"
      ? " · Cloud synced"
      : syncStatus === "syncing"
        ? " · Syncing..."
        : syncStatus === "local-only"
          ? " · Local only (No DB)"
          : syncStatus === "error"
            ? " · Sync offline"
            : "";

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper text-muted">
        Opening the register…
      </div>
    );
  }

  if (!currentUser) {
    return <LoginGate schoolName={schoolName} syncLabel={syncSuffix} />;
  }

  const visibleNav = NAV.filter((item) => !item.principalOnly || currentUser.isPrincipal);
  const blockedPrincipalPage = !currentUser.isPrincipal && (pathname.startsWith("/principal") || pathname.startsWith("/alerts"));

  return (
    <div className="min-h-screen bg-paper text-ink md:grid md:grid-cols-[15rem_1fr]">
      <aside className="hidden print:hidden md:flex md:min-h-screen md:flex-col md:bg-navy md:px-4 md:py-6 md:text-page">
        <div className="flex items-center gap-3 px-2">
          <img
            src="/pps-logo.jpg"
            alt="PPS NOSRA Logo"
            className="size-11 shrink-0 rounded-full bg-white object-cover ring-2 ring-white/20"
          />
          <div>
            <p className="font-display text-xl italic leading-none text-page">PPS NOSRA</p>
            <p className="mt-1 text-xs text-page/75">Class Register</p>
          </div>
        </div>
        <div className="mx-2 mt-4 h-px w-10 bg-clay" />
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Register sections">
          {visibleNav.map((item) => {
            const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold",
                  active ? "bg-navy-2 text-page" : "text-page/75 hover:bg-navy-2 hover:text-page",
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.to === "/alerts" && pending > 0 ? (
                  <span className="ml-auto rounded-full bg-clay px-2 py-0.5 text-xs text-page tabular-nums">
                    {pending}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-3 px-2">
          <p className="text-xs leading-relaxed text-page/70">
            {schoolName}
            {syncSuffix}
          </p>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl bg-navy-2 px-3 py-2 text-left text-xs font-semibold text-page/90 hover:text-page"
          >
            <LogOut className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{currentUser.isPrincipal ? (principalName || currentUser.name) : currentUser.name} · Switch</span>
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-navy bg-navy text-page print:hidden md:border-line md:bg-paper md:text-ink">
          <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/pps-logo.jpg"
                alt="PPS NOSRA Logo"
                className="size-9 shrink-0 rounded-full bg-white object-cover md:hidden"
              />
              <div className="min-w-0">
                <p className="font-display text-lg italic leading-none md:hidden">PPS NOSRA</p>
                <p className="mt-0.5 truncate text-xs text-page/75 md:mt-0 md:text-sm md:text-muted">
                {schoolName}
                {syncSuffix}
              </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void pullFromServer()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-navy-2 px-3 text-xs font-semibold text-page md:border md:border-line md:bg-page md:text-ink"
                title="Sync Now"
              >
                <RefreshCw className={cn("size-3.5", syncStatus === "syncing" && "animate-spin")} aria-hidden="true" />
                <span className="hidden sm:inline">Sync</span>
              </button>
              <span className="rounded-full bg-navy-2 px-3 py-1.5 text-xs font-semibold text-page md:border md:border-line md:bg-page md:text-ink">
                {currentUser.isPrincipal ? (principalName || currentUser.name) : currentUser.name} ({currentUser.isPrincipal ? "Principal" : "Staff"})
              </span>
              <button
                type="button"
                onClick={logout}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-navy-2 px-3 text-xs font-semibold text-page md:border md:border-line md:bg-page md:text-ink"
                title="Lock / Switch user"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Lock</span>
              </button>
            </div>
          </div>
        </header>

        {notice ? (
          <div className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center px-4">
            <p
              role="status"
              className="max-w-md rounded-full bg-navy px-4 py-2 text-center text-sm text-page"
            >
              {notice}
            </p>
          </div>
        ) : null}

        <main className="min-w-0 flex-1 pb-28 print:pb-0 md:pb-10">
          {blockedPrincipalPage ? (
            <section className="mx-auto max-w-md px-4 py-12 text-center">
              <h1 className="text-2xl">Principal Access Only</h1>
              <p className="mt-2 text-sm text-muted">
                Please lock and sign in with the Principal code to view Staff Codes &amp; Activity
                Logs.
              </p>
              <Button className="mt-4" onClick={logout}>
                Switch to Principal Code
              </Button>
            </section>
          ) : (
            children
          )}
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page print:hidden md:hidden"
          aria-label="Register sections"
        >
          <ul className={cn("grid", visibleNav.length === 6 ? "grid-cols-6" : visibleNav.length === 5 ? "grid-cols-5" : visibleNav.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
            {visibleNav.map((item) => {
              const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className={cn(
                      "relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold",
                      active ? "text-stamp" : "text-muted",
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    <span className="flex items-center gap-1">
                      {item.label}
                      {item.to === "/alerts" && pending > 0 ? (
                        <span className="rounded-full bg-clay px-1.5 text-xs leading-4 text-page tabular-nums">
                          {pending}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
