import { db } from "../config/db.js";

export async function journaliserOperation({ utilisateurId, action, typeCible = null, identifiantCible = null, details = null }) {
  try {
    await db.query(
      `INSERT INTO journal_operations
       (identifiant_utilisateur, action, type_cible, identifiant_cible, details_json)
       VALUES (:uid, :action, :type, :cid, :details)`,
      {
        uid: utilisateurId,
        action,
        type: typeCible,
        cid: identifiantCible,
        details: details ? JSON.stringify(details) : null
      }
    );
  } catch (e) {
    console.error(" Erreur Audit:", e.message);
  }
}
