import { db } from "../config/db.js";

async function migrate() {
  try {
    console.log("🚀 Début de la migration : Ajout de numero_telephone à preinscriptions");
    
    // Vérifier si la colonne existe déjà
    const [columns] = await db.query("SHOW COLUMNS FROM preinscriptions LIKE 'numero_telephone'");
    
    if (columns.length === 0) {
      await db.query("ALTER TABLE preinscriptions ADD COLUMN numero_telephone VARCHAR(30) AFTER adresse_email");
      console.log("✅ Colonne numero_telephone ajoutée avec succès.");
    } else {
      console.log("ℹ️ La colonne numero_telephone existe déjà.");
    }

    process.exit(0);
  } catch (error) {
    console.error("❌ Erreur lors de la migration :", error);
    process.exit(1);
  }
}

migrate();
