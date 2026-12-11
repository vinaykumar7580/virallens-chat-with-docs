import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { env } from "../env.js";
import { connectionOptions, pool } from "./pool.js";

const sql = await readFile(new URL("../../schema.sql", import.meta.url), "utf8");
const statements = sql
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

const db = await mysql.createConnection(connectionOptions);

try {
  await db.query(`CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\``);
  await db.query(`USE \`${env.DB_NAME}\``);

  for (const statement of statements) {
    await db.query(statement);
  }

  const [tables] = await db.query("SHOW TABLES");
  console.log("Tables ready:", tables);
} finally {
  await db.end();
  await pool.end();
}
