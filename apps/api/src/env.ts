import "dotenv/config";
import { z } from "zod";

const schema = z.object({
    PORT: z.coerce.number().default(4000),
    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().default(4000),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_NAME: z.string().regex(/^[a-z0-9_]+$/).default("chat_with_docs"),
    NODE_ENV: z.string().default("development"),
    JWT_SECRET: z.string().min(32), 
    GEMINI_API_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()), // empty = not set
    EMBEDDING_MODEL: z.string().min(1).default("gemini-embedding-2"),
    CHAT_MODEL: z.string().min(1).default("gemini-3.5-flash"),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),
    SHOW_CLIENT_IP: z.enum(["true", "false"]).default("false"),
});

const result = schema.safeParse(process.env);

if (!result.success) {
    console.error("Invalid environment variables:", z.flattenError(result.error).fieldErrors);
    process.exit(1);
}

export const env = result.data;