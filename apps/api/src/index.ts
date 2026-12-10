import "dotenv/config";
import express from "express";
import helmet from "helmet";

const app = express();

app.use(helmet());                        
app.use(express.json({ limit: "100kb" })); 


app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API running on port ${port}`));
