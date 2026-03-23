import { db } from "../config/db.js";
import crypto from "node:crypto";

// GET /api/evenements/:eventId/types-billet
export async function getTicketTypesByEvent(req, res) {
    try {
        const { eventId } = req.params;

        const [rows] = await db.query(
            `SELECT t.*, CAST(COUNT(b.identifiant) AS UNSIGNED) as vendus
             FROM types_billet t
             LEFT JOIN billets b ON t.identifiant = b.type_billet_id AND b.statut != 'Annulé'
             WHERE t.evenement_id = :eventId
             GROUP BY t.identifiant
             ORDER BY t.prix ASC`,
            { eventId }
        );

        res.json(rows);
    } catch (error) {
        console.error("Erreur getTicketTypesByEvent:", error);
        res.status(500).json({ message: "Erreur lors de la récupération des types de billets." });
    }
}

// POST /api/evenements/:eventId/types-billet
export async function createTicketType(req, res) {
    try {
        const { eventId } = req.params;
        const { nom, prix, quantite } = req.body;

        if (!nom || prix === undefined || quantite === undefined) {
            return res.status(400).json({ message: "Champs obligatoires manquants." });
        }

        // Vérifier si l'événement appartient à l'utilisateur (optionnel mais recommandé)
        const [event] = await db.query(
            "SELECT identifiant FROM evenements WHERE identifiant = :eventId AND identifiant_organisateur = :userId",
            { eventId, userId: req.user.id }
        );

        if (!event.length) {
            return res.status(403).json({ message: "Non autorisé à modifier cet événement." });
        }

        const [result] = await db.query(
            `INSERT INTO types_billet (evenement_id, nom, prix, quantite) 
       VALUES (:eventId, :nom, :prix, :quantite)`,
            { eventId, nom, prix, quantite }
        );

        const [newTicket] = await db.query(
            `SELECT * FROM types_billet WHERE identifiant = :id`,
            { id: result.insertId }
        );

        res.status(201).json(newTicket[0]);
    } catch (error) {
        console.error("Erreur createTicketType:", error);
        res.status(500).json({ message: "Erreur lors de la création du type de billet." });
    }
}

// PUT /api/types-billet/:id
export async function updateTicketType(req, res) {
    try {
        const { id } = req.params;
        const { nom, prix, quantite } = req.body;

        // Vérifier les droits via jointure
        const [authCheck] = await db.query(
            `SELECT t.identifiant FROM types_billet t
         JOIN evenements e ON t.evenement_id = e.identifiant
         WHERE t.identifiant = :id AND e.identifiant_organisateur = :userId`,
            { id, userId: req.user.id }
        );

        if (!authCheck.length) {
            return res.status(403).json({ message: "Non autorisé à modifier ce type de billet." });
        }

        await db.query(
            `UPDATE types_billet 
       SET nom = :nom, prix = :prix, quantite = :quantite 
       WHERE identifiant = :id`,
            { nom, prix, quantite, id }
        );

        res.json({ message: "Type de billet mis à jour avec succès." });
    } catch (error) {
        console.error("Erreur updateTicketType:", error);
        res.status(500).json({ message: "Erreur lors de la mise à jour." });
    }
}

// DELETE /api/types-billet/:id
export async function deleteTicketType(req, res) {
    try {
        const { id } = req.params;

        // Vérifier les droits via jointure
        const [authCheck] = await db.query(
            `SELECT t.identifiant FROM types_billet t
         JOIN evenements e ON t.evenement_id = e.identifiant
         WHERE t.identifiant = :id AND e.identifiant_organisateur = :userId`,
            { id, userId: req.user.id }
        );

        if (!authCheck.length) {
            return res.status(403).json({ message: "Non autorisé à supprimer ce type de billet." });
        }

        // Options: vérifier s'il n'y a pas déjà des billets vendus avant de supprimer, etc.
        const [soldCheck] = await db.query(
            `SELECT COUNT(identifiant) as vendus FROM billets WHERE type_billet_id = :id AND statut != 'Annulé'`,
            { id }
        );

        if (soldCheck.length && soldCheck[0].vendus > 0) {
            return res.status(400).json({ message: "Impossible de supprimer: tickets déjà vendus." });
        }

        await db.query(
            `DELETE FROM types_billet WHERE identifiant = :id`,
            { id }
        );

        res.json({ message: "Type de billet supprimé." });
    } catch (error) {
        console.error("Erreur deleteTicketType:", error);
        res.status(500).json({ message: "Erreur lors de la suppression." });
    }
}

