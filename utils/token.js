import crypto from "crypto";

export function genererTokenVerification() {
  const token = crypto.randomBytes(32).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function hashSha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}
