import { Router } from "express";
import {
    getParticipants,
    markParticipantUsed,
    cancelParticipant,
    validateTicket
} from "../controllers/participants.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

// Toutes ces routes seront préfixées par `/api/participants` (indiqué dans app.js)
router.get("/", auth, getParticipants);
router.post("/validate", auth, validateTicket);
router.post("/:participationId/mark-used", auth, markParticipantUsed);
router.post("/:participationId/cancel", auth, cancelParticipant);

export { router as participantsRoutes };
