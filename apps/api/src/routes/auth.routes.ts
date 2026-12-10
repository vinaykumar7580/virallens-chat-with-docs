import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { login, logout, me, signup } from "../controllers/auth.controller.js";
import { checkAuth } from "../middleware/requireAuth.js";

// 20 signup/login requests every 15 minutes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, try again later" },
});

export const authRouter = Router();

authRouter.post("/signup", authLimiter, signup);
authRouter.post("/login", authLimiter, login);
authRouter.post("/logout", logout);
authRouter.get("/me", checkAuth, me);
