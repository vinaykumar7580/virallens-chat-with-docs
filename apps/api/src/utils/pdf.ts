import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PAGES = 500;

export class PdfError extends Error {}

export function looksLikePdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function cleanText(text: string): string {
  return text
    .replace(/\u0000/g, "") 
    .replace(LONE_SURROGATE, "") 
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractPages(buffer: Buffer): Promise<string[]> {
  let pdf;
  try {
    pdf = await getDocumentProxy(Uint8Array.from(buffer));
  } catch (error) {
    if ((error as { name?: string }).name === "PasswordException") {
      throw new PdfError("This PDF is password-protected. Remove the password and upload it again.");
    }
    throw new PdfError("This file couldn't be opened as a PDF. It may be damaged.");
  }

  try {
    if (pdf.numPages > MAX_PAGES) {
      throw new PdfError(`PDFs can have at most ${MAX_PAGES} pages. This one has ${pdf.numPages}.`);
    }

    const { text } = await extractText(pdf, { mergePages: false });
    const pages = text.map(cleanText);

    if (pages.every((page) => page.length === 0)) {
      throw new PdfError("No text found. Scanned PDFs (pictures of pages) aren't supported yet.");
    }
    return pages;
  } finally {
    const doc = pdf as typeof pdf & { destroy?: () => Promise<void> };
    await (doc.destroy ? doc.destroy() : doc.cleanup());
  }
}
