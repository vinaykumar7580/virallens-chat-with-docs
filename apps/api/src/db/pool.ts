import mysql from "mysql2/promise";
import { env } from "../env.js";

export const connectionOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
};

export const pool = mysql.createPool({
  ...connectionOptions,
  database: env.DB_NAME,
  connectionLimit: 5,
  // TiDB Cloud closes connections that sit idle, and reusing one of those fails
  // with ECONNRESET. Close idle connections ourselves first. mysql2 only runs
  // this cleanup when maxIdle is lower than connectionLimit.
  maxIdle: 2,
  idleTimeout: 30_000, // close a connection after 30 s unused
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
});
