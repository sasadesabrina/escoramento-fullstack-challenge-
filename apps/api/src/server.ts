import http from "node:http";
import { createApp } from "./app";
import { getEnvironment } from "./config/env";
import { connectDatabase, disconnectDatabase } from "./infra/database/mongoose";

async function start(): Promise<void> {
  const environment = getEnvironment();
  await connectDatabase(environment.MONGODB_URI);

  const app = createApp(environment.CORS_ORIGIN);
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
