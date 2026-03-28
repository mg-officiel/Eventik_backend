import { db } from "../config/db.js";
import crypto from "node:crypto";

// Fetch all events for participants
export async function getAllEvents(req, res) {
  try {
    const [events] = await db.query(
      `SELECT 
        e.identifiant AS id, 
        e.titre, 
        e.date_heure_debut AS date_debut, 
        e.date_heure_fin AS date_fin, 
        e.ville, 
        e.lieu, 
        e.couverture AS photo, 
        e.statut, 
        'QR' AS mode_acces, 
        e.identifiant_url AS code_unique, 
        e.date_modification AS updated_at,
        COALESCE(
          (SELECT prix FROM types_billet WHERE evenement_id = e.identifiant AND (nom LIKE '%Standard%' OR nom LIKE '%NORMAL%') LIMIT 1),
          (SELECT MIN(prix) FROM types_billet WHERE evenement_id = e.identifiant)
        ) AS prix_min
       FROM evenements e
       WHERE e.statut != 'Annulé'
       ORDER BY e.date_heure_debut ASC`
    );

    // Add minimal structured stats to prevent crashes
    const eventsFormatted = events.map(e => ({
      ...e,
      sold: 0,
      attendees: 0,
      checked: 0
    }));

    res.json(eventsFormatted);
  } catch (error) {
    console.error("Erreur getAllEvents:", error);
    if (error.code === 'ER_NO_SUCH_TABLE' || error.errno === 1146) {
      return res.json([]);
    }
    res.status(500).json({ message: "Erreur lors de la récupération des événements." });
  }
}

export async function getMyEvents(req, res) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "Utilisateur non authentifié." });
    }

    const userId = req.user.id;

    // Récupération des événements créés par l'utilisateur
    // On utilise LEFT JOIN pour récupérer les stats (si les tables existent)
    // Sinon on fait une requête simple sur la table evenements
    const [events] = await db.query(
      `SELECT 
        identifiant AS id, 
        titre, 
        date_heure_debut AS date_debut, 
        date_heure_fin AS date_fin, 
        ville, 
        lieu, 
        couverture AS photo, 
        statut, 
        'QR' AS mode_acces, 
        identifiant_url AS code_unique, 
        date_modification AS updated_at 
       FROM evenements 
       WHERE identifiant_organisateur = :userId 
       ORDER BY date_heure_debut DESC`,
      { userId }
    );

    // Ajout de données factices pour les stats si les tables de billets n'existent pas encore
    const eventsWithStats = events.map(e => ({
      ...e,
      sold: 0,
      attendees: 0,
      checked: 0
    }));

    res.json(eventsWithStats);
  } catch (error) {
    console.error("Erreur getMyEvents:", error);
    // Si la table n'existe pas, on renvoie un tableau vide pour ne pas casser le front
    if (error.code === 'ER_NO_SUCH_TABLE' || error.errno === 1146) {
      return res.json([]);
    }
    res.status(500).json({ message: "Erreur lors de la récupération des événements." });
  }
}

export async function getEventById(req, res) {
  try {
    const userId = req.user ? req.user.id : null;
    const [rows] = await db.query(
      `SELECT e.*, e.couverture AS photo,
        COALESCE(
          (SELECT prix FROM types_billet WHERE evenement_id = :id AND (nom LIKE '%Standard%' OR nom LIKE '%NORMAL%') LIMIT 1),
          (SELECT MIN(prix) FROM types_billet WHERE evenement_id = :id)
        ) AS prix_min,
        (SELECT identifiant FROM billets WHERE evenement_id = :id AND participant_id = :userId AND statut != 'Annulé' LIMIT 1) AS user_ticket_id
       FROM evenements e WHERE e.identifiant = :id`, 
      { id: req.params.id, userId }
    );
    if (!rows.length) return res.status(404).json({ message: "Événement introuvable." });
    res.json(rows[0]);
  } catch (error) {
    console.error("Erreur getEventById:", error);
    res.status(500).json({ message: "Erreur serveur." });
  }
}

