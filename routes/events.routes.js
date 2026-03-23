import { Router } from "express";
import multer from "multer";
import path from "node:path";
import { getAllEvents, getMyEvents, getEventById, updateEvent, createEvent, deleteEvent } from "../controllers/events.controller.js";
import { updateTickets, sendStaffInvites } from "../controllers/ticketing.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

// Configuration Multer pour les couvertures d'événements
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/uploadsEvent/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'event-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// GET /api/events (All events for participants)
router.get("/", auth, getAllEvents);

// GET /api/events/mine
router.get("/mine", auth, getMyEvents);
router.get("/:id", auth, getEventById);
router.post("/", auth, upload.single("cover"), createEvent);
router.put("/:id", auth, upload.single("cover"), updateEvent);
router.put("/:id/tickets", auth, updateTickets);
router.post("/:id/staff", auth, sendStaffInvites);
router.delete("/:id", auth, deleteEvent);

export { router as eventRoutes };
