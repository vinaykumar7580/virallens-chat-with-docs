import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { ask } from "../controllers/chat.controller.js";
import { checkAuth } from "../middleware/requireAuth.js";

const chatLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => req.userId!,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "You're asking questions too quickly. Please wait a few minutes." },
});

export const chatRouter = Router();

chatRouter.use(checkAuth);

chatRouter.post("/", chatLimiter, ask);
