"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import {
  checkFile,
  deleteDocument,
  listDocuments,
  MAX_UPLOAD_MB,
  UnauthorizedError,
  uploadDocument,
  type DocumentSummary,
} from "@/lib/documents";

type Upload = { key: number; name: string; progress: number; error: string | null };

const POLL_MS = 2000;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function StatusBadge({ doc }: { doc: DocumentSummary }) {
  if (doc.status === "ready") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-400/20">
        <span className="size-1.5 rounded-full bg-emerald-300" />
        Ready · {doc.pageCount} {doc.pageCount === 1 ? "page" : "pages"}
      </span>
    );
  }
  if (doc.status === "failed") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-400/10 px-2.5 py-1 text-xs font-medium text-rose-300 ring-1 ring-rose-400/20">
        <span className="size-1.5 rounded-full bg-rose-300" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-400/10 px-2.5 py-1 text-xs font-medium text-cyan-300 ring-1 ring-cyan-400/20">
      <span className="size-3 animate-spin rounded-full border-[1.5px] border-cyan-300/30 border-t-cyan-300" />
      Reading &amp; indexing…
    </span>
  );
}

function FileIcon({ tone }: { tone: "pdf" | "muted" }) {
  return (
    <span
      className={`grid size-10 shrink-0 place-items-center rounded-xl text-[10px] font-bold ${
        tone === "pdf" ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/20" : "bg-white/5 text-slate-400 ring-1 ring-white/10"
      }`}
    >
      PDF
    </span>
  );
}

