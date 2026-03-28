import { db } from "../config/db.js";
import crypto from "node:crypto";
import { envoyerMailAchatBillet, envoyerMailVenteOrganisateur } from "../services/mail.service.js";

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
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const { eventId, typeBilletId } = req.body;
        const userId = req.user.id;

        console.log(`[Purchase] Démarrage achat - User: ${userId}, Event: ${eventId}, TypeBillet: ${typeBilletId}`);

        if (!eventId || !typeBilletId) {
            await connection.rollback();
            return res.status(400).json({ message: "eventId et typeBilletId sont requis." });
        }

        // 0. Vérifier si l'utilisateur possède déjà un billet pour cet événement
        const [[existingTicket]] = await connection.query(
            "SELECT identifiant FROM billets WHERE evenement_id = :eventId AND participant_id = :userId AND statut != 'Annulé' LIMIT 1",
            { eventId, userId }
        );

        if (existingTicket) {
            await connection.rollback();
            return res.status(400).json({ message: "Vous avez déjà un billet actif pour cet événement (limite d'un seul billet par personne)." });
        }

        // 1. Vérifier le solde de l'utilisateur
        const [[user]] = await connection.query(
            "SELECT nom_complet, adresse_email, solde_portefeuille, credit_portefeuille FROM utilisateurs WHERE identifiant = :userId FOR UPDATE",
            { userId }
        );

        if (!user) {
            await connection.rollback();
            return res.status(404).json({ message: "Utilisateur non trouvé." });
        }

        const solde = Number(user.solde_portefeuille);
        const credit = Number(user.credit_portefeuille);

        // 2. Vérifier l'événement et le type de billet (avec infos organisateur)
        const [[ticketType]] = await connection.query(
            `SELECT t.*, e.titre as event_titre, e.identifiant_organisateur, 
                    o.nom_complet as org_nom, o.adresse_email as org_email,
                    CAST(COUNT(b.identifiant) AS UNSIGNED) as vendus
             FROM types_billet t
             JOIN evenements e ON t.evenement_id = e.identifiant
             JOIN utilisateurs o ON e.identifiant_organisateur = o.identifiant
             LEFT JOIN billets b ON t.identifiant = b.type_billet_id AND b.statut != 'Annulé'
             WHERE t.identifiant = :typeBilletId AND t.evenement_id = :eventId
             GROUP BY t.identifiant`,
            { typeBilletId, eventId }
        );

        if (!ticketType) {
            await connection.rollback();
            return res.status(404).json({ message: "Type de billet ou événement introuvable." });
        }

        const prix = Number(ticketType.prix);

        // 3. Vérifier le total disponible vs prix
        if ((solde + credit) < prix) {
            await connection.rollback();
            return res.status(400).json({ 
                message: "Solde et crédit insuffisants.", 
                total_disponible: solde + credit,
                prix_requis: prix
            });
        }

        // 4. Vérifier la disponibilité
        if (ticketType.quantite !== null && ticketType.vendus >= ticketType.quantite) {
            await connection.rollback();
            return res.status(400).json({ message: "Plus de billets disponibles pour ce type." });
        }

        // 5. Déduire le montant (Priorité au Crédit Bonus)
        let nouveauSolde = solde;
        let nouveauCredit = credit;

        if (nouveauCredit >= prix) {
            nouveauCredit -= prix;
        } else {
            const resteAPayer = prix - nouveauCredit;
            nouveauCredit = 0;
            nouveauSolde -= resteAPayer;
        }

        await connection.query(
            "UPDATE utilisateurs SET solde_portefeuille = :solde, credit_portefeuille = :credit WHERE identifiant = :userId",
            { solde: nouveauSolde, credit: nouveauCredit, userId }
        );

        // 6. Créer la commande
        const refCommande = `CMD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const [insCmd] = await connection.query(
            `INSERT INTO commandes (identifiant_evenement, identifiant_acheteur, reference_commande, statut, montant_total, methode_paiement, date_paiement)
             VALUES (:eventId, :userId, :ref, 'PAYEE', :montant, 'PORTEFEUILLE', NOW())`,
            { eventId, userId, ref: refCommande, montant: ticketType.prix }
        );

        const commandeId = insCmd.insertId;

        // 7. Créer la ligne de commande
        await connection.query(
            `INSERT INTO lignes_commande (identifiant_commande, identifiant_type_billet, quantite, prix_unitaire, sous_total)
             VALUES (:commandeId, :typeBilletId, 1, :prix, :prix)`,
            { commandeId, typeBilletId, prix: ticketType.prix }
        );

        // 8. Créer le billet
        const jeton_unique = `JETON-${ticketType.identifiant}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const [insBillet] = await connection.query(
            `INSERT INTO billets (evenement_id, type_billet_id, participant_id, jeton_unique, identifiant_commande)
             VALUES (:eventId, :typeBilletId, :userId, :jeton, :commandeId)`,
            { eventId, typeBilletId, userId, jeton: jeton_unique, commandeId }
        );

        // 9. Créer la transaction portefeuille
        await connection.query(
            `INSERT INTO transactions_portefeuille (utilisateur_id, type_transaction, montant, methode_paiement, reference_externe, statut)
             VALUES (:userId, 'ACHAT_BILLET', :montant, 'PORTEFEUILLE', :refCmd, 'REUSSI')`,
            { userId, montant: -ticketType.prix, refCmd: refCommande }
        );

        // 10. Créer la notification système pour l'ACHETEUR
        await connection.query(
            `INSERT INTO notifications (utilisateur_id, titre, message, type)
             VALUES (:userId, :titre, :message, 'ACHAT')`,
            { 
                userId, 
                titre: "Billet acheté ! 🎟️", 
                message: `Votre achat pour l'événement "${ticketType.event_titre}" (${ticketType.nom}) a été confirmé.` 
            }
        );

        // 10b. Créer la notification système pour l'ORGANISATEUR
        await connection.query(
            `INSERT INTO notifications (utilisateur_id, titre, message, type)
             VALUES (:userId, :titre, :message, 'INFO')`,
            { 
                userId: ticketType.identifiant_organisateur, 
                titre: "Nouvelle vente ! 🎫", 
                message: `${user.nom_complet} vient d'acheter un billet "${ticketType.nom}" pour votre événement "${ticketType.event_titre}".` 
            }
        );

        await connection.commit();
        console.log(`[Purchase] Succès - Billet ID: ${insBillet.insertId}`);

        // 11. Envoyer le mail de confirmation (après le commit pour être sûr)
        envoyerMailAchatBillet({
            to: user.adresse_email,
            eventTitle: ticketType.event_titre,
            ticketType: ticketType.nom,
            price: ticketType.prix,
            buyerName: user.nom_complet,
            ticketJeton: jeton_unique
        }).catch(err => console.error("Erreur envoi mail achat:", err));

        // 12. Envoyer le mail à l'organisateur
        envoyerMailVenteOrganisateur({
            to: ticketType.org_email,
            eventTitle: ticketType.event_titre,
            ticketType: ticketType.nom,
            amount: ticketType.prix,
            buyerName: user.nom_complet,
            buyerEmail: user.adresse_email
        }).catch(err => console.error("Erreur envoi mail vente organisateur:", err));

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
        if (connection) {
            try {
                await connection.rollback();
            } catch (rbErr) {
                console.error("Erreur rollback:", rbErr);
            }
        }
        console.error("Erreur purchaseTicket détaillée:", error);
        res.status(500).json({ 
            message: "Erreur lors de l'achat du billet.",
            error: error.message
        });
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
