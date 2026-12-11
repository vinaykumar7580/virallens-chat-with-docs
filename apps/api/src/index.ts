import cookieParser from "cookie-parser";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { pool } from "./db/pool.js";
import { env } from "./env.js";
import { failInterruptedVersions } from "./models/document.model.js";
import { embeddingsConfigured } from "./utils/embeddings.js";
import { authRouter } from "./routes/auth.routes.js";
import { documentRouter } from "./routes/document.routes.js";
import { chatRouter } from "./routes/chat.routes.js";

const app = express();

app.set("trust proxy", env.TRUST_PROXY);

app.use(helmet());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());


app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Deployment check: req.ip should be your own public IP. Off unless SHOW_CLIENT_IP=true.
if (env.SHOW_CLIENT_IP === "true") {
  app.get("/api/health/ip", (req, res) => {
    res.json({ ip: req.ip, forwardedFor: req.headers["x-forwarded-for"] ?? null, trustProxy: env.TRUST_PROXY });
  });
}

app.use("/api/auth", authRouter);
app.use("/api/documents", documentRouter);
app.use("/api/chat", chatRouter);

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong" });
});


app.listen(env.PORT, async (error) => {
  if (error) throw error; 

  try {
    await pool.query("SELECT 1");
    console.log("Database connected");

    const interrupted = await failInterruptedVersions();
    if (interrupted > 0) console.log(`Marked ${interrupted} interrupted upload(s) as failed`);
  } catch (err) {
    console.error("Database not connected:", err);
  }

  if (!embeddingsConfigured) {
    console.warn("GEMINI_API_KEY is not set: PDF uploads and chat will fail until it is added to apps/api/.env");
  }

  console.log(`API running on port ${env.PORT}`);
});
