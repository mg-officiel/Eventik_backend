import { db } from "../config/db.js";
import QRCode from "qrcode";
import { envoyerMailStaff } from "../services/mail.service.js";

export async function updateTickets(req, res) {
  try {
    const { eventId } = req.params;
    const { tickets } = req.body; // Array of { nom, prix, quantite }

    if (!Array.isArray(tickets)) {
      return res.status(400).json({ message: "Les billets doivent être un tableau." });
    }

    // Use a single connection for the transaction
    const connection = await db.getConnection();
    try {
      await connection.query("START TRANSACTION");

      // 1. Delete existing tickets for this event
      await connection.query("DELETE FROM types_billet WHERE identifiant_evenement = :id", { id: eventId });

      // 2. Insert new tickets
      for (const t of tickets) {
        await connection.query(
          "INSERT INTO types_billet (identifiant_evenement, nom, prix, quantite) VALUES (:id, :nom, :prix, :qte)",
          { id: eventId, nom: t.nom, prix: parseFloat(t.prix), qte: parseInt(t.quantite) }
        );
      }

      await connection.query("COMMIT");
      res.json({ message: "Billetterie mise à jour avec succès." });
    } catch (error) {
      await connection.query("ROLLBACK");
      throw error; // Let the outer catch handle it
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Erreur updateTickets détaillée:", error);
    res.status(500).json({ message: "Erreur lors de la mise à jour de la billetterie." });
  }
}

export async function sendStaffInvites(req, res) {
  try {
    const { eventId } = req.params;
    const { emails, message, nombreStaff } = req.body;

    // 1. Update nombre_staff in evenements table
    await db.query(
      "UPDATE evenements SET nombre_staff = ? WHERE identifiant = ?",
      [nombreStaff, eventId]
    );

    // 2. Fetch event details for the email
    const [events] = await db.query(
      "SELECT titre, code_sur_chiffre FROM evenements WHERE identifiant = ?",
      [eventId]
    );

    if (events.length === 0) {
      return res.status(404).json({ message: "Événement non trouvé." });
    }

    const event = events[0];

    // 3. Generate QR Code for the staff (using the event's secure code)
    const qrCodeData = `STAFF|${event.code_sur_chiffre}|${eventId}`;
    const qrCodeBase64 = await QRCode.toDataURL(qrCodeData);

    // 4. Send emails to each staff member
    const emailPromises = emails.map(email => 
      envoyerMailStaff({
        to: email,
        eventTitle: event.titre,
        message: message,
        qrCodeBase64: qrCodeBase64
      })
    );

    await Promise.all(emailPromises);

    res.json({ message: `${emails.length} invitations staff envoyées avec succès.` });
  } catch (error) {
    console.error("Erreur sendStaffInvites:", error);
    res.status(500).json({ message: "Erreur lors de l'envoi des invitations staff." });
  }
}
