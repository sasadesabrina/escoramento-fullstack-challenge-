import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

const environmentPaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "../../.env"),
  path.resolve(process.cwd(), "apps/api/.env")
];

// Load in file order without overriding variables already exported by the shell.
for (const environmentPath of environmentPaths) {
  dotenv.config({ path: environmentPath, override: false });
}

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  CORS_ORIGIN: z.string().min(1),
  MONGODB_URI: z.string().url(),
  ADMIN_API_KEY: z.string().min(1),
  S3_ENDPOINT: z.string().url(),
  S3_PUBLIC_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).transform((value) => value === "true"),
  NEXT_PUBLIC_API_URL: z.string().url()
});

export type Environment = z.infer<typeof envSchema>;

let cachedEnvironment: Environment | undefined;

export function getEnvironment(): Environment {
  if (cachedEnvironment) {
    return cachedEnvironment;
  }

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const missingFields = result.error.issues
      .map((issue) => issue.path.join("."))
      .filter((field, index, fields) => fields.indexOf(field) === index)
      .join(", ");
    throw new Error(`Invalid environment configuration: ${missingFields}`);
  }

  cachedEnvironment = result.data;
  return cachedEnvironment;
}
