import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "../config/db.js";
import { env } from "../config/env.js";
import { genererTokenVerification, hashSha256 } from "../utils/token.js";
import { genererSignatureUnique } from "../utils/signature.js";
import { envoyerMailVerification } from "../services/mail.service.js";
import { envoyerSMSVerification } from "../services/sms.service.js";
import { journaliserOperation } from "../services/audit.service.js";

const registerSchema = z.object({
  full_name: z.string().min(2),
  email: z.string().email(),
  phone_number: z.string().min(8),
  password: z.string().min(6),
  role: z.enum(["ORGANISATEUR", "PARTICIPANT", "AGENT"]).default("PARTICIPANT")
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

// Schema pour la vérification du code
const verifyCodeSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6)
});

export async function register(req, res) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      console.error(" Erreur Validation Register:", parsed.error.flatten());
      return res.status(400).json({ errors: parsed.error.flatten() });
    }

    const { full_name, email, phone_number, password, role } = parsed.data;

    const [exU] = await db.query("SELECT identifiant FROM utilisateurs WHERE adresse_email=:email OR numero_telephone=:phone", { email, phone: phone_number });
    if (exU.length) return res.status(409).json({ message: "Email ou numéro de téléphone déjà utilisé." });

    // On supprime les anciennes préinscriptions pour cet email pour éviter les doublons de codes
    await db.query("DELETE FROM preinscriptions WHERE adresse_email=:email", { email });

    const passwordHash = await bcrypt.hash(password, 10);

    // MODIFICATION: Génération d'un code à 6 chiffres
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const hash = hashSha256(code);

    const expireLe = new Date(Date.now() + 30 * 60 * 1000); // 30 min

    await db.query(
      `INSERT INTO preinscriptions 
       (nom_complet, adresse_email, numero_telephone, mot_de_passe_chiffre, role, jeton_validation_hash, expire_le)
       VALUES (:nom, :email, :phone, :pwd, :role, :hash, :exp)`,
      { nom: full_name, email, phone: phone_number, pwd: passwordHash, role, hash, exp: expireLe }
    );

    // Envoi du code par mail
    const message = `Votre code de validation EVENTIK est : ${code}`;
    await envoyerMailVerification({ to: email, lien: message, code: code });
    
    // On envoie aussi par SMS si configuré (optionnel au register, mais l'utilisateur le demande)
    // Nous le mettons en try/catch pour ne pas bloquer l'inscription si Twilio échoue
    try {
      await envoyerSMSVerification(phone_number, code);
    } catch (e) {
      console.warn("SMS initial non envoyé:", e.message);
    }

    res.status(201).json({ message: "Code de validation envoyé.", email, phone_number });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Erreur serveur." });
  }
}

// NOUVELLE FONCTION: Vérification du code (API JSON)
export async function verifyCode(req, res) {
  try {
    const parsed = verifyCodeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Format invalide." });

    const { email, code } = parsed.data;
    const codeHash = hashSha256(code);

    const [[p]] = await db.query(
      `SELECT * FROM preinscriptions WHERE adresse_email=:email AND jeton_validation_hash=:h AND verifie_le IS NULL`,
      { email, h: codeHash }
    );

    if (!p) return res.status(400).json({ message: "Code invalide ou expiré." });
    if (new Date(p.expire_le) < new Date()) return res.status(400).json({ message: "Code expiré." });

    // Validation réussie : Création de l'utilisateur
    const tempSigPart1 = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString();
    const [ins] = await db.query(
      `INSERT INTO utilisateurs (nom_complet, adresse_email, numero_telephone, mot_de_passe_chiffre, role, email_verifie_le, signature_unique)
       VALUES (:nom, :email, :phone, :pwd, :role, NOW(), :sig)`,
      { nom: p.nom_complet, email: p.adresse_email, phone: p.numero_telephone, pwd: p.mot_de_passe_chiffre, role: p.role, sig: "temp_" + tempSigPart1 }
    );

    const userId = ins.insertId;
    const signature = genererSignatureUnique(userId);

    await db.query("UPDATE utilisateurs SET signature_unique=:sig WHERE identifiant=:id", { sig: signature, id: userId });
    await db.query("DELETE FROM preinscriptions WHERE identifiant=:id", { id: p.identifiant }); // Nettoyage

    await journaliserOperation({ utilisateurId: userId, action: "INSCRIPTION_VALIDEE_MOBILE" });

    // Génération du token JWT pour connexion immédiate
    const token = jwt.sign({ id: userId, role: p.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });

    res.json({
      token,
      user: { id: userId, nom: p.nom_complet, email: p.adresse_email, role: p.role }
    });

  } catch (error) {
    console.error("Erreur verifyCode:", error);
    res.status(500).json({ message: "Erreur lors de la validation." });
  }
}

