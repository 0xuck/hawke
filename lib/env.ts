import { z } from 'zod';

const EnvSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  ADMIN_PASSWORD: z.string().min(1),
  ADMIN_SESSION_SECRET: z.string().min(32),
});

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((i) => i.path.join('.'))
      .filter(Boolean)
      .join(', ');
    throw new Error(`Invalid environment: missing or empty ${fields}`);
  }
  return parsed.data;
}

let cached: Env | null = null;
function loadEnv(): Env {
  if (!cached) cached = parseEnv(process.env);
  return cached;
}

export const env = new Proxy({} as Env, {
  get(_target, prop: string) {
    return loadEnv()[prop as keyof Env];
  },
}) as Env;
