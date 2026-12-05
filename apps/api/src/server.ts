import http from "node:http";
import { createApp } from "./app";
import { getEnvironment } from "./config/env";
import { connectDatabase, disconnectDatabase } from "./infra/database/mongoose";
import { S3FileStorage } from "./infra/storage/s3-file-storage";
import { MongooseRequestStore } from "./modules/requests/mongoose-request-store";

async function start(): Promise<void> {
  const environment = getEnvironment();
  await connectDatabase(environment.MONGODB_URI);

  const storage = new S3FileStorage({
    endpoint: environment.S3_ENDPOINT,
    publicEndpoint: environment.S3_PUBLIC_ENDPOINT,
    region: environment.S3_REGION,
    bucket: environment.S3_BUCKET,
    accessKeyId: environment.S3_ACCESS_KEY_ID,
    secretAccessKey: environment.S3_SECRET_ACCESS_KEY,
    forcePathStyle: environment.S3_FORCE_PATH_STYLE
  });

  const app = createApp(environment.CORS_ORIGIN, {
    adminApiKey: environment.ADMIN_API_KEY,
    requests: {
      storage,
      requestStore: new MongooseRequestStore()
    }
  });
  const server = http.createServer(app);

  server.listen(environment.PORT, () => {
    process.stdout.write(`API listening on port ${environment.PORT}\n`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    process.stdout.write(`${signal} received, shutting down\n`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

start().catch((error: unknown) => {
  process.stderr.write("Failed to start API\n");
  if (error instanceof Error) {
    process.stderr.write(`${error.message}\n`);
  }
  process.exit(1);
});
