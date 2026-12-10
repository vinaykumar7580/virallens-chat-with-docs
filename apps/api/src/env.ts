import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().default(4000),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_NAME: z.string().regex(/^[a-z0-9_]+$/).default("chat_with_docs"),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment variables:", z.flattenError(result.error).fieldErrors);
  process.exit(1);
}

export const env = result.data;