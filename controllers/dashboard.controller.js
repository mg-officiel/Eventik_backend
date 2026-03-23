import { db } from "../config/db.js";

export async function getDashboardStats(req, res) {
  try {
    const userId = req.user.id;

    // 1) Total événements + événements live
    const [eventsDataRows] = await db.query(
      `
      SELECT
        COUNT(*) AS totalEvents,
        COALESCE(SUM(CASE WHEN statut = 'Live' THEN 1 ELSE 0 END), 0) AS activeEvents
      FROM evenements
      WHERE identifiant_organisateur = :userId
      `,
      { userId }
    );
    const eventsData = eventsDataRows[0];

    // 2) Total billets vendus
    const [ticketsSoldRows] = await db.query(
      `
      SELECT
        COALESCE(SUM(lc.quantite), 0) AS totalTicketsSold
      FROM commandes c
      INNER JOIN lignes_commande lc
        ON lc.identifiant_commande = c.identifiant
      INNER JOIN evenements e
        ON e.identifiant = c.identifiant_evenement
      WHERE e.identifiant_organisateur = :userId
        AND c.statut = 'PAYEE'
      `,
      { userId }
    );
    const ticketsSoldData = ticketsSoldRows[0];

    // 3) Chiffre d'affaires total encaissé
    const [revenueRows] = await db.query(
      `
      SELECT
        COALESCE(SUM(lc.sous_total), 0) AS totalRevenue
      FROM commandes c
      INNER JOIN lignes_commande lc
        ON lc.identifiant_commande = c.identifiant
      INNER JOIN evenements e
        ON e.identifiant = c.identifiant_evenement
      WHERE e.identifiant_organisateur = :userId
        AND c.statut = 'PAYEE'
      `,
      { userId }
    );
    const revenueData = revenueRows[0];

    // 4) Historique du chiffre d'affaires par mois
    const [firstEventDateRows] = await db.query(
      `SELECT MIN(date_heure_debut) as firstDate FROM evenements WHERE identifiant_organisateur = :userId`,
      { userId }
    );
    const firstEventDate = firstEventDateRows[0]?.firstDate;

    let revenueHistory = [];
    if (firstEventDate) {
      const [monthlyRevenueRows] = await db.query(
        `
        SELECT
          DATE_FORMAT(c.date_paiement, '%Y-%m') AS month,
          COALESCE(SUM(lc.sous_total), 0) AS dailyRevenue
        FROM commandes c
        INNER JOIN lignes_commande lc ON lc.identifiant_commande = c.identifiant
        INNER JOIN evenements e ON e.identifiant = c.identifiant_evenement
        WHERE e.identifiant_organisateur = :userId AND c.statut = 'PAYEE' AND c.date_paiement IS NOT NULL
        GROUP BY month
        ORDER BY month ASC
        `,
        { userId }
      );

      const revenueMap = new Map(monthlyRevenueRows.map(r => [r.month, r.dailyRevenue]));
      let currentDate = new Date(firstEventDate);
      currentDate.setDate(1);
      const endDate = new Date();

      while (currentDate <= endDate) {
          const monthKey = currentDate.toISOString().slice(0, 7);
          const revenue = revenueMap.get(monthKey) || 0;
          revenueHistory.push({
              date: monthKey + '-01',
              dailyRevenue: parseFloat(revenue)
          });
          currentDate.setMonth(currentDate.getMonth() + 1);
      }
    }

    // 5) Événement courant : Live prioritaire, sinon le prochain Bientôt
    const [currentEventRows] = await db.query(
      `
      SELECT identifiant, titre, date_heure_debut
      FROM evenements
      WHERE identifiant_organisateur = :userId
        AND statut IN ('Live', 'Bientôt')
      ORDER BY
        CASE WHEN statut = 'Live' THEN 0 ELSE 1 END,
        date_heure_debut ASC
      LIMIT 1
      `,
      { userId }
    );
    const currentEvent = currentEventRows[0];

    let currentEventStats = null;

    if (currentEvent) {
      const [currentEventMonthlyRevenueRows] = await db.query(
        `
        SELECT
          DATE_FORMAT(c.date_paiement, '%Y-%m') AS month,
          COALESCE(SUM(lc.sous_total), 0) AS dailyRevenue
        FROM commandes c
        INNER JOIN lignes_commande lc ON lc.identifiant_commande = c.identifiant
        WHERE c.identifiant_evenement = :eventId
          AND c.statut = 'PAYEE'
          AND c.date_paiement IS NOT NULL
        GROUP BY month
        ORDER BY month ASC
        `,
        { eventId: currentEvent.identifiant }
      );
      
      let currentEventRevenueHistory = [];
      const eventStartDate = new Date(currentEvent.date_heure_debut);
      eventStartDate.setDate(1);
      const eventRevenueMap = new Map(currentEventMonthlyRevenueRows.map(r => [r.month, r.dailyRevenue]));
      let currentEventDate = eventStartDate;
      const endDateForEvent = new Date();

      while (currentEventDate <= endDateForEvent) {
          const monthKey = currentEventDate.toISOString().slice(0, 7);
          const revenue = eventRevenueMap.get(monthKey) || 0;
          currentEventRevenueHistory.push({
              date: monthKey + '-01',
              dailyRevenue: parseFloat(revenue)
          });
          currentEventDate.setMonth(currentEventDate.getMonth() + 1);
      }


      const [currentEventRevenueRows] = await db.query(
        `
        SELECT
          COALESCE(SUM(lc.sous_total), 0) AS totalRevenue
        FROM commandes c
        INNER JOIN lignes_commande lc
          ON lc.identifiant_commande = c.identifiant
        WHERE c.identifiant_evenement = :eventId
          AND c.statut = 'PAYEE'
        `,
        { eventId: currentEvent.identifiant }
      );

      const [currentEventTicketsRows] = await db.query(
        `
        SELECT
          COALESCE(SUM(lc.quantite), 0) AS totalTicketsSold
        FROM commandes c
        INNER JOIN lignes_commande lc
          ON lc.identifiant_commande = c.identifiant
        WHERE c.identifiant_evenement = :eventId
          AND c.statut = 'PAYEE'
        `,
        { eventId: currentEvent.identifiant }
      );

      currentEventStats = {
        name: currentEvent.titre,
        revenueHistory: currentEventRevenueHistory,
        totalRevenue: parseFloat(currentEventRevenueRows[0]?.totalRevenue) || 0,
        totalTicketsSold: parseInt(currentEventTicketsRows[0]?.totalTicketsSold) || 0,
      };
    }

    res.json({
      totalEvents: Number(eventsData?.totalEvents) || 0,
      activeEvents: Number(eventsData?.activeEvents) || 0,
      totalTicketsSold: parseInt(ticketsSoldData?.totalTicketsSold) || 0,
      totalRevenue: parseFloat(revenueData?.totalRevenue) || 0,
      revenueHistory: revenueHistory,
      currentEventStats,
    });
  } catch (error) {
    console.error("Erreur getDashboardStats:", error);
    res.status(500).json({
      message: "Erreur lors de la récupération des statistiques du tableau de bord.",
    });
  }
}