import "dotenv/config";
import express from "express";
import helmet from "helmet";

const app = express();

app.use(helmet());                        // adds security headers
app.use(express.json({ limit: "100kb" })); // reads JSON requests

// Lets us, and later Render, check that the server is alive
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API running on port ${port}`));
