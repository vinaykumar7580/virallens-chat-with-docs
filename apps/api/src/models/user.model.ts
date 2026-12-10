import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db/pool.js";

export type User = {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
};

export type PublicUser = Pick<User, "id" | "email">;

type UserRow = User & RowDataPacket;

export async function findUserByEmail(email: string): Promise<User | null> {
  const [rows] = await pool.execute<UserRow[]>(
    "SELECT id, email, password_hash, created_at FROM users WHERE email = ? LIMIT 1",
    [email],
  );
  return rows[0] ?? null;
}

export async function findUserById(id: string): Promise<PublicUser | null> {
  const [rows] = await pool.execute<UserRow[]>(
    "SELECT id, email FROM users WHERE id = ? LIMIT 1",
    [id],
  );
  const row = rows[0];
  return row ? { id: row.id, email: row.email } : null;
}

export async function createUser(email: string, passwordHash: string): Promise<PublicUser> {
  const id = randomUUID();
  await pool.execute(
    "INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)",
    [id, email, passwordHash],
  );
  return { id, email };
}
