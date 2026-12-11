"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from "react";
import { askQuestion, MAX_QUESTION_CHARS, splitMarkers, type ChatAnswer, type Citation } from "@/lib/chat";
import type { DocumentSummary } from "@/lib/documents";

type Message =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; reply: ChatAnswer }
  | { id: number; role: "error"; text: string; question: string; questionId: number };

const ALL = "all";

const EXAMPLES = ["What are the key dates and deadlines?", "What are my obligations?", "How can this agreement be ended?"];

function CheckIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
    </svg>
  );
}

function InfoIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm.75-11.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM9.25 9.5a.75.75 0 0 1 1.5 0v4a.75.75 0 0 1-1.5 0v-4Z" clipRule="evenodd" />
    </svg>
  );
}

function CitationCard({ citation, anchorId, highlighted }: { citation: Citation; anchorId: string; highlighted: boolean }) {
  return (
    <li
      id={anchorId}
      className={`scroll-mt-4 rounded-xl border bg-white/[0.03] p-3 transition duration-500 ${
        highlighted ? "border-cyan-300/60 shadow-[0_0_30px_-8px_rgb(34_211_238/0.6)]" : "border-white/10"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className="grid size-5 place-items-center rounded-md bg-cyan-300/15 font-semibold text-cyan-200 ring-1 ring-cyan-300/30">
          {citation.n}
        </span>
        <span className="min-w-0 max-w-[14rem] truncate font-medium text-slate-200" title={citation.documentName}>
          {citation.documentName}
        </span>
        <span className="text-slate-500">·</span>
        <span className="font-medium text-slate-300">Page {citation.page}</span>
        {citation.fromTable && (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-amber-300/10 px-2 py-0.5 font-medium text-amber-200 ring-1 ring-amber-300/25"
            title="This quote is a row from a table. Column headings are lost when text is taken out of a PDF, so check the value against the table on this page."
          >
            Table row: check the column
          </span>
        )}
        <span
          className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-400/10 px-2 py-0.5 font-medium text-emerald-300 ring-1 ring-emerald-400/20"
          title="This exact passage was found on this page of the document."
        >
          <CheckIcon className="size-3" />
          Verified quote
        </span>
      </div>
      <blockquote className="mt-2 border-l-2 border-cyan-300/40 pl-3 text-sm leading-relaxed text-slate-300">
        &ldquo;{citation.quote}&rdquo;
      </blockquote>
    </li>
  );
}

function AssistantMessage({
  message,
  highlighted,
  onMarker,
}: {
  message: Extract<Message, { role: "assistant" }>;
  highlighted: string | null;
  onMarker: (messageId: number, n: number) => void;
}) {
  const { reply } = message;

  if (!reply.grounded) {
    return (
      <div className="flex max-w-[92%] animate-fade-up gap-2.5 rounded-2xl rounded-tl-md border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm leading-relaxed text-amber-100/90">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-amber-300" />
        <p>{reply.answer}</p>
      </div>
    );
  }

  const known = new Set(reply.citations.map((c) => c.n));

  return (
    <div className="max-w-[92%] animate-fade-up space-y-3">
      <div className="rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-slate-100">
        <p className="whitespace-pre-line">
          {splitMarkers(reply.answer).map((part, i) =>
            typeof part === "string" ? (
              <span key={i}>{part}</span>
            ) : known.has(part) ? (
              <button
                key={i}
                type="button"
                onClick={() => onMarker(message.id, part)}
                aria-label={`Show source ${part}`}
                className="mx-0.5 inline-grid h-[18px] min-w-[18px] -translate-y-0.5 place-items-center rounded-md bg-cyan-300/15 px-1 align-middle text-[11px] font-semibold text-cyan-200 ring-1 ring-cyan-300/30 transition hover:bg-cyan-300/25 hover:text-white"
              >
                {part}
              </button>
            ) : null,
          )}
        </p>
      </div>

      <ul className="space-y-2" aria-label="Sources">
        {reply.citations.map((c) => {
          const anchorId = `cite-${message.id}-${c.n}`;
          return <CitationCard key={c.n} citation={c} anchorId={anchorId} highlighted={highlighted === anchorId} />;
        })}
      </ul>

      {reply.citations.some((c) => c.fromTable) && (
        <p className="flex items-start gap-1.5 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-xs leading-relaxed text-amber-100/90">
          <InfoIcon className="mt-px size-3.5 shrink-0 text-amber-300" />
          <span>
            Part of this answer was read from a table. The row is really on that page, but PDF tables lose their
            column headings when the text is extracted, so the AI can pick the wrong column. Check the value on page{" "}
            {[...new Set(reply.citations.filter((c) => c.fromTable).map((c) => c.page))].join(", ")} before relying on it.
          </span>
        </p>
      )}

      {reply.unverified > 0 && (
        <p className="flex items-start gap-1.5 text-xs text-amber-200/80">
          <InfoIcon className="mt-px size-3.5 shrink-0 text-amber-300" />
          {reply.unverified === 1 ? "1 quote" : `${reply.unverified} quotes`} couldn&apos;t be found word-for-word in
          the document and {reply.unverified === 1 ? "was" : "were"} removed. Check that part of the answer yourself.
        </p>
      )}
    </div>
  );
}

export function ChatPanel({ documents }: { documents: DocumentSummary[] | null }) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [scope, setScope] = useState(ALL);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const nextId = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const ready = documents?.filter((d) => d.status === "ready") ?? [];
  const processing = documents?.some((d) => d.status === "processing") ?? false;
  const activeScope = scope === ALL || ready.some((d) => d.id === scope) ? scope : ALL;
  const canAsk = ready.length > 0 && !pending;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  useEffect(() => () => clearTimeout(highlightTimer.current), []);

  const newId = () => nextId.current++;
  const add = (message: Message) => setMessages((list) => [...list, message]);

  async function send(question: string) {
    const text = question.trim();
    if (!text || !canAsk) return;

    const questionId = newId();
    add({ id: questionId, role: "user", text });
    setInput("");
    setPending(true);

    const result = await askQuestion(text, activeScope === ALL ? undefined : [activeScope]);
    setPending(false);

    if (result.ok) {
      add({ id: newId(), role: "assistant", reply: result.reply });
      return;
    }
    if (result.unauthorized) {
      router.replace("/login");
      return;
    }
    add({ id: newId(), role: "error", text: result.message, question: text, questionId });
  }

  function retry(message: Extract<Message, { role: "error" }>) {
    setMessages((list) => list.filter((m) => m.id !== message.id && m.id !== message.questionId));
    void send(message.question);
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(input);
    }
  }

  function showCitation(messageId: number, n: number) {
    const anchorId = `cite-${messageId}-${n}`;
    document.getElementById(anchorId)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setHighlighted(anchorId);
    clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlighted(null), 1600);
  }

  const placeholder =
    documents === null
      ? "Loading your documents…"
      : ready.length === 0
        ? processing
          ? "Your document is still being indexed…"
          : "Upload a PDF to start asking questions"
        : "Ask a question about your documents…";

  return (
    <section
      aria-label="Chat with your documents"
      className="flex h-[640px] animate-fade-up flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-950/60 backdrop-blur-xl [animation-delay:350ms] lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)] lg:max-h-[820px]"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-4">
        <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-300/25 to-indigo-400/25 text-cyan-200 ring-1 ring-cyan-300/30">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
            <path d="M7 8h10M7 12h6m-9 8 3.5-3H18a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14Z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-white">Ask your documents</h2>
          <p className="text-xs text-slate-400">Every answer cites the exact quote and page, checked against the PDF.</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            disabled={pending}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            Clear
          </button>
        )}
      </header>

      <div ref={scroller} className="flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite">
        {messages.length === 0 && !pending ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="grid size-14 animate-float place-items-center rounded-2xl bg-gradient-to-br from-cyan-300/15 to-indigo-400/15 text-cyan-200 ring-1 ring-cyan-300/25">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-7" aria-hidden="true">
                <path d="M9 12.5 11 14.5 15.5 10M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3Z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <p className="mt-4 font-medium text-white">Answers you can check</p>
            <p className="mt-1 max-w-xs text-sm text-slate-400">
              Quotes are matched word-for-word against your PDF. If it can&apos;t be verified, you won&apos;t see it.
            </p>
            {ready.length > 0 && (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => void send(example)}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300 transition hover:border-cyan-300/40 hover:bg-cyan-300/10 hover:text-white"
                  >
                    {example}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex animate-fade-up justify-end">
                <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-tr-md bg-gradient-to-br from-cyan-400/90 to-indigo-500/90 px-4 py-2.5 text-sm text-white shadow-lg shadow-cyan-500/10">
                  {m.text}
                </p>
              </div>
            ) : m.role === "assistant" ? (
              <AssistantMessage key={m.id} message={m} highlighted={highlighted} onMarker={showCitation} />
            ) : (
              <div
                key={m.id}
                role="alert"
                className="flex max-w-[92%] animate-shake items-center gap-3 rounded-2xl rounded-tl-md border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                <span className="flex-1">{m.text}</span>
                <button
                  type="button"
                  onClick={() => retry(m)}
                  disabled={!canAsk}
                  className="rounded-lg border border-rose-300/30 px-3 py-1 text-xs font-medium hover:bg-rose-400/10 disabled:opacity-50"
                >
                  Retry
                </button>
              </div>
            ),
          )
        )}

        {pending && (
          <div className="flex w-fit animate-fade-up items-center gap-3 rounded-2xl rounded-tl-md border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-400">
            <span className="flex gap-1" aria-hidden="true">
              {[0, 150, 300].map((delay) => (
                <span key={delay} className="size-1.5 animate-bounce rounded-full bg-cyan-300" style={{ animationDelay: `${delay}ms` }} />
              ))}
            </span>
            Searching your documents and checking quotes…
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="border-t border-white/10 p-4">
        {ready.length > 1 && (
          <label className="mb-3 flex items-center gap-2 text-xs text-slate-400">
            Search in
            <select
              value={activeScope}
              onChange={(e) => setScope(e.target.value)}
              disabled={pending}
              className="min-w-0 max-w-full flex-1 truncate rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 outline-none transition focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-300/20 sm:flex-none"
            >
              <option value={ALL}>All documents ({ready.length})</option>
              {ready.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2 transition focus-within:border-cyan-300/50 focus-within:ring-4 focus-within:ring-cyan-300/10">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_QUESTION_CHARS))}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder={placeholder}
            disabled={ready.length === 0}
            aria-label="Your question"
            className="field-sizing-content max-h-36 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!canAsk || !input.trim()}
            aria-label="Ask"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cyan-300 to-indigo-400 text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {pending ? (
              <span className="size-4 animate-spin rounded-full border-2 border-slate-950/30 border-t-slate-950" />
            ) : (
              <svg viewBox="0 0 20 20" fill="currentColor" className="size-4" aria-hidden="true">
                <path d="M3.1 2.3a.75.75 0 0 0-1 .9l2.2 6.05h6.95a.75.75 0 0 1 0 1.5H4.3L2.1 16.8a.75.75 0 0 0 1 .9l15-7a.75.75 0 0 0 0-1.4l-15-7Z" />
              </svg>
            )}
          </button>
        </div>
        <p className="mt-2 flex justify-between px-1 text-[11px] text-slate-500">
          <span>Enter to send · Shift + Enter for a new line</span>
          {input.length > MAX_QUESTION_CHARS - 200 && (
            <span className="tabular-nums">
              {input.length}/{MAX_QUESTION_CHARS}
            </span>
          )}
        </p>
      </form>
    </section>
  );
}