// ... (Le reste du fichier verifyEmail, login, getMe, updateAvatar reste inchangé)
export async function verifyEmail(req, res) {
  try {
    const token = req.query.token;
    if (!token) return res.status(400).send("Token manquant.");

    const tokenHash = hashSha256(token);

    const [[p]] = await db.query(
      `SELECT * FROM preinscriptions WHERE jeton_validation_hash=:h AND verifie_le IS NULL`,
      { h: tokenHash }
    );

    if (!p) return res.status(400).send("Lien invalide ou déjà utilisé.");
    if (new Date(p.expire_le) < new Date()) return res.status(400).send("Lien expiré.");

    const tempSigPart2 = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString();
    const [ins] = await db.query(
      `INSERT INTO utilisateurs (nom_complet, adresse_email, mot_de_passe_chiffre, role, email_verifie_le, signature_unique)
       VALUES (:nom, :email, :pwd, :role, NOW(), :sig)`,
      { nom: p.nom_complet, email: p.adresse_email, pwd: p.mot_de_passe_chiffre, role: p.role, sig: "temp_" + tempSigPart2 }
    );

    const userId = ins.insertId;
    const signature = genererSignatureUnique(userId);

    await db.query("UPDATE utilisateurs SET signature_unique=:sig WHERE identifiant=:id", { sig: signature, id: userId });
    await db.query("UPDATE preinscriptions SET verifie_le=NOW() WHERE identifiant=:id", { id: p.identifiant });
    await journaliserOperation({ utilisateurId: userId, action: "INSCRIPTION_VALIDEE" });

    // --- Connexion automatique ---
    const [[user]] = await db.query("SELECT * FROM utilisateurs WHERE identifiant=?", [userId]);
    const authToken = jwt.sign({ id: user.identifiant, role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });

    // Redirection vers le frontend avec le token
    const frontendUrl = env.FRONTEND_URL || "http://localhost:3000";
    const redirectUrl = `/verify-email?token=&name=${encodeURIComponent(user.nom_complet)}&email=${user.adresse_email}`;

    res.redirect(redirectUrl);

  } catch (error) {
    console.error(error);
    res.status(500).send("Erreur validation.");
  }
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    console.error(" Erreur Validation Login:", parsed.error.flatten());
    return res.status(400).json({ errors: parsed.error.flatten() });
  }

  const { email, password } = parsed.data;
  const [[user]] = await db.query("SELECT * FROM utilisateurs WHERE adresse_email=:email", { email });

  if (!user || !(await bcrypt.compare(password, user.mot_de_passe_chiffre))) {
    return res.status(401).json({ message: "Identifiants incorrects." });
  }

  const token = jwt.sign({ id: user.identifiant, role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
  res.json({ token, user: { id: user.identifiant, nom: user.nom_complet, email: user.adresse_email, role: user.role } });
}

export async function getMe(req, res) {
  try {
    const userId = req.user.id;
    const [[user]] = await db.query(
      "SELECT identifiant, nom_complet, adresse_email, role, signature_unique, photo_profil, solde_portefeuille, credit_portefeuille FROM utilisateurs WHERE identifiant = :id",
      { id: userId }
    );

    if (!user) {
      return res.status(404).json({ message: "Utilisateur non trouvé." });
    }

    // Récupérer le nombre de billets si c'est un participant
    let ticketsCount = 0;
    if (user.role === 'PARTICIPANT') {
        const [[countRes]] = await db.query(
            "SELECT COUNT(identifiant) as total FROM billets WHERE participant_id = :id AND statut != 'Annulé'",
            { id: userId }
        );
        ticketsCount = countRes.total || 0;
    }

    res.json({
      id: user.identifiant,
      name: user.nom_complet,
      email: user.adresse_email,
      role: user.role,
      signature: user.signature_unique,
      photo: user.photo_profil,
      solde_portefeuille: user.solde_portefeuille,
      credit_portefeuille: user.credit_portefeuille,
      ticketsCount: Number(ticketsCount),
    });
  } catch (error) {
    console.error("Erreur getMe:", error);
    res.status(500).json({ message: "Erreur serveur." });
  }
}

export async function updateAvatar(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Aucun fichier fourni." });
    }

    const userId = req.user.id;
    // On suppose que le fichier est accessible via une URL statique (ex: /uploads/filename.jpg)
    // Adaptez le chemin selon votre configuration statique Express
    const photoUrl = `/uploads/${req.file.filename}`;

    await db.query("UPDATE utilisateurs SET photo_profil = :photo WHERE identifiant = :id", { photo: photoUrl, id: userId });

    res.json({ message: "Photo mise à jour", photo: photoUrl });
  } catch (error) {
    console.error("Erreur updateAvatar:", error);
    res.status(500).json({ message: "Erreur lors de la mise à jour de la photo." });
  }
}

export async function resendSMS(req, res) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email requis." });

    const [[p]] = await db.query("SELECT * FROM preinscriptions WHERE adresse_email = :email", { email });
    if (!p) return res.status(404).json({ message: "Inscription non trouvée." });

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const hash = hashSha256(code);
    
    await db.query("UPDATE preinscriptions SET jeton_validation_hash = :hash WHERE identifiant = :id", { hash, id: p.identifiant });

    await envoyerSMSVerification(p.numero_telephone, code);
    res.json({ message: "Code renvoyé par SMS." });
  } catch (error) {
    console.error("Erreur resendSMS:", error);
    res.status(500).json({ message: "Erreur lors de l'envoi du SMS." });
  }
}

export async function resendEmail(req, res) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email requis." });

    const [[p]] = await db.query("SELECT * FROM preinscriptions WHERE adresse_email = :email", { email });
    if (!p) return res.status(404).json({ message: "Inscription non trouvée." });

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const hash = hashSha256(code);
    
    await db.query("UPDATE preinscriptions SET jeton_validation_hash = :hash WHERE identifiant = :id", { hash, id: p.identifiant });

    const message = `Votre nouveau code de validation EVENTIK est : ${code}`;
    await envoyerMailVerification({ to: email, lien: message, code: code });

    res.json({ message: "Code renvoyé par Email." });
  } catch (error) {
    console.error("Erreur resendEmail:", error);
    res.status(500).json({ message: "Erreur lors de l'envoi de l'email." });
  }
}
