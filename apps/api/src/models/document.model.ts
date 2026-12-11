import { randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db/pool.js";

export type VersionStatus = "processing" | "ready" | "failed";

export type Replacement = { fileName: string | null; status: VersionStatus; error: string | null };

export type DocumentSummary = {
  id: string;
  name: string;
  createdAt: Date;
  versionId: string | null;
  status: VersionStatus | null;
  error: string | null;
  pageCount: number | null;
  replacement: Replacement | null;
};

type SummaryRow = Omit<DocumentSummary, "replacement"> & {
  replacementFileName: string | null;
  replacementStatus: VersionStatus | null;
  replacementError: string | null;
} & RowDataPacket;


function selectSummaries(where: string) {
  return `
    SELECT d.id, d.name, d.created_at AS createdAt,
           v.id AS versionId, v.status, v.error, v.page_count AS pageCount,
           r.file_name AS replacementFileName, r.status AS replacementStatus, r.error AS replacementError
    FROM (
      SELECT d.id, d.user_id, d.name, d.created_at, d.active_version_id,
             (SELECT latest.id FROM document_versions latest
               WHERE latest.document_id = d.id AND latest.user_id = d.user_id
               ORDER BY latest.created_at DESC, latest.id = d.active_version_id
               LIMIT 1) AS latest_version_id
      FROM documents d
      WHERE ${where}
    ) d
    LEFT JOIN document_versions v
      ON v.id = COALESCE(d.active_version_id, d.latest_version_id) AND v.user_id = d.user_id
    LEFT JOIN document_versions r
      ON r.id = d.latest_version_id AND r.user_id = d.user_id
     AND d.active_version_id IS NOT NULL AND r.id <> d.active_version_id
    ORDER BY d.created_at DESC
  `;
}

function toSummary({ replacementFileName, replacementStatus, replacementError, ...row }: SummaryRow): DocumentSummary {
  return {
    ...row,
    replacement: replacementStatus
      ? { fileName: replacementFileName, status: replacementStatus, error: replacementError }
      : null,
  };
}

export async function listDocuments(userId: string): Promise<DocumentSummary[]> {
  const [rows] = await pool.query<SummaryRow[]>(selectSummaries("d.user_id = ?"), [userId]);
  return rows.map(toSummary);
}

export async function findDocument(userId: string, documentId: string): Promise<DocumentSummary | null> {
  const [rows] = await pool.query<SummaryRow[]>(selectSummaries("d.user_id = ? AND d.id = ?"), [userId, documentId]);
  return rows[0] ? toSummary(rows[0]) : null;
}

export async function createDocument(userId: string, name: string) {
  const documentId = randomUUID();
  const versionId = randomUUID();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("INSERT INTO documents (id, user_id, name) VALUES (?, ?, ?)", [documentId, userId, name]);
    await connection.execute(
      "INSERT INTO document_versions (id, document_id, user_id, file_name) VALUES (?, ?, ?, ?)",
      [versionId, documentId, userId, name],
    );
    await connection.commit();
    return { documentId, versionId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

const ROWS_PER_INSERT = 50;

type Ids = { userId: string; documentId: string; versionId: string };
type Connection = Awaited<ReturnType<typeof pool.getConnection>>;
export type EmbeddedChunk = { page: number; content: string; embedding: number[] };

async function insertInBatches(connection: Connection, sql: string, rows: unknown[][]) {
  for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
    await connection.query(sql, [rows.slice(start, start + ROWS_PER_INSERT)]);
  }
}

function insertChunks(connection: Connection, { userId, documentId, versionId }: Ids, chunks: EmbeddedChunk[]) {
  return insertInBatches(
    connection,
    "INSERT INTO chunks (user_id, document_id, version_id, page, content, embedding) VALUES ?",
    chunks.map((c) => [userId, documentId, versionId, c.page, c.content, JSON.stringify(c.embedding)]),
  );
}

async function inTransaction(work: (connection: Connection) => Promise<void>) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await work(connection);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function saveVersionContent(ids: Ids, pages: string[], chunks: EmbeddedChunk[]): Promise<void> {
  const { userId, documentId, versionId } = ids;
  await inTransaction(async (connection) => {
    await insertInBatches(
      connection,
      "INSERT INTO document_pages (version_id, document_id, user_id, page, content) VALUES ?",
      pages.map((content, i) => [versionId, documentId, userId, i + 1, content]),
    );
    await insertChunks(connection, ids, chunks);
    await connection.execute(
      "UPDATE document_versions SET status = 'ready', page_count = ?, error = NULL WHERE id = ? AND user_id = ?",
      [pages.length, versionId, userId],
    );

    await connection.execute(
      `UPDATE documents d
       JOIN document_versions v ON v.id = ? AND v.document_id = d.id AND v.user_id = d.user_id
       SET d.active_version_id = v.id, d.name = COALESCE(v.file_name, d.name)
       WHERE d.id = ? AND d.user_id = ?`,
      [versionId, documentId, userId],
    );
    await connection.execute(
      "DELETE FROM document_versions WHERE document_id = ? AND user_id = ? AND id <> ?",
      [documentId, userId, versionId],
    );
  });
}

export type NewVersionResult = { ok: true; versionId: string } | { ok: false; reason: "not_found" | "busy" };


export async function createReplacementVersion(
  userId: string,
  documentId: string,
  fileName: string,
): Promise<NewVersionResult> {
  const versionId = randomUUID();
  let result: NewVersionResult = { ok: true, versionId };

  await inTransaction(async (connection) => {
    const [docs] = await connection.query<RowDataPacket[]>(
      "SELECT id FROM documents WHERE id = ? AND user_id = ? FOR UPDATE",
      [documentId, userId],
    );
    if (docs.length === 0) {
      result = { ok: false, reason: "not_found" };
      return;
    }
    const [busy] = await connection.query<RowDataPacket[]>(
      "SELECT 1 FROM document_versions WHERE document_id = ? AND user_id = ? AND status = 'processing' LIMIT 1",
      [documentId, userId],
    );
    if (busy.length > 0) {
      result = { ok: false, reason: "busy" };
      return;
    }

    await connection.execute(
      `DELETE v FROM document_versions v
       JOIN documents d ON d.id = v.document_id AND d.user_id = v.user_id
       WHERE v.document_id = ? AND v.user_id = ? AND v.status = 'failed'
         AND (d.active_version_id IS NULL OR v.id <> d.active_version_id)`,
      [documentId, userId],
    );
    await connection.execute(
      "INSERT INTO document_versions (id, document_id, user_id, file_name) VALUES (?, ?, ?, ?)",
      [versionId, documentId, userId, fileName],
    );
  });
  return result;
}

export async function dismissFailedReplacement(userId: string, documentId: string): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    `DELETE v FROM document_versions v
     JOIN documents d ON d.id = v.document_id AND d.user_id = v.user_id
     WHERE v.document_id = ? AND v.user_id = ? AND v.status = 'failed'
       AND d.active_version_id IS NOT NULL AND v.id <> d.active_version_id`,
    [documentId, userId],
  );
  return result.affectedRows > 0;
}


