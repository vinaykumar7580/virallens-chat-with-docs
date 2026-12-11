export const MAX_QUESTION_CHARS = 1000;

export type Citation = {
  n: number;
  documentId: string;
  documentName: string;
  page: number;
  quote: string; 
  fromTable: boolean; 
};

export type ChatAnswer = {
  answer: string;
  grounded: boolean; 
  citations: Citation[];
  unverified: number; 
};

export type AskResult =
  | { ok: true; reply: ChatAnswer }
  | { ok: false; message: string; unauthorized?: boolean };

export async function askQuestion(question: string, documentIds?: string[]): Promise<AskResult> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, documentIds }),
    });
  } catch {
    return { ok: false, message: "Can't reach the server. Check your connection and try again." };
  }

  if (res.status === 401) return { ok: false, unauthorized: true, message: "Your session expired. Please log in again." };

  const body = (await res.json().catch(() => null)) as (Partial<ChatAnswer> & { error?: string }) | null;
  if (!res.ok || typeof body?.answer !== "string") {
    return { ok: false, message: body?.error ?? "Couldn't get an answer. Please try again." };
  }
  return {
    ok: true,
    reply: {
      answer: body.answer,
      grounded: Boolean(body.grounded),
      citations: (body.citations ?? []).map((c) => ({ ...c, fromTable: Boolean(c.fromTable) })),
      unverified: body.unverified ?? 0,
    },
  };
}

export function splitMarkers(answer: string): (string | number)[] {
  return answer.split(/\[(\d+)\]/).map((part, i) => (i % 2 === 1 ? Number(part) : part)).filter((p) => p !== "");
}
