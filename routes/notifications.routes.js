import { Router } from "express";
import { 
    getMyNotifications, 
    markAsRead, 
    markAllAsRead 
} from "../controllers/notifications.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

router.get("/", auth, getMyNotifications);
router.put("/tout-lu", auth, markAllAsRead);
router.put("/:id/lu", auth, markAsRead);

export { router as notificationsRoutes };
