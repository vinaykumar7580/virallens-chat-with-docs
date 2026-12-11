import mysql from "mysql2/promise";
import { env } from "../env.js";

export const connectionOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  timezone: "Z",
};

export const pool = mysql.createPool({
  ...connectionOptions,
  database: env.DB_NAME,
  connectionLimit: 5,
  maxIdle: 2,
  idleTimeout: 30_000, 
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
});
