import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { isDatabaseConnected } from "./infra/database/mongoose";
import { errorMiddleware } from "./shared/errors/error-middleware";
import { handleMulterError } from "./middlewares/upload.middleware";
import { createRequestRouter, RequestRoutesDependencies } from "./modules/requests/request.routes";

export interface AppDependencies {
  requests: RequestRoutesDependencies;
}

export function createApp(corsOrigin: string, dependencies?: AppDependencies): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_request: Request, response: Response) => {
    const databaseConnected = isDatabaseConnected();
    if (!databaseConnected) {
      response.status(503).json({
        error: {
          code: "STORAGE_UNAVAILABLE",
          message: "Serviço indisponível",
          details: []
        }
      });
      return;
    }

    response.status(200).json({
      status: "ok",
      database: "connected"
    });
  });

  if (dependencies) {
    app.use(createRequestRouter(dependencies.requests));
  }

  app.use(handleMulterError);
  app.use(errorMiddleware);

  return app;
}
