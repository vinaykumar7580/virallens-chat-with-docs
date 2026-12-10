

export type AuthUser = { id: string; email: string };
export type AuthMode = "login" | "signup";

type FieldErrors = Partial<Record<"email" | "password", string>>;

export type AuthResult =
  | { ok: true; user: AuthUser }
  | { ok: false; message: string; fields?: FieldErrors };

type ApiBody = {
  user?: AuthUser;
  error?: string;
  fields?: Partial<Record<"email" | "password", string[]>>;
};

async function readJson(res: Response): Promise<ApiBody | null> {
  try {
    return (await res.json()) as ApiBody;
  } catch {
    return null; 
  }
}

export async function submitAuth(
  mode: AuthMode,
  credentials: { email: string; password: string },
): Promise<AuthResult> {
  let res: Response;
  try {
    res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });
  } catch {
    return { ok: false, message: "Can't reach the server. Check your connection and try again." };
  }

  const data = await readJson(res);

  if (res.ok && data?.user) return { ok: true, user: data.user };

  if (res.status === 429) {
    return { ok: false, message: "Too many attempts. Please wait a few minutes and try again." };
  }

  const fields: FieldErrors | undefined = data?.fields
    ? { email: data.fields.email?.[0], password: data.fields.password?.[0] }
    : undefined;

  return {
    ok: false,
    message: data?.error ?? "Something went wrong. Please try again.",
    fields,
  };
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (!res.ok) return null;
    return (await readJson(res))?.user ?? null;
  } catch {
    return null;
  }
}


export async function logout(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}
