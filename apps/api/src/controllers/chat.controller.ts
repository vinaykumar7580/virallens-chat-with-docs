import type { Request, Response } from "express";
import { z } from "zod";
import { getPageTexts, pageKey, searchChunks, type Source } from "../models/chat.model.js";
import { ChatError, generateAnswer } from "../utils/answer.js";
import { findQuote, looksLikeTableRow, renumberMarkers } from "../utils/citations.js";
import { embedQuery, EmbeddingError } from "../utils/embeddings.js";

const TOP_K = 8; 

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const askSchema = z.object({
  question: z.string().trim().min(1, "Type a question.").max(1000, "Questions can be up to 1000 characters."),
  documentIds: z.array(z.string().regex(UUID, "Invalid document selection.")).max(50, "Select up to 50 documents.").optional(),
});

export type Citation = {
  n: number;
  documentId: string;
  documentName: string;
  page: number;
  quote: string; 
  fromTable: boolean;
};

type ChatReply = {
  answer: string;
  grounded: boolean; 
  citations: Citation[];
  unverified: number; 
};

const NOT_VERIFIED =
  "I found passages that look related, but I couldn't confirm an exact quote that supports an answer, so I won't guess. Try asking more specifically.";

function locate(quote: string, cited: Source | undefined, sources: Source[], pages: Map<string, string>) {
  const candidates = cited ? [cited, ...sources.filter((s) => s !== cited)] : sources;
  const seen = new Set<string>();

  for (const source of candidates) {
    const key = pageKey(source.versionId, source.page);
    if (seen.has(key)) continue;
    seen.add(key);

    const text = pages.get(key);
    const exact = text ? findQuote(quote, text) : null;
    if (exact) return { source, exact };
  }
  return null;
}

export async function ask(req: Request, res: Response) {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid question." });
    return;
  }
  const { question, documentIds } = parsed.data;
  const userId = req.userId!;

  try {
    const sources = await searchChunks(userId, await embedQuery(question), TOP_K, documentIds);

    if (sources.length === 0) {
      const answer = documentIds?.length
        ? "The selected documents aren't ready to search yet."
        : "You don't have any documents ready to search yet. Upload a PDF first.";
      res.json({ answer, grounded: false, citations: [], unverified: 0 } satisfies ChatReply);
      return;
    }

    const reply = await generateAnswer(question, sources);
    const pages = await getPageTexts(userId, sources);

    const citations: Citation[] = [];
    const newNumber = new Map<number, number>();
    let unverified = 0;

    reply.citations.forEach((c, i) => {
      const found = locate(c.quote, sources[c.source - 1], sources, pages);
      if (!found) {
        unverified++;
        return;
      }
      const { source, exact } = found;
      const same = citations.find(
        (x) => x.documentId === source.documentId && x.page === source.page && x.quote === exact,
      );
      if (same) {
        newNumber.set(i + 1, same.n);
        return;
      }
      const n = citations.length + 1;
      citations.push({
        n,
        documentId: source.documentId,
        documentName: source.documentName,
        page: source.page,
        quote: exact,
        fromTable: looksLikeTableRow(exact),
      });
      newNumber.set(i + 1, n);
    });

    let result: ChatReply;
    if (!reply.found) {
      result = { answer: renumberMarkers(reply.answer, new Map()), grounded: false, citations: [], unverified: 0 };
    } else if (citations.length === 0) {
      result = { answer: NOT_VERIFIED, grounded: false, citations: [], unverified };
    } else {
      result = { answer: renumberMarkers(reply.answer, newNumber), grounded: true, citations, unverified };
    }
    res.json(result);
  } catch (error) {
    if (error instanceof EmbeddingError || error instanceof ChatError) {
      res.status(503).json({ error: error.message });
      return;
    }
    throw error;
  }
}
