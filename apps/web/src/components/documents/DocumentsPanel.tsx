"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import {
  checkFile,
  deleteDocument,
  dismissReplacement,
  listDocuments,
  MAX_UPLOAD_MB,
  replaceDocument,
  UnauthorizedError,
  uploadDocument,
  type DocumentSummary,
} from "@/lib/documents";

type Upload = {
  key: number;
  name: string;
  progress: number;
  error: string | null;
  duplicate?: { file: File; existingId: string };
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
type ReplaceUpload = { fileName: string; progress: number; error: string | null };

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

function ReplaceStrip({ tone, children }: { tone: "busy" | "error"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-xs ${
        tone === "error" ? "border-rose-400/25 bg-rose-500/[0.07] text-rose-200" : "border-cyan-300/20 bg-cyan-300/[0.05] text-cyan-100/90"
      }`}
    >
      {children}
    </div>
  );
}

function StripButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-md border border-current/25 px-2 py-1 font-medium transition hover:bg-white/10 disabled:opacity-50"
    >
      {children}
    </button>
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
  const [replacing, setReplacing] = useState<Record<string, ReplaceUpload>>({}); // by document id, while uploading
  const [dismissing, setDismissing] = useState<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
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

  const anyProcessing =
    documents?.some((doc) => doc.status === "processing" || doc.replacement?.status === "processing") ?? false;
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
      const existing = problem ? undefined : documents?.find((d) => sameName(d.name, file.name));
      if (existing) {
        setUploads((list) => [...list, { key, name: file.name, progress: 0, error: null, duplicate: { file, existingId: existing.id } }]);
        continue;
      }
      setUploads((list) => [...list, { key, name: file.name, progress: 0, error: problem }]);
      if (!problem) queue.current = queue.current.then(() => runUpload(file, key));
    }
  }

  function resolveDuplicate(upload: Upload, choice: "replace" | "keep" | "cancel") {
    const duplicate = upload.duplicate;
    if (!duplicate) return;
    if (choice === "keep") {
      updateUpload(upload.key, { duplicate: undefined });
      queue.current = queue.current.then(() => runUpload(duplicate.file, upload.key));
      return;
    }
    setUploads((list) => list.filter((u) => u.key !== upload.key));
    if (choice === "replace") void startReplace(duplicate.existingId, duplicate.file);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
  }

  function setReplace(id: string, change: ReplaceUpload | null) {
    setReplacing((all) => {
      const next = { ...all };
      if (change) next[id] = change;
      else delete next[id];
      return next;
    });
  }

  function chooseReplacement(id: string) {
    replaceTarget.current = id;
    replaceInput.current?.click();
  }

  async function startReplace(id: string, file: File) {
    const problem = checkFile(file);
    if (problem) {
      setReplace(id, { fileName: file.name, progress: 0, error: problem });
      return;
    }
    setReplace(id, { fileName: file.name, progress: 0, error: null });
    const result = await replaceDocument(id, file, (progress) =>
      setReplacing((all) => (all[id] ? { ...all, [id]: { ...all[id], progress } } : all)),
    );
    if (result.ok) {
      setReplace(id, null);
      setDocuments((docs) => docs?.map((d) => (d.id === id ? result.document : d)) ?? null);
      return;
    }
    if (result.unauthorized) router.replace("/login");
    setReplace(id, { fileName: file.name, progress: 0, error: result.message });
  }

  async function dismissFailed(id: string) {
    setDismissing(id);
    if (await dismissReplacement(id)) {
      setDocuments((docs) => docs?.map((d) => (d.id === id ? { ...d, replacement: null } : d)) ?? null);
    }
    setDismissing(null);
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

  const busy = uploads.some((u) => !u.error && !u.duplicate);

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
          {uploads.map((u) => {
            if (u.duplicate) {
              const existing = documents?.find((d) => d.id === u.duplicate!.existingId);
              const existingBusy =
                !existing ||
                existing.status === "processing" ||
                existing.replacement?.status === "processing" ||
                Boolean(replacing[existing.id] && !replacing[existing.id]!.error);
              return (
                <li
                  key={u.key}
                  role="alertdialog"
                  aria-label={`${u.name} already exists`}
                  className="animate-fade-up rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4 backdrop-blur-sm"
                >
                  <div className="flex items-start gap-4">
                    <FileIcon tone="muted" />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium text-white">
                        <span className="break-all">{u.name}</span> is already in your documents
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                        Replace it so answers only come from this new version, or keep both as separate documents
                        (chat would then search both).
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => resolveDuplicate(u, "replace")}
                          disabled={existingBusy}
                          title={existingBusy ? "The existing document is still being processed" : undefined}
                          className="rounded-lg bg-gradient-to-r from-cyan-300 to-indigo-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                        >
                          Replace existing
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveDuplicate(u, "keep")}
                          className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                        >
                          Keep both
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveDuplicate(u, "cancel")}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/10 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            }
            return (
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
            );
          })}
        </ul>
      )}

     
      <input
        ref={replaceInput}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const id = replaceTarget.current;
          e.target.value = "";
          if (file && id) void startReplace(id, file);
        }}
      />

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
            {documents.map((doc) => {
              const upload = replacing[doc.id];
              const busyDoc = doc.status === "processing" || doc.replacement?.status === "processing" || (upload && !upload.error);
              const firstUploadFailed = doc.status === "failed";
              return (
                <li
                  key={doc.id}
                  className="group animate-fade-up rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm transition hover:border-white/20 hover:bg-white/[0.05]"
                >
                  <div className="flex items-center gap-4">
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
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => chooseReplacement(doc.id)}
                          disabled={Boolean(busyDoc)}
                          aria-label={`${firstUploadFailed ? "Upload again" : "Replace"} ${doc.name}`}
                          title={busyDoc ? "Wait until processing finishes" : firstUploadFailed ? "Upload the PDF again" : "Replace with a new version"}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-cyan-300/10 hover:text-cyan-300 focus-visible:text-cyan-300 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-500"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-[18px]" aria-hidden="true">
                            <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDelete(doc.id)}
                          aria-label={`Delete ${doc.name}`}
                          title="Delete"
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-300 focus-visible:text-rose-300"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-[18px]" aria-hidden="true">
                            <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>

                  {confirmingDelete === doc.id && (
                    <p className="mt-3 text-xs text-slate-400">
                      Delete <span className="font-medium text-slate-200">{doc.name}</span>? Its pages are removed and chat
                      won&apos;t search it any more.
                    </p>
                  )}

                  {upload ? (
                    <ReplaceStrip tone={upload.error ? "error" : "busy"}>
                      {upload.error ? (
                        <>
                          <span className="flex-1">
                            Couldn&apos;t replace with <b className="font-medium">{upload.fileName}</b>: {upload.error}
                          </span>
                          <StripButton onClick={() => setReplace(doc.id, null)}>Dismiss</StripButton>
                        </>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 truncate">Uploading <b className="font-medium">{upload.fileName}</b>…</span>
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-indigo-400 transition-[width] duration-200"
                              style={{ width: `${Math.round(upload.progress * 100)}%` }}
                            />
                          </div>
                          <span className="w-9 text-right tabular-nums">{Math.round(upload.progress * 100)}%</span>
                        </>
                      )}
                    </ReplaceStrip>
                  ) : doc.replacement?.status === "processing" ? (
                    <ReplaceStrip tone="busy">
                      <span className="size-3 shrink-0 animate-spin rounded-full border-[1.5px] border-cyan-300/30 border-t-cyan-300" />
                      <span className="flex-1">
                        Replacing with <b className="font-medium">{doc.replacement.fileName ?? "the new PDF"}</b>: reading &amp;
                        indexing… The current version stays searchable until it&apos;s ready.
                      </span>
                    </ReplaceStrip>
                  ) : doc.replacement?.status === "failed" ? (
                    <ReplaceStrip tone="error">
                      <span className="flex-1">
                        Couldn&apos;t replace with <b className="font-medium">{doc.replacement.fileName ?? "the new PDF"}</b>:{" "}
                        {doc.replacement.error ?? "processing failed."} The current version is unchanged.
                      </span>
                      <StripButton onClick={() => chooseReplacement(doc.id)}>Try another file</StripButton>
                      <StripButton onClick={() => dismissFailed(doc.id)} disabled={dismissing === doc.id}>
                        {dismissing === doc.id ? "…" : "Dismiss"}
                      </StripButton>
                    </ReplaceStrip>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
