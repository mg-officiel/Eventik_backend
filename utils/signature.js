import crypto from "crypto";
import { env } from "../config/env.js";

export function genererSignatureUnique(userId) {
  // Génère une signature unique pour le QR code de l'utilisateur
  return crypto
    .createHash("sha256")
    .update(`${userId}:${env.SIGN_SECRET}:${Date.now()}`)
    .digest("hex");
}
