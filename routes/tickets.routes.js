import { Router } from "express";
import {
    getTicketTypesByEvent,
    createTicketType,
    updateTicketType,
    deleteTicketType,
    purchaseTicket,
    getMyTickets
} from "../controllers/tickets.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

// L'URL de base est `/api` selon app.js, mais ticketsRoutes aura peut-être besoin d'être structuré.
// Nous allons attacher cela sur la racine de l'app ou sous un nom plus précis.

// Note: /api/evenements/:eventId/types-billet 
router.get("/evenements/:eventId/types-billet", getTicketTypesByEvent);
router.post("/evenements/:eventId/types-billet", auth, createTicketType);

// Note: /api/types-billet/:id
router.put("/types-billet/:id", auth, updateTicketType);
router.delete("/types-billet/:id", auth, deleteTicketType);

router.post("/tickets/purchase", auth, purchaseTicket);
router.get("/tickets/mine", auth, getMyTickets);

export { router as ticketsRoutes };
