import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { pool } from "./db/pool.js";
import { env } from "./env.js";
import { authRouter } from "./routes/auth.routes.js";

const app = express();

// Requests arrive through the Next.js proxy, so trust one proxy hop
// to get the real visitor IP for rate limiting
app.set("trust proxy", 1);

app.use(helmet());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());


app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/auth", authRouter);

// Catches errors thrown in any route, so the server answers instead of hanging
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong" });
});


app.listen(env.PORT, async (error) => {
  if (error) throw error; 

  try {
    await pool.query("SELECT 1");
    console.log("Database connected");
  } catch (err) {
    console.error("Database not connected:", err);
  }

  console.log(`API running on port ${env.PORT}`);
});
