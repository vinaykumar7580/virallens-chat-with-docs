import type { Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../env.js";


export const cookieName="token";
const expireSeconds = 1*24*60*60;

export function signToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: userId,
    algorithm: "HS256",
    expiresIn: expireSeconds,
  });
}


export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

const cookieOptions = {
  httpOnly: true, 
  secure: env.NODE_ENV === "production", 
  sameSite: "lax" as const, 
  path: "/",
};

export function setAuthCookie(res: Response, userId: string): void {
  res.cookie(cookieName, signToken(userId), {
    ...cookieOptions,
    maxAge: expireSeconds * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(cookieName, cookieOptions);
}
