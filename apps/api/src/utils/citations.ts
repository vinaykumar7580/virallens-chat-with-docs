
const MIN_QUOTE_CHARS = 12;
const MAX_QUOTE_CHARS = 800;
const MAX_ELLIPSIS_GAP = 400; 

const SINGLE_QUOTES = /[‘’‚‛′`´]/;
const DOUBLE_QUOTES = /[“”„‟″«»]/;
const DASHES = /[‐-―−﹘﹣－]/;
const INVISIBLE = /[­​-‍⁠﻿]/;

type Normalized = { text: string; map: number[] }; 


type Options = { joinHyphens: boolean; noSpaces: boolean };

const AS_WRITTEN: Options = { joinHyphens: false, noSpaces: false };
const PAGE_VARIANTS: Options[] = [AS_WRITTEN, { joinHyphens: true, noSpaces: false }, { joinHyphens: true, noSpaces: true }];

function normalize(original: string, { joinHyphens, noSpaces }: Options): Normalized {
  let text = "";
  const map: number[] = [];

  for (let i = 0; i < original.length; i++) {
    let ch = original[i]!;

    if (joinHyphens && ch === "-" && /\p{L}/u.test(original[i - 1] ?? "")) {
      const rest = /^[ \t]*\n\s*(?=\p{Ll})/u.exec(original.slice(i + 1));
      if (rest) {
        i += rest[0].length;
        continue;
      }
    }

    if (INVISIBLE.test(ch)) continue;
    if (/\s/.test(ch)) {
      if (!noSpaces && text.length > 0 && !text.endsWith(" ")) {
        text += " ";
        map.push(i);
      }
      continue;
    }
    if (SINGLE_QUOTES.test(ch)) ch = "'";
    else if (DOUBLE_QUOTES.test(ch)) ch = '"';
    else if (DASHES.test(ch)) ch = "-";

    for (const out of ch.normalize("NFKC").toLowerCase()) {
      text += out;
      map.push(i);
    }
  }
  return { text: text.trimEnd(), map };
}


function trimQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^["'‘’“”«»]+|["'‘’“”«»]+$/g, "")
    .replace(/^(?:\.{3}|…)\s*|\s*(?:\.{3}|…)$/g, "")
    .replace(/[\s,;:]+$/, "")
    .trim();
}

function findIn(page: Normalized, original: string, parts: string[], options: Options): string | null {
  const pieces: string[] = [];
  let from = 0;
  let previousEnd = -1;

  for (const part of parts) {
    const needle = normalize(part, options).text;
    if (!needle) return null;
    const at = page.text.indexOf(needle, from);
    if (at < 0) return null;
    if (previousEnd >= 0 && at - previousEnd > MAX_ELLIPSIS_GAP) return null;

    const start = page.map[at]!;
    const end = page.map[at + needle.length - 1]! + 1;
    pieces.push(original.slice(start, end).replace(/\s+/g, " "));
    from = previousEnd = at + needle.length;
  }
  return pieces.join(" … ");
}

export function findQuote(quote: string, pageText: string): string | null {
  const cleaned = trimQuote(quote);
  const length = normalize(cleaned, AS_WRITTEN).text.length;
  if (length < MIN_QUOTE_CHARS || length > MAX_QUOTE_CHARS) return null;

  const parts = cleaned.split(/\s*(?:\.{3}|…)\s*/).filter(Boolean);

  for (const options of PAGE_VARIANTS) {
    const found = findIn(normalize(pageText, options), pageText, parts, options);
    if (found) return found;
  }
  return null;
}


export function renumberMarkers(answer: string, newNumber: Map<number, number>): string {
  return answer
    .replace(/\s*\[(\d+(?:\s*,\s*\d+)*)\]/g, (_match, list: string) => {
      const numbers = [...new Set(list.split(",").map((n) => newNumber.get(Number(n.trim()))))]
        .filter((n): n is number => n !== undefined)
        .sort((a, b) => a - b);
      return numbers.length ? ` ${numbers.map((n) => `[${n}]`).join("")}` : "";
    })
    .replace(/ +([.,;:!?])/g, "$1")
    .trim();
}

const NUMBER_CELL = /^[-+(]?[$€£¥]?[-+]?\d[\d,.]*%?\)?$|^[-–—]$/;

export function looksLikeTableRow(quote: string): boolean {
  const cells = quote.split(/\s+/).filter(Boolean);
  const numeric = cells.filter((c) => NUMBER_CELL.test(c)).length;
  return numeric >= 3 && numeric / cells.length >= 0.6;
}
