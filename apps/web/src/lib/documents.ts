
export const MAX_UPLOAD_MB = 10;

export type DocumentStatus = "processing" | "ready" | "failed";

export type Replacement = { fileName: string | null; status: DocumentStatus; error: string | null };

export type DocumentSummary = {
  id: string;
  name: string;
  createdAt: string;
  versionId: string | null;
  status: DocumentStatus | null;
  error: string | null;
  pageCount: number | null;
  replacement: Replacement | null;
};

export class UnauthorizedError extends Error {}

const NETWORK_ERROR = "Can't reach the server. Check your connection and try again.";

export function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

export function checkFile(file: File): string | null {
  if (!isPdf(file)) return "Only PDF files can be uploaded.";
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `PDFs must be ${MAX_UPLOAD_MB} MB or smaller.`;
  if (file.size === 0) return "This file is empty.";
  return null;
}

export async function listDocuments(): Promise<DocumentSummary[]> {
  let res: Response;
  try {
    res = await fetch("/api/documents", { cache: "no-store" });
  } catch {
    throw new Error(NETWORK_ERROR);
  }
  if (res.status === 401) throw new UnauthorizedError();
  const body = (await res.json().catch(() => null)) as { documents?: DocumentSummary[] } | null;
  if (!res.ok || !body?.documents) throw new Error("Couldn't load your documents. Please try again.");
  return body.documents;
}

export type UploadResult =
  | { ok: true; document: DocumentSummary }
  | { ok: false; message: string; unauthorized?: boolean };

function sendPdf(url: string, file: File, onProgress: (fraction: number) => void): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      const body = xhr.response as { document?: DocumentSummary; error?: string } | null;
      if (xhr.status === 202 && body?.document) resolve({ ok: true, document: body.document });
      else if (xhr.status === 401) resolve({ ok: false, unauthorized: true, message: "Your session expired. Please log in again." });
      else resolve({ ok: false, message: body?.error ?? "Upload failed. Please try again." });
    };
    xhr.onerror = () => resolve({ ok: false, message: NETWORK_ERROR });

    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

export function uploadDocument(file: File, onProgress: (fraction: number) => void): Promise<UploadResult> {
  return sendPdf("/api/documents", file, onProgress);
}

export function replaceDocument(id: string, file: File, onProgress: (fraction: number) => void): Promise<UploadResult> {
  return sendPdf(`/api/documents/${encodeURIComponent(id)}/versions`, file, onProgress);
}

export async function dismissReplacement(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/documents/${encodeURIComponent(id)}/replacement`, { method: "DELETE" });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

export async function deleteDocument(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
    return res.ok || res.status === 404; 
  } catch {
    return false;
  }
}
