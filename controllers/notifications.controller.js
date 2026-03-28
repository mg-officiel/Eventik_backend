import { db } from "../config/db.js";

// GET /api/notifications
export async function getMyNotifications(req, res) {
    try {
        const userId = req.user.id;
        const [rows] = await db.query(
            `SELECT * FROM notifications 
             WHERE utilisateur_id = :userId 
             ORDER BY date_creation DESC 
             LIMIT 50`,
            { userId }
        );
        res.json(rows);
    } catch (error) {
        console.error("Erreur getMyNotifications:", error);
        res.status(500).json({ message: "Erreur lors de la récupération des notifications." });
    }
}

// PUT /api/notifications/:id/lu
export async function markAsRead(req, res) {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const [result] = await db.query(
            "UPDATE notifications SET est_lu = 1 WHERE identifiant = :id AND utilisateur_id = :userId",
            { id, userId }
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Notification non trouvée ou non autorisée." });
        }

        res.json({ message: "Notification marquée comme lue." });
    } catch (error) {
        console.error("Erreur markAsRead:", error);
        res.status(500).json({ message: "Erreur lors de la mise à jour de la notification." });
    }
}

// PUT /api/notifications/tout-lu
export async function markAllAsRead(req, res) {
    try {
        const userId = req.user.id;

        await db.query(
            "UPDATE notifications SET est_lu = 1 WHERE utilisateur_id = :userId",
            { userId }
        );

        res.json({ message: "Toutes les notifications marquées comme lues." });
    } catch (error) {
        console.error("Erreur markAllAsRead:", error);
        res.status(500).json({ message: "Erreur lors de la mise à jour des notifications." });
    }
}
