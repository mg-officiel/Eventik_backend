import { db } from "./config/db.js";

async function run() {
    try {
        await db.query(`
      CREATE TABLE IF NOT EXISTS types_billet (
        identifiant INT AUTO_INCREMENT PRIMARY KEY,
        identifiant_evenement INT NOT NULL,
        nom VARCHAR(100) NOT NULL,
        prix DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        quantite INT NOT NULL DEFAULT 0,
        vendus INT NOT NULL DEFAULT 0,
        cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        MIS_A_JOUR_LE TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
        console.log("Table types_billet created or exists!");
    } catch (err) {
        console.error("Error creating table:", err);
    } finally {
        process.exit();
    }
}

run();
