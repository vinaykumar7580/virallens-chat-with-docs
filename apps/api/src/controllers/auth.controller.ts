import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createUser, findUserByEmail, findUserById } from "../models/user.model.js";
import { clearAuthCookie, setAuthCookie } from "../utils/token.js";

const credentialSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(255)),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

const bcryptRounds = 12;

export async function signup(req: Request, res: Response) {
  const parsed = credentialSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", fields: z.flattenError(parsed.error).fieldErrors });
    return;
  }
  const { email, password } = parsed.data;

  const passwordHash = await bcrypt.hash(password, bcryptRounds);

  try {
    const user = await createUser(email, passwordHash);
    setAuthCookie(res, user.id);
    res.status(201).json({ user });
  } catch (error) {
    
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }
    throw error; 
  }
}

export async function login(req: Request, res: Response) {
  const parsed = credentialSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email or password" });
    return;
  }
  const { email, password } = parsed.data;

  const user = await findUserByEmail(email);
  const passwordCheck = user ? await bcrypt.compare(password, user.password_hash) : false;


  if (!user || !passwordCheck) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  setAuthCookie(res, user.id);
  res.json({ user: { id: user.id, email: user.email } });
}

export function logout(_req: Request, res: Response) {
  clearAuthCookie(res);
  res.json({ ok: true });
}

export async function me(req: Request, res: Response) {
  const user = await findUserById(req.userId!);
  if (!user) {
    clearAuthCookie(res);
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  res.json({ user });
}