export async function purchaseTicket(req, res) {
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
        const { eventId, typeBilletId } = req.body;
        const userId = req.user.id;

        if (!eventId || !typeBilletId) {
            await connection.rollback();
            return res.status(400).json({ message: "eventId et typeBilletId sont requis." });
        }

        // 1. Vérifier le type de billet et l'événement
        const [[ticketType]] = await connection.query(
            `SELECT t.*, CAST(COUNT(b.identifiant) AS UNSIGNED) as vendus
             FROM types_billet t
             LEFT JOIN billets b ON t.identifiant = b.type_billet_id AND b.statut != 'Annulé'
             WHERE t.identifiant = :typeBilletId AND t.evenement_id = :eventId
             GROUP BY t.identifiant`,
            { typeBilletId, eventId }
        );

        if (!ticketType) {
            await connection.rollback();
            return res.status(404).json({ message: "Type de billet introuvable." });
        }

        if (ticketType.quantite !== null && ticketType.vendus >= ticketType.quantite) {
            await connection.rollback();
            return res.status(400).json({ message: "Plus de billets disponibles pour ce type." });
        }

        // 2. Créer la commande
        const refCommande = `CMD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const [insCmd] = await connection.query(
            `INSERT INTO commandes (identifiant_evenement, identifiant_acheteur, reference_commande, statut, montant_total, methode_paiement, date_paiement)
             VALUES (:eventId, :userId, :ref, 'PAYEE', :montant, 'AUTRE', NOW())`,
            { eventId, userId, ref: refCommande, montant: ticketType.prix }
        );

        const commandeId = insCmd.insertId;

        // 3. Créer le billet
        const jeton_unique = `JETON-${ticketType.identifiant}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const [insBillet] = await connection.query(
            `INSERT INTO billets (evenement_id, type_billet_id, participant_id, jeton_unique, identifiant_commande)
             VALUES (:eventId, :typeBilletId, :userId, :jeton, :commandeId)`,
            { eventId, typeBilletId, userId, jeton: jeton_unique, commandeId }
        );

        await connection.commit();

        res.status(201).json({
            message: "Billet acheté avec succès.",
            billet: {
                id: insBillet.insertId,
                jeton: jeton_unique,
                type: ticketType.nom,
                prix: ticketType.prix
            }
        });

    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Erreur purchaseTicket:", error);
        res.status(500).json({ message: "Erreur lors de l'achat du billet." });
    } finally {
        if (connection) connection.release();
    }
}

export async function getMyTickets(req, res) {
    try {
        const userId = req.user.id;
        const [rows] = await db.query(
            `SELECT b.identifiant as id, b.jeton_unique as jeton, b.statut, b.cree_le,
              e.titre as evenement_titre, e.ville, e.lieu, e.date_heure_debut as date_debut,
              t.nom as type_nom, t.prix
       FROM billets b
       JOIN evenements e ON b.evenement_id = e.identifiant
       JOIN types_billet t ON b.type_billet_id = t.identifiant
       WHERE b.participant_id = :userId
       ORDER BY b.cree_le DESC`,
            { userId }
        );
        res.json(rows);
    } catch (error) {
        console.error("Erreur getMyTickets:", error);
        res.status(500).json({ message: "Erreur lors de la récupération des billets." });
    }
}