export async function findVersionsToEmbed(all = false): Promise<(Ids & { name: string })[]> {
  const [rows] = await pool.query<(Ids & { name: string } & RowDataPacket)[]>(
    `SELECT v.user_id AS userId, v.document_id AS documentId, v.id AS versionId, d.name
     FROM document_versions v
     JOIN documents d ON d.id = v.document_id AND d.user_id = v.user_id
     WHERE v.status = 'ready'
       ${all ? "" : "AND NOT EXISTS (SELECT 1 FROM chunks c WHERE c.version_id = v.id)"}`,
  );
  return rows;
}

export async function getPages(userId: string, versionId: string): Promise<string[]> {
  const [rows] = await pool.query<({ content: string } & RowDataPacket)[]>(
    "SELECT content FROM document_pages WHERE user_id = ? AND version_id = ? ORDER BY page",
    [userId, versionId],
  );
  return rows.map((r) => r.content);
}

export async function saveChunks(ids: Ids, chunks: EmbeddedChunk[]): Promise<void> {
  await inTransaction(async (connection) => {
    await connection.execute("DELETE FROM chunks WHERE version_id = ? AND user_id = ?", [ids.versionId, ids.userId]);
    await insertChunks(connection, ids, chunks);
  });
}

export async function markVersionFailed(userId: string, versionId: string, message: string): Promise<void> {
  await pool.execute(
    "UPDATE document_versions SET status = 'failed', error = ? WHERE id = ? AND user_id = ?",
    [message.slice(0, 500), versionId, userId],
  );
}

export async function failInterruptedVersions(): Promise<number> {
  const [result] = await pool.execute<ResultSetHeader>(
    "UPDATE document_versions SET status = 'failed', error = 'Processing was interrupted. Please upload the file again.' WHERE status = 'processing'",
  );
  return result.affectedRows;
}

export async function deleteDocument(userId: string, documentId: string): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    "DELETE FROM documents WHERE id = ? AND user_id = ?",
    [documentId, userId],
  );
  return result.affectedRows > 0;
}
