"use client";

import { useRef, type PointerEvent } from "react";

const BASE_X = 14; 
const BASE_Y = -20;

function Lines({ count, highlight }: { count: number; highlight?: number }) {
  const widths = ["w-full", "w-11/12", "w-4/5", "w-full", "w-3/4", "w-5/6", "w-2/3", "w-full", "w-4/5"];
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }, (_, i) =>
        i === highlight ? (
          <div key={i} className="relative h-2.5 w-11/12">
            <div className="absolute inset-0 origin-left animate-scan rounded-full bg-gradient-to-r from-cyan-300 to-indigo-400 shadow-[0_0_18px_rgb(34_211_238/0.7)]" />
          </div>
        ) : (
          <div key={i} className={`h-2 rounded-full bg-slate-500/25 ${widths[i % widths.length]}`} />
        ),
      )}
    </div>
  );
}


export function Scene3D() {
  const sceneRef = useRef<HTMLDivElement>(null);

  function tilt(event: PointerEvent<HTMLDivElement>) {
    const el = sceneRef.current;
    if (!el) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5; 
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `rotateX(${BASE_X - y * 16}deg) rotateY(${BASE_Y + x * 24}deg)`;
  }

  function reset() {
    if (sceneRef.current) {
      sceneRef.current.style.transform = `rotateX(${BASE_X}deg) rotateY(${BASE_Y}deg)`;
    }
  }

  return (
    <div
      onPointerMove={tilt}
      onPointerLeave={reset}
      className="relative flex h-[460px] w-full items-center justify-center [perspective:1400px]"
      aria-hidden="true"
    >
      <div
        ref={sceneRef}
        className="relative h-[340px] w-[270px] transition-transform duration-500 ease-out [transform-style:preserve-3d]"
        style={{ transform: `rotateX(${BASE_X}deg) rotateY(${BASE_Y}deg)` }}
      >
        
        <div
          className="absolute inset-0 rounded-2xl border border-white/10 bg-slate-800/40 backdrop-blur-sm"
          style={{ transform: "translateZ(-110px) translateX(46px) translateY(-26px)" }}
        />
        <div
          className="absolute inset-0 rounded-2xl border border-white/10 bg-slate-800/60 p-6 backdrop-blur-sm"
          style={{ transform: "translateZ(-55px) translateX(23px) translateY(-13px)" }}
        >
          <Lines count={7} />
        </div>

       
        <div className="absolute inset-0 animate-float rounded-2xl border border-white/15 bg-gradient-to-b from-slate-800/95 to-slate-900/95 p-6 shadow-2xl shadow-cyan-500/10">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-lg bg-rose-500/15 text-[10px] font-bold text-rose-300">PDF</span>
              <span className="text-xs font-medium text-slate-300">contract.pdf</span>
            </div>
            <span className="rounded-md bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">p. 12</span>
          </div>
          <Lines count={9} highlight={4} />
        </div>

       
        <div
          className="absolute -left-24 -top-14 w-56 animate-float rounded-2xl border border-white/15 bg-slate-900/80 p-3.5 shadow-xl backdrop-blur-md [animation-delay:-2s]"
          style={{ transform: "translateZ(90px)" }}
        >
          <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">You asked</p>
          <p className="mt-1 text-sm font-medium text-slate-100">What&apos;s the notice period?</p>
        </div>

        
        <div
          className="absolute -right-24 bottom-6 w-64 animate-float rounded-2xl border border-cyan-300/30 bg-slate-900/85 p-4 shadow-2xl shadow-cyan-500/20 backdrop-blur-md [animation-delay:-4s]"
          style={{ transform: "translateZ(140px)" }}
        >
          <div className="flex items-center gap-2">
            <span className="grid size-5 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-indigo-400">
              <svg viewBox="0 0 20 20" fill="#05070f" className="size-3">
                <path d="M10 2l1.8 4.6L16.5 8l-4.7 1.4L10 14l-1.8-4.6L3.5 8l4.7-1.4z" />
              </svg>
            </span>
            <span className="text-xs font-semibold text-slate-200">Answer</span>
          </div>
          <p className="mt-2 text-sm text-slate-200">
            <strong className="text-white">30 days</strong>, given in writing.
          </p>
          <p className="mt-2 border-l-2 border-cyan-300/70 pl-2.5 text-[11px] italic leading-relaxed text-slate-400">
            “Either party may terminate with thirty (30) days written notice…”
            <span className="ml-1 font-semibold not-italic text-cyan-300">p. 12</span>
          </p>
        </div>
      </div>
    </div>
  );
}
