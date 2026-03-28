import twilio from "twilio";
import { env } from "../config/env.js";

const isSidValid = env.TWILIO_SID && env.TWILIO_SID.startsWith('AC');
const client = (isSidValid && env.TWILIO_AUTH_TOKEN) ? twilio(env.TWILIO_SID, env.TWILIO_AUTH_TOKEN) : null;

/**
 * Envoie un code de vérification à 6 chiffres par SMS via Twilio
 * @param {string} to - Numéro de téléphone au format international (ex: +237...)
 * @param {string} code - Le code à 6 chiffres
 */
export async function envoyerSMSVerification(to, code) {
  if (!client || !env.TWILIO_NUMBER) {
    console.log(`[SIMULATION SMS] Vers ${to} | CODE: ${code} (Twilio non configuré ou SID invalide)`);
    return;
  }

  try {
    const message = await client.messages.create({
      body: `Votre code de validation EVENTIK est : ${code}. Il expire dans 30 minutes.`,
      from: env.TWILIO_NUMBER,
      to: to
    });

    console.log("✅ SMS Envoyé via Twilio SID:", message.sid);
    return message;
  } catch (error) {
    console.error("❌ Erreur Twilio SMS:", error);
    throw new Error("Impossible d'envoyer le SMS de validation.");
  }
}
