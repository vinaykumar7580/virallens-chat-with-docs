import Link from "next/link";
import type { ReactNode } from "react";
import { Scene3D } from "./Scene3D";

const features = [
  { title: "Ask in plain language", text: "Questions across all your PDFs" },
  { title: "Answers you can verify", text: "Exact quote and page, every time" },
  { title: "Private by design", text: "Only you can see your documents" },
];


const stars = [
  [8, 12, 0], [22, 78, 1.2], [35, 30, 2.4], [48, 88, 0.6], [62, 18, 3],
  [74, 64, 1.8], [86, 40, 2.8], [92, 84, 0.3], [15, 52, 3.4], [55, 50, 1.5],
] as const;

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-300 to-indigo-400 shadow-lg shadow-cyan-500/30">
        <svg viewBox="0 0 24 24" fill="none" stroke="#05070f" strokeWidth="2.2" className="size-5" aria-hidden="true">
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" strokeLinejoin="round" />
          <path d="M14 3v5h5M9 13h6M9 17h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight text-white">DocChat</span>
    </Link>
  );
}

export function AuroraBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -left-[10%] -top-[20%] size-[55vmax] animate-aurora rounded-full bg-cyan-500/20 blur-[120px]" />
      <div className="absolute -right-[15%] top-[10%] size-[50vmax] animate-aurora rounded-full bg-indigo-600/25 blur-[120px] [animation-delay:-6s]" />
      <div className="absolute -bottom-[25%] left-[25%] size-[45vmax] animate-aurora rounded-full bg-fuchsia-600/15 blur-[120px] [animation-delay:-12s]" />
      <div className="bg-grid absolute inset-0" />
      {stars.map(([left, top, delay]) => (
        <span
          key={`${left}-${top}`}
          className="absolute size-1 animate-twinkle rounded-full bg-cyan-200"
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s` }}
        />
      ))}
    </div>
  );
}


export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate min-h-screen flex-1 overflow-hidden bg-[#05070f] text-slate-200">
      <AuroraBackground />

      <div className="relative mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[1.1fr_1fr]">
        <aside className="hidden flex-col justify-between px-12 py-10 lg:flex">
          <Logo className="animate-fade-up" />

          <div className="animate-fade-up [animation-delay:150ms]">
            <h2 className="max-w-md text-4xl font-semibold leading-[1.15] tracking-tight text-white">
              Ask your documents{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                anything.
              </span>
            </h2>
            <Scene3D />
          </div>

          <ul className="grid grid-cols-3 gap-4 animate-fade-up [animation-delay:300ms]">
            {features.map((feature) => (
              <li key={feature.title} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm">
                <p className="text-sm font-semibold text-white">{feature.title}</p>
                <p className="mt-1 text-xs text-slate-400">{feature.text}</p>
              </li>
            ))}
          </ul>
        </aside>

        <main className="flex items-center justify-center px-5 py-12 sm:px-8">
          <div className="w-full max-w-md">
            <Logo className="mb-8 animate-fade-up lg:hidden" />
            <div className="animate-fade-up [animation-delay:100ms]">
              <div className="glow-border rounded-3xl p-7 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-9">
                {children}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
