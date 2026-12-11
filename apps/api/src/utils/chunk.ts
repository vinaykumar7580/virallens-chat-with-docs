export type Chunk = { page: number; content: string };


const TARGET_CHARS = 1200;

const OVERLAP_CHARS = 200;


function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

function hardSplit(sentence: string): string[] {
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > TARGET_CHARS) {
    const space = rest.lastIndexOf(" ", TARGET_CHARS);
    const cut = space > TARGET_CHARS / 2 ? space : TARGET_CHARS;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

function overlapSentences(sentences: string[]): string[] {
  const kept: string[] = [];
  let length = 0;
  for (let i = sentences.length - 1; i >= 0; i--) {
    length += sentences[i]!.length + 1;
    if (length > OVERLAP_CHARS) break;
    kept.unshift(sentences[i]!);
  }
  return kept;
}

export function chunkPages(pages: string[]): Chunk[] {
  const chunks: Chunk[] = [];

  pages.forEach((pageText, index) => {
    const page = index + 1;
    const sentences = splitSentences(pageText).flatMap((s) => (s.length > TARGET_CHARS ? hardSplit(s) : [s]));
    let current: string[] = [];
    let length = 0;
    let hasNewText = false;

    for (const sentence of sentences) {
      if (hasNewText && length + sentence.length + 1 > TARGET_CHARS) {
        chunks.push({ page, content: current.join(" ") });
        current = overlapSentences(current);
        length = current.reduce((sum, s) => sum + s.length + 1, 0);
        hasNewText = false;
      }
      current.push(sentence);
      length += sentence.length + 1;
      hasNewText = true;
    }
    if (hasNewText) chunks.push({ page, content: current.join(" ") });
  });

  return chunks;
}
