import { db } from "../config/db.js";

// GET /api/participants?eventId=XYZ
export const getParticipants = async (req, res) => {
    try {
        const { eventId } = req.query;

        if (!eventId) {
            return res.status(400).json({ message: "L'identifiant de l'événement (eventId) est requis." });
        }

        const organizerId = req.user.id;
        const [eventCheck] = await db.query(
            "SELECT identifiant FROM evenements WHERE identifiant = ? AND identifiant_organisateur = ?",
            [eventId, organizerId]
        );

        if (eventCheck.length === 0) {
            return res.status(403).json({ message: "Accès refusé ou événement introuvable." });
        }

        const query = `
            SELECT 
                b.identifiant AS participation_id,
                b.statut AS statut_participation,
                'QR' AS support_acces,
                b.cree_le AS date_inscription,
                b.jeton_unique AS signature_enregistree,
                u.identifiant AS util_id,
                u.nom_complet,
                u.adresse_email,
                u.numero_telephone,
                u.photo_profil
            FROM billets b
            JOIN types_billet tb ON b.type_billet_id = tb.identifiant
            JOIN utilisateurs u ON b.participant_id = u.identifiant
            WHERE tb.evenement_id = ?
            ORDER BY b.date_achat DESC
        `;

        const [rows] = await db.query(query, [eventId]);

        const participants = rows.map(r => ({
            participation_id: r.participation_id,
            statut_participation: r.statut_participation === 'Scanné' ? 'UTILISEE' : r.statut_participation === 'Annulé' ? 'ANNULEE' : 'ACTIVE',
            support_acces: r.support_acces,
            date_inscription: r.date_inscription,
            signature_enregistree: r.signature_enregistree,
            utilisateur: {
                identifiant: r.util_id,
                nom_complet: r.nom_complet,
                adresse_email: r.adresse_email,
                numero_telephone: r.numero_telephone,
                photo_profil: r.photo_profil
            }
        }));

        res.json({ participants });
    } catch (error) {
        console.error("Erreur getParticipants :", error);
        res.status(500).json({ message: "Erreur lors de la récupération des participants." });
    }
};

export const validateTicket = async (req, res) => {
    try {
        const { token } = req.body;
        const agentId = req.user.id;

        if (!token) {
            return res.status(400).json({ message: "Le jeton (token) est requis." });
        }

        const [[billet]] = await db.query(
            `SELECT b.*, e.titre as evenement_titre, e.identifiant as evenement_id, u.nom_complet as participant_nom
             FROM billets b
             JOIN evenements e ON b.evenement_id = e.identifiant
             JOIN utilisateurs u ON b.participant_id = u.identifiant
             WHERE b.jeton_unique = ?`,
            [token]
        );

        if (!billet) {
            return res.status(404).json({ message: "Billet introuvable.", status: "error" });
        }

        if (billet.statut === 'Scanné') {
            return res.status(400).json({ 
                message: "Ce billet a déjà été utilisé.", 
                status: "already_used",
                participant: billet.participant_nom,
                event: billet.evenement_titre
            });
        }

        if (billet.statut === 'Annulé') {
            return res.status(400).json({ message: "Ce billet a été annulé.", status: "cancelled" });
        }

        await db.query(
            "UPDATE billets SET statut = 'Scanné', date_scan = NOW() WHERE identifiant = ?",
            [billet.identifiant]
        );

        // Record scan
        await db.query(
            `INSERT INTO scans_acces (identifiant_evenement, identifiant_agent, signature_scanee, resultat_controle, date_scan)
             VALUES (?, ?, ?, 'VALIDE', NOW())`,
            [billet.evenement_id, agentId, token]
        );

        res.json({
            message: "Billet valide ! Accès autorisé.",
            status: "success",
            participant: billet.participant_nom,
            event: billet.evenement_titre,
            date_scan: new Date()
        });

    } catch (error) {
        console.error("Erreur validateTicket :", error);
        res.status(500).json({ message: "Erreur serveur lors de la validation." });
    }
};

// POST /api/participants/:participationId/mark-used
export const markParticipantUsed = async (req, res) => {
    try {
        const { participationId } = req.params;
        const [result] = await db.query(
            "UPDATE billets SET statut = 'Scanné', date_scan = NOW() WHERE identifiant = ?",
            [participationId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Participant introuvable." });
        }

        res.json({ message: "Participant marqué comme utilisé avec succès." });
    } catch (error) {
        console.error("Erreur markParticipantUsed :", error);
        res.status(500).json({ message: "Erreur lors de la mise à jour." });
    }
};

// POST /api/participants/:participationId/cancel
export const cancelParticipant = async (req, res) => {
    try {
        const { participationId } = req.params;
        const [result] = await db.query(
            "UPDATE billets SET statut = 'Annulé' WHERE identifiant = ?",
            [participationId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Participant introuvable." });
        }

        res.json({ message: "Participation annulée avec succès." });
    } catch (error) {
        console.error("Erreur cancelParticipant :", error);
        res.status(500).json({ message: "Erreur lors de l'annulation." });
    }
};
