import { Router } from "express";
import { getMyTransactions } from "../controllers/wallet.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

router.get("/transactions", auth, getMyTransactions);

export { router as walletRoutes };
