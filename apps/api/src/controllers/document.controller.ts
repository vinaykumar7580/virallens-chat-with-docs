import type { Request, Response } from "express";
import {
  createDocument,
  createReplacementVersion,
  deleteDocument,
  dismissFailedReplacement,
  findDocument,
  listDocuments,
  markVersionFailed,
  saveVersionContent,
} from "../models/document.model.js";
import { chunkPages } from "../utils/chunk.js";
import { embedDocumentChunks, EmbeddingError } from "../utils/embeddings.js";
import { extractPages, looksLikePdf, PdfError } from "../utils/pdf.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanFileName(originalName: string): string {
  const utf8 = Buffer.from(originalName, "latin1").toString("utf8");
  const name = (utf8.includes("�") ? originalName : utf8)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/^.*[\\/]/, "") 
    .trim();
  return (name || "Untitled.pdf").slice(0, 255);
}

type Ids = { userId: string; documentId: string; versionId: string };


async function processVersion(ids: Ids, name: string, file: Buffer) {
  try {
    const pages = await extractPages(file);
    const chunks = chunkPages(pages);
    const title = name.replace(/\.pdf$/i, "");
    const vectors = await embedDocumentChunks(title, chunks.map((c) => c.content));
    await saveVersionContent(
      ids,
      pages,
      chunks.map((chunk, i) => ({ ...chunk, embedding: vectors[i]! })),
    );
  } catch (error) {
    if ((error as { code?: string }).code === "ER_NO_REFERENCED_ROW_2") return;

    const known = error instanceof PdfError || error instanceof EmbeddingError;
    const message = known ? error.message : "Something went wrong while reading this PDF. Please try again.";
    if (!known) console.error("PDF processing failed:", error);
    try {
      await markVersionFailed(ids.userId, ids.versionId, message);
    } catch (markError) {
      console.error("Couldn't mark version as failed:", markError);
    }
  }
}

function uploadedPdf(req: Request, res: Response): Express.Multer.File | null {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Choose a PDF to upload, in a form field named "file".' });
    return null;
  }
  if (!looksLikePdf(file.buffer)) {
    res.status(415).json({ error: "This file isn't a real PDF." });
    return null;
  }
  return file;
}

export async function upload(req: Request, res: Response) {
  const file = uploadedPdf(req, res);
  if (!file) return;

  const userId = req.userId!;
  const name = cleanFileName(file.originalname);
  const { documentId, versionId } = await createDocument(userId, name);

  
  void processVersion({ userId, documentId, versionId }, name, file.buffer);

  res.status(202).json({ document: await findDocument(userId, documentId) });
}

export async function list(req: Request, res: Response) {
  res.json({ documents: await listDocuments(req.userId!) });
}

export async function show(req: Request, res: Response) {
  const id = String(req.params.id);
  const document = UUID.test(id) ? await findDocument(req.userId!, id) : null;
  if (!document) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  res.json({ document });
}

export async function remove(req: Request, res: Response) {
  const id = String(req.params.id);
  const deleted = UUID.test(id) && (await deleteDocument(req.userId!, id));
  if (!deleted) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  res.status(204).end();
}

export async function replace(req: Request, res: Response) {
  const id = String(req.params.id);
  if (!UUID.test(id)) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const file = uploadedPdf(req, res);
  if (!file) return;

  const userId = req.userId!;
  const name = cleanFileName(file.originalname);
  const result = await createReplacementVersion(userId, id, name);
  if (!result.ok) {
    if (result.reason === "not_found") res.status(404).json({ error: "Document not found" });
    else res.status(409).json({ error: "This document is still being processed. Wait until it's done, then try again." });
    return;
  }

  void processVersion({ userId, documentId: id, versionId: result.versionId }, name, file.buffer);

  res.status(202).json({ document: await findDocument(userId, id) });
}

export async function dismissReplacement(req: Request, res: Response) {
  const id = String(req.params.id);
  const dismissed = UUID.test(id) && (await dismissFailedReplacement(req.userId!, id));
  if (!dismissed) {
    res.status(404).json({ error: "No failed replacement to dismiss" });
    return;
  }
  res.status(204).end();
}
