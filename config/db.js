import mysql from "mysql2/promise";
import { env } from "./env.js";

export const db = mysql.createPool({
  host: env.DB_HOST,
  user: env.DB_USER,
  password: env.DB_PASS,
  database: env.DB_NAME,
  port: env.DB_PORT ? Number(env.DB_PORT) : 3307,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  namedPlaceholders: true
});

console.log("🔧 Configuration MySQL chargée:", {
  host: env.DB_HOST,
  user: env.DB_USER,
  database: env.DB_NAME,
  port: env.DB_PORT
});

async function testConnection() {
  try {
    const conn = await db.getConnection();
    console.log("✅ MySQL connecté");
    conn.release();
  } catch (err) {
    console.error("❌ Erreur MySQL :", err.message);
  }
}

testConnection();