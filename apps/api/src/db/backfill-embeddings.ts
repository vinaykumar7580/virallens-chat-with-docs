// Embeds ready documents that have no chunks yet.
// With --all, rebuilds the chunks of every ready document (e.g. after the chunker changes).
import { findVersionsToEmbed, getPages, saveChunks } from "../models/document.model.js";
import { chunkPages } from "../utils/chunk.js";
import { embedDocumentChunks, embeddingsConfigured } from "../utils/embeddings.js";
import { pool } from "./pool.js";

try {
  if (!embeddingsConfigured) throw new Error("GEMINI_API_KEY is missing in apps/api/.env");

  const all = process.argv.includes("--all");
  const versions = await findVersionsToEmbed(all);
  console.log(`${versions.length} document(s) ${all ? "to re-chunk and re-embed" : "need embeddings"}`);

  let failed = 0;
  for (const version of versions) {
    try {
      const chunks = chunkPages(await getPages(version.userId, version.versionId));
      const vectors = await embedDocumentChunks(version.name.replace(/\.pdf$/i, ""), chunks.map((c) => c.content));
      await saveChunks(version, chunks.map((chunk, i) => ({ ...chunk, embedding: vectors[i]! })));
      console.log(`  ✓ ${version.name}: ${chunks.length} chunk(s)`);
    } catch (error) {
      failed++;
      console.error(`  ✗ ${version.name}:`, (error as Error).message);
    }
  }
  if (failed > 0) process.exitCode = 1;
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
