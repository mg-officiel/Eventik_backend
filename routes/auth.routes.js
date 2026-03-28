import { Router } from "express";
import multer from "multer";
import path from "path";
import { register, verifyEmail, login, getMe, updateAvatar, verifyCode, resendSMS, resendEmail } from "../controllers/auth.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

// Configuration Multer pour l'upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/'); // Le dossier doit exister à la racine du backend
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'avatar-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

router.post("/register", register);
router.get("/verify-email", verifyEmail);
router.post("/verify-code", verifyCode);
router.post("/resend-sms", resendSMS);
router.post("/resend-email", resendEmail);
router.post("/login", login);
router.get("/me", auth, getMe);
router.post("/avatar", auth, upload.single("avatar"), updateAvatar);

export { router as authRoutes };
