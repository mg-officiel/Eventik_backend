import "dotenv/config";

export const env = {
  PORT: process.env.PORT || 4000,
  DB_HOST: process.env.DB_HOST || "localhost",
  DB_USER: process.env.DB_USER || "root",
  DB_PASS: process.env.DB_PASS || "",
  DB_NAME: process.env.DB_NAME || "eventik",
  JWT_SECRET: process.env.JWT_SECRET || "secret_dev",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  SIGN_SECRET: process.env.SIGN_SECRET || "sign_secret",
  APP_URL: process.env.APP_URL || "http://localhost:4000",
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT || 587),
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  TWILIO_SID: process.env.UserSID,
  TWILIO_AUTH_TOKEN: process.env.AuthToken,
  TWILIO_NUMBER: process.env.MyTwilioNumber
};