export async function updateEvent(req, res) {
  try {
    const { titre, description, ville, lieu, date_heure_debut, date_heure_fin, statut, entree_unique } = req.body;
    const photoUrl = req.file ? `/uploads/uploadsEvent/${req.file.filename}` : null;

    // Build query dynamically based on whether a new image was uploaded
    let query = `UPDATE evenements SET 
       titre=:titre, description=:description, ville=:ville, lieu=:lieu, 
       date_heure_debut=:debut, date_heure_fin=:fin, 
       statut=:statut, entree_unique=:unique`;
    
    const params = { 
      titre, 
      description, 
      ville, 
      lieu, 
      debut: date_heure_debut, 
      fin: date_heure_fin, 
      statut, 
      unique: entree_unique, 
      id: req.params.id, 
      uid: req.user.id 
    };

    if (photoUrl) {
      query += `, couverture=:photo`;
      params.photo = photoUrl;
    }

    query += ` WHERE identifiant=:id AND identifiant_organisateur=:uid`;

    const [result] = await db.query(query, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Événement non trouvé ou non autorisé." });
    }

    res.json({ message: "Événement mis à jour." });
  } catch (error) {
    console.error("Erreur updateEvent:", error);
    res.status(500).json({ message: "Erreur mise à jour." });
  }
}

export async function createEvent(req, res) {
  try {
    const { titre, description, ville, lieu, date_heure_debut, date_heure_fin, statut, entree_unique } = req.body;
    const photoUrl = req.file ? `/uploads/uploadsEvent/${req.file.filename}` : null;

    if (!titre || !date_heure_debut) {
      return res.status(400).json({ message: "Le titre et la date de début sont requis." });
    }

    // Génération simple du slug (identifiant_url)
    const slug = titre
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') + '-' + Math.random().toString(36).substring(2, 7);

    // Génération d'un code unique de sécurité (code_sur_chiffre)
    const code_sur_chiffre = crypto.createHash('sha256').update(titre + Date.now() + Math.random()).digest('hex');

    const [result] = await db.query(
      `INSERT INTO evenements 
       (identifiant_organisateur, titre, description, ville, lieu, couverture, date_heure_debut, date_heure_fin, statut, identifiant_url, code_sur_chiffre, entree_unique) 
       VALUES (:uid, :titre, :description, :ville, :lieu, :cover, :debut, :fin, :statut, :url, :code, :unique)`,
      { 
        uid: req.user.id, 
        titre, 
        description: description || "", 
        ville: ville || "", 
        lieu: lieu || "", 
        cover: photoUrl,
        debut: date_heure_debut, 
        fin: date_heure_fin || null, 
        statut: statut || 'Brouillon', 
        url: slug, 
        code: code_sur_chiffre, 
        unique: entree_unique !== undefined ? entree_unique : 1 
      }
    );

    // Après l'insertion réussie, envoyer l'email de confirmation à l'organisateur
    const [[user]] = await db.query("SELECT adresse_email FROM utilisateurs WHERE identifiant = ?", [req.user.id]);
    
    // Créer la notification système
    await db.query(
      `INSERT INTO notifications (utilisateur_id, titre, message, type)
       VALUES (:uid, :titre, :message, 'SUCCES')`,
      {
        uid: req.user.id,
        titre: "Événement créé ! 🚀",
        message: `Votre événement "${titre}" est maintenant en ligne.`
      }
    ).catch(err => console.error("Erreur création notification évènement:", err));

    if (user && user.adresse_email) {
      import("../services/mail.service.js").then(m => {
        m.envoyerMailCreationEvenement({
          to: user.adresse_email,
          eventTitle: titre,
          startDate: date_heure_debut,
          city: ville || "Non spécifié",
          idUrl: slug
        });
      }).catch(err => console.error("Erreur envoi mail création évènement:", err));
    }

    res.status(201).json({ 
      message: "Événement créé avec succès.", 
      id: result.insertId,
      identifiant_url: slug
    });
  } catch (error) {
    console.error("Erreur createEvent:", error);
    res.status(500).json({ message: "Erreur lors de la création de l'événement." });
  }
}

export async function deleteEvent(req, res) {
  try {
    const [result] = await db.query(
      "DELETE FROM evenements WHERE identifiant = :id AND identifiant_organisateur = :uid",
      { id: req.params.id, uid: req.user.id }
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: "Événement introuvable ou non autorisé." });
    res.json({ message: "Événement supprimé." });
  } catch (error) {
    console.error("Erreur deleteEvent:", error);
    res.status(500).json({ message: "Erreur lors de la suppression." });
  }
}
