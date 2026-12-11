import type { RowDataPacket } from "mysql2";
import { pool } from "../db/pool.js";

export type Source = {
  documentId: string;
  versionId: string;
  documentName: string;
  page: number;
  content: string;
  distance: number;
};


export async function searchChunks(
  userId: string,
  queryVector: number[],
  limit: number,
  documentIds?: string[],
): Promise<Source[]> {
  const onlySome = documentIds && documentIds.length > 0;
  const [rows] = await pool.query<(Source & RowDataPacket)[]>(
    `SELECT c.document_id AS documentId, c.version_id AS versionId, d.name AS documentName,
            c.page, c.content, VEC_COSINE_DISTANCE(c.embedding, ?) AS distance
     FROM chunks c
     JOIN documents d
       ON d.id = c.document_id AND d.user_id = c.user_id AND d.active_version_id = c.version_id
     WHERE c.user_id = ? ${onlySome ? "AND c.document_id IN (?)" : ""}
     ORDER BY distance
     LIMIT ?`,
    onlySome
      ? [JSON.stringify(queryVector), userId, documentIds, limit]
      : [JSON.stringify(queryVector), userId, limit],
  );
  return rows.map((row) => ({ ...row, distance: Number(row.distance) }));
}

export const pageKey = (versionId: string, page: number) => `${versionId}:${page}`;

export async function getPageTexts(
  userId: string,
  pages: { versionId: string; page: number }[],
): Promise<Map<string, string>> {
  const texts = new Map<string, string>();
  if (pages.length === 0) return texts;

  const [rows] = await pool.query<({ versionId: string; page: number; content: string } & RowDataPacket)[]>(
    `SELECT version_id AS versionId, page, content
     FROM document_pages
     WHERE user_id = ? AND (version_id, page) IN (?)`,
    [userId, pages.map((p) => [p.versionId, p.page])],
  );
  for (const row of rows) texts.set(pageKey(row.versionId, row.page), row.content);
  return texts;
}