export function DocumentsPanel({ onDocumentsChange }: { onDocumentsChange?: (documents: DocumentSummary[]) => void }) {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null); // null = still loading
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const nextKey = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const refresh = useCallback(async () => {
    try {
      setDocuments(await listDocuments());
      setLoadError(null);
    } catch (error) {
      if (error instanceof UnauthorizedError) router.replace("/login");
      else setLoadError((error as Error).message);
    }
  }, [router]);

  
  useEffect(() => {
    let cancelled = false;
    listDocuments()
      .then((docs) => !cancelled && setDocuments(docs))
      .catch((error: Error) => {
        if (cancelled) return;
        if (error instanceof UnauthorizedError) router.replace("/login");
        else setLoadError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (documents) onDocumentsChange?.(documents);
  }, [documents, onDocumentsChange]);

  const anyProcessing = documents?.some((doc) => doc.status === "processing") ?? false;
  useEffect(() => {
    if (!anyProcessing) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [anyProcessing, refresh]);

  function updateUpload(key: number, change: Partial<Upload>) {
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));
  }

  async function runUpload(file: File, key: number) {
    const result = await uploadDocument(file, (fraction) => updateUpload(key, { progress: fraction }));
    if (result.ok) {
      setUploads((list) => list.filter((u) => u.key !== key));
      setDocuments((docs) => [result.document, ...(docs ?? []).filter((d) => d.id !== result.document.id)]);
      return;
    }
    if (result.unauthorized) router.replace("/login");
    updateUpload(key, { error: result.message });
  }

  function addFiles(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      const key = nextKey.current++;
      const problem = checkFile(file);
      setUploads((list) => [...list, { key, name: file.name, progress: 0, error: problem }]);
      if (!problem) queue.current = queue.current.then(() => runUpload(file, key));
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
  }

  async function confirmDelete(id: string) {
    setDeleting(id);
    setDeleteError(null);
    if (await deleteDocument(id)) {
      setDocuments((docs) => docs?.filter((d) => d.id !== id) ?? null);
    } else {
      setDeleteError("Couldn't delete the document. Please try again.");
    }
    setDeleting(null);
    setConfirmingDelete(null);
  }

  const busy = uploads.some((u) => !u.error);

  return (
    <div className="min-w-0 space-y-8">
      
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`group relative flex animate-fade-up cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed px-6 py-14 text-center backdrop-blur-sm transition duration-300 [animation-delay:300ms] focus-within:border-cyan-300/70 focus-within:ring-4 focus-within:ring-cyan-300/15 ${
          dragging
            ? "scale-[1.01] border-cyan-300/80 bg-cyan-300/[0.07] shadow-[0_0_60px_-10px_rgb(34_211_238/0.5)]"
            : "border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.04]"
        }`}
      >
        <input
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = ""; 
          }}
        />
        <span
          className={`grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300/20 to-indigo-400/20 text-cyan-300 ring-1 ring-cyan-300/30 transition duration-300 ${
            dragging ? "-translate-y-1 scale-110" : "animate-float"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-7" aria-hidden="true">
            <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <p className="mt-5 font-medium text-white">
          {dragging ? "Drop to upload" : (
            <>
              Drag PDFs here or <span className="text-cyan-300 underline-offset-4 group-hover:underline">browse</span>
            </>
          )}
        </p>
        <p className="mt-1 text-sm text-slate-400">PDF files up to {MAX_UPLOAD_MB} MB, with selectable text</p>
      </label>

    
      {uploads.length > 0 && (
        <ul className="space-y-3" aria-live="polite">
          {uploads.map((u) => (
            <li
              key={u.key}
              className={`flex animate-fade-up items-center gap-4 rounded-2xl border p-4 backdrop-blur-sm ${
                u.error ? "animate-shake border-rose-400/30 bg-rose-500/[0.06]" : "border-white/10 bg-white/[0.03]"
              }`}
            >
              <FileIcon tone="muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{u.name}</p>
                {u.error ? (
                  <p className="mt-1 text-xs text-rose-300">{u.error}</p>
                ) : (
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-indigo-400 transition-[width] duration-200"
                        style={{ width: `${Math.round(u.progress * 100)}%` }}
                      />
                    </div>
                    <span className="w-16 text-right text-xs tabular-nums text-slate-400">
                      {u.progress < 1 ? `${Math.round(u.progress * 100)}%` : "Saving…"}
                    </span>
                  </div>
                )}
              </div>
              {u.error && (
                <button
                  type="button"
                  onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}
                  aria-label={`Dismiss ${u.name}`}
                  className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" className="size-4" aria-hidden="true">
                    <path d="M6.3 5.3a1 1 0 0 0-1.4 1.4L8.6 10l-3.7 3.3a1 1 0 1 0 1.4 1.4L10 11.4l3.3 3.3a1 1 0 0 0 1.4-1.4L11.4 10l3.3-3.3a1 1 0 0 0-1.4-1.4L10 8.6z" />
                  </svg>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

     
      <section className="animate-fade-up [animation-delay:400ms]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-400">Your documents</h2>
          {documents && documents.length > 0 && <span className="text-xs text-slate-500">{documents.length} total</span>}
        </div>

        {deleteError && <p role="alert" className="mb-3 text-sm text-rose-300">{deleteError}</p>}

        {loadError ? (
          <div role="alert" className="flex items-center justify-between gap-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {loadError}
            <button type="button" onClick={refresh} className="rounded-lg border border-rose-300/30 px-3 py-1 font-medium hover:bg-rose-400/10">
              Retry
            </button>
          </div>
        ) : documents === null ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-400">
            {busy ? "Your first document is on its way…" : "No documents yet. Upload a PDF to get started."}
          </p>
        ) : (
          <ul className="space-y-3">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="group flex animate-fade-up items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm transition hover:border-white/20 hover:bg-white/[0.05]"
              >
                <FileIcon tone="pdf" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white" title={doc.name}>{doc.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{dateFormat.format(new Date(doc.createdAt))}</p>
                  {doc.status === "failed" && doc.error && <p className="mt-1 text-xs text-rose-300">{doc.error}</p>}
                </div>
                <StatusBadge doc={doc} />
                {confirmingDelete === doc.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => confirmDelete(doc.id)}
                      disabled={deleting === doc.id}
                      className="rounded-lg bg-rose-500/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
                    >
                      {deleting === doc.id ? "Deleting…" : "Delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(null)}
                      disabled={deleting === doc.id}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(doc.id)}
                    aria-label={`Delete ${doc.name}`}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-300 focus-visible:text-rose-300"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-[18px]" aria-hidden="true">
                      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
