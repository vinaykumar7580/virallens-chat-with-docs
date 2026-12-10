import express from "express";
import helmet from "helmet";
import { pool } from "./db/pool.js";
import { env } from "./env.js";

const app = express();

app.use(helmet());                        
app.use(express.json({ limit: "100kb" })); 


app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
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
