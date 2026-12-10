import type { NextFunction, Request, Response } from "express";
import { cookieName, verifyToken } from "../utils/token.js";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function checkAuth(req: Request, res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[cookieName];
  const userId = typeof token === "string" ? verifyToken(token) : null;

  if (!userId) {
    res.status(401).json({ error: "Login Failed" });
    return;
  }

  req.userId = userId;
  next();
}
