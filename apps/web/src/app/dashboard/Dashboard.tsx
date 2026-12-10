"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuroraBackground, Logo } from "@/components/auth/AuthShell";
import { fetchCurrentUser, logout, type AuthUser } from "@/lib/auth";

export function Dashboard() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const router = useRouter();


  useEffect(() => {
    let cancelled = false;
    fetchCurrentUser()
      .then((el) => {
        if (cancelled) return;
        if (el) {
          setUser(el);

        } else {
          router.replace("/login");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(null);

    if (await logout()) {
      router.replace("/login");
      return;
    }

    setLoggingOut(false);
    setLogoutError("Couldn't log out. Check your connection and try again.");
  }

  if (!user) {
    return (
      <div className="relative grid min-h-screen flex-1 place-items-center bg-[#05070f]">
        <AuroraBackground />
        <span className="relative size-10 animate-spin rounded-full border-2 border-white/10 border-t-cyan-300" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen flex-1 overflow-hidden bg-[#05070f] text-slate-200">
      <AuroraBackground />

      <header className="relative border-b border-white/10 bg-white/[0.02] backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Logo />
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-sm text-slate-300 sm:flex">
              <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-indigo-400 text-xs font-bold uppercase text-slate-950">
                {user.email[0]}
              </span>
              {user.email}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-lg border border-white/15 px-3.5 py-1.5 text-sm font-medium text-slate-200 transition hover:border-white/30 hover:bg-white/10 disabled:opacity-60"
            >
              {loggingOut ? "Logging out…" : "Log out"}
            </button>
          </div>
        </div>
      </header>

      {logoutError && (
        <div className="relative mx-auto max-w-5xl px-6 pt-6">
          <div
            role="alert"
            className="flex animate-shake items-center gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="size-4 shrink-0 text-rose-300" aria-hidden="true">
              <path fillRule="evenodd" d="M8.5 2.9a1.7 1.7 0 0 1 3 0l6.3 11.4A1.7 1.7 0 0 1 16.3 17H3.7a1.7 1.7 0 0 1-1.5-2.7L8.5 2.9ZM10 7a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 7Zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
            </svg>
            <span className="flex-1">{logoutError}</span>
            <button
              type="button"
              onClick={() => setLogoutError(null)}
              aria-label="Dismiss"
              className="rounded-md p-1 text-rose-300 transition hover:bg-rose-400/10 hover:text-rose-100"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="size-4" aria-hidden="true">
                <path d="M6.3 5.3a1 1 0 0 0-1.4 1.4L8.6 10l-3.7 3.3a1 1 0 1 0 1.4 1.4L10 11.4l3.3 3.3a1 1 0 0 0 1.4-1.4L11.4 10l3.3-3.3a1 1 0 0 0-1.4-1.4L10 8.6z" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <main className="relative mx-auto max-w-5xl px-6 py-20">
        <p className="animate-fade-up text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Dashboard</p>
        <h1 className="mt-3 animate-fade-up text-4xl font-semibold tracking-tight text-white [animation-delay:100ms]">
          Welcome,{" "}
          <span className="bg-gradient-to-r from-cyan-300 to-indigo-300 bg-clip-text text-transparent">
            {user.email.split("@")[0]}
          </span>
        </h1>
        <p className="mt-3 max-w-xl animate-fade-up text-slate-400 [animation-delay:200ms]">
          You&apos;re logged in. Document upload and chat come next.
        </p>

        <div className="mt-12 grid animate-fade-up place-items-center rounded-3xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-16 text-center backdrop-blur-sm [animation-delay:300ms]">
          <span className="grid size-14 animate-float place-items-center rounded-2xl bg-gradient-to-br from-cyan-300/20 to-indigo-400/20 text-cyan-300 ring-1 ring-cyan-300/30">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-7" aria-hidden="true">
              <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <p className="mt-5 font-medium text-white">No documents yet</p>
          <p className="mt-1 text-sm text-slate-400">Uploading PDFs is the next step to build.</p>
        </div>
      </main>
    </div>
  );
}
