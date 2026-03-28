import { db } from "../config/db.js";

// GET /api/wallet/transactions
export async function getMyTransactions(req, res) {
    try {
        const userId = req.user.id;
        
        // Fetch real transactions for the authenticated user
        const [rows] = await db.query(
            `SELECT * FROM transactions_portefeuille 
             WHERE utilisateur_id = :userId 
             ORDER BY date_creation DESC 
             LIMIT 50`,
            { userId }
        );
        
        // Map the database rows to the format expected by the frontend
        const transactions = rows.map(row => ({
            id: row.identifiant.toString(),
            type: row.type_transaction === 'RECHARGE' ? 'DEPOT' : 'DEPENSE',
            amount: Math.abs(Number(row.montant)),
            method: row.methode_paiement,
            label: row.type_transaction === 'ACHAT_BILLET' ? 'Achat de billet' : (row.type_transaction === 'BONUS' ? 'Bonus de bienvenue' : 'Transaction'),
            date: new Date(row.date_creation).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
            time: new Date(row.date_creation).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
            status: row.statut === 'REUSSI' ? 'Complété' : (row.statut === 'ECHOUE' ? 'Échoué' : 'En attente')
        }));

        res.json(transactions);
    } catch (error) {
        console.error("Erreur getMyTransactions:", error);
        res.status(500).json({ message: "Erreur lors de la récupération de l'historique." });
    }
}
