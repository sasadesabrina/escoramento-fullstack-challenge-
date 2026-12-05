import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { isDatabaseConnected } from "./infra/database/mongoose";
import { errorMiddleware } from "./shared/errors/error-middleware";

export function createApp(corsOrigin: string): express.Express {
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

  app.use((_request: Request, _response: Response, next: NextFunction) => {
    next();
  });
  app.use(errorMiddleware);

  return app;
}
