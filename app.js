
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import rateLimit from "express-rate-limit";
import { authRoutes } from "./routes/auth.routes.js";
import { eventRoutes } from "./routes/events.routes.js";
import { ticketsRoutes } from "./routes/tickets.routes.js";
import { participantsRoutes } from "./routes/participants.routes.js";
import { dashboardRoutes } from "./routes/dashboard.routes.js";
import { promotionsRoutes } from "./routes/promotions.routes.js";
import { notificationsRoutes } from "./routes/notifications.routes.js";
import { walletRoutes } from "./routes/wallet.routes.js";

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  }));
  app.use(
    cors({
      origin: ["http://localhost:5173", "http://localhost:3000", "http://localhost:3001", "https://epiphytical-issac-unbashfully.ngrok-free.dev"],
      credentials: true
    })
  );
  app.use(morgan("dev"));
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));

  const limiter = rateLimit({ 
    windowMs: 15 * 60 * 1000, 
    max: 1000, 
    message: "Trop de requêtes, veuillez réessayer plus tard." 
  });
  app.use(limiter);

  // Servir les fichiers statiques AVANT les routes et la gestion d'erreur
  app.use('/uploads', express.static('uploads'));

  app.get("/", (req, res) => res.json({ status: "Eventik API Online" })); // Routes de l'API
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api", ticketsRoutes);
  app.use("/api/participants", participantsRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/promotions", promotionsRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/wallet", walletRoutes);

  app.use((req, res) => res.status(404).json({ message: "Route introuvable" }));
  return app;
}