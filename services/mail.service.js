import { transporter } from "../config/mailer.js";
import { env } from "../config/env.js";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Chemins vers les assets de branding (depuis le dossier backend vers le dossier eventikAcces)
const PATH_HEADER = path.join(__dirname, "../../eventikAcces/assets/nom.png");
const PATH_FOOTER = path.join(__dirname, "../../eventikAcces/assets/android-icon-monochrome.png");

// Configuration commune des pièces jointes pour le branding
const BRANDING_ATTACHMENTS = [
  {
    filename: "header_logo.png",
    path: PATH_HEADER,
    cid: "header_logo"
  },
  {
    filename: "footer_logo.png",
    path: PATH_FOOTER,
    cid: "footer_logo"
  }
];

/**
 * Entoure le contenu HTML avec le header et le footer de branding
 */
function wrapWithBranding(content) {
  return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1a202c; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="text-align: center; padding: 20px; background: #fff; border-bottom: 1px solid #f7fafc;">
        <img src="cid:header_logo" style="height: 60px; max-width: 100%;" alt="Eventik Logo" />
      </div>
      
      <div style="padding: 30px;">
        ${content}
      </div>
      
      <div style="text-align: center; padding: 20px; background: #fdfdfd; border-top: 1px solid #f7fafc;">
        <img src="cid:footer_logo" style="height: 50px; opacity: 0.8;" alt="Eventik S" />
        <p style="font-size: 14px; color: #718096; margin-top: 15px;">Merci d'appartenir à la communauté <strong>Eventik</strong> !</p>
        <p style="font-size: 11px; color: #a0aec0; margin-top: 5px;">&copy; 2026 Eventik. Tous droits réservés.</p>
      </div>
    </div>
  `;
}

export async function envoyerMailVerification({ to, lien, code }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email Validation pour ${to} | CODE: ${code}`);
    return;
  }

  const html = wrapWithBranding(`
    <h2 style="color: #3A7BFF; margin-bottom: 20px;">Bienvenue sur Eventik !</h2>
    <p style="font-size: 16px; line-height: 1.6;">Veuillez utiliser le code de validation suivant pour confirmer votre inscription et sécuriser votre compte :</p>
    <div style="background: #f4f6f8; padding: 25px; border-radius: 12px; text-align: center; margin: 30px 0;">
      <h1 style="letter-spacing: 8px; color: #3A7BFF; margin: 0; font-size: 36px;">${code}</h1>
    </div>
    <p style="font-size: 12px; color: #718096;">Ce code expire dans 30 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>
  `);

  await transporter.sendMail({
    from: `"Eventik Security" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: "Activez votre compte Eventik ",
    html,
    attachments: BRANDING_ATTACHMENTS
  });
}

export async function envoyerMailStaff({ to, eventTitle, message, qrCodeBase64 }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email Staff pour ${to} | Événement: ${eventTitle}`);
    return;
  }

  const html = wrapWithBranding(`
    <h2 style="color: #3A7BFF; margin-bottom: 15px;">Invitation Staff - ${eventTitle}</h2>
    <p style="font-size: 16px; line-height: 1.6;">Bonjour,</p>
    <p style="font-size: 16px; line-height: 1.6;">${message || "Vous avez été désigné comme membre du staff pour cet événement."}</p>
    
    <div style="background: #f7fafc; padding: 25px; border-radius: 12px; text-align: center; margin: 30px 0;">
      <p style="margin-bottom: 20px; font-weight: 700; color: #4a5568;">VOTRE CODE D'ACCÈS (QR)</p>
      <img src="cid:qrcode_staff" style="width: 200px; height: 200px; border: 10px solid #fff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);" alt="QR Code Access" />
      <p style="margin-top: 15px; font-size: 12px; color: #718096;">Présentez ce code à l'entrée pour valider votre accès staff.</p>
    </div>
  `);

  await transporter.sendMail({
    from: `"Eventik Team" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: `Accès Staff : ${eventTitle} `,
    html,
    attachments: [
      ...BRANDING_ATTACHMENTS,
      {
        filename: 'qrcode.png',
        content: qrCodeBase64.split("base64,")[1],
        encoding: 'base64',
        cid: 'qrcode_staff'
      }
    ]
  });
}

export async function envoyerMailAchatBillet({ to, eventTitle, ticketType, price, buyerName, ticketJeton }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email Achat Billet pour ${to} | Événement: ${eventTitle}`);
    return;
  }

  const html = wrapWithBranding(`
    <h2 style="color: #10B981; margin-bottom: 20px;">Félicitations pour votre achat ! </h2>
    <p style="font-size: 16px; line-height: 1.6;">Bonjour <strong>${buyerName}</strong>,</p>
    <p style="font-size: 16px; line-height: 1.6;">Votre billet pour l'événement <strong>${eventTitle}</strong> a bien été confirmé.</p>
    
    <div style="background: #f7fafc; padding: 25px; border-radius: 12px; margin: 30px 0;">
      <h3 style="margin-top: 0; color: #4a5568; font-size: 18px;">Détails de la commande</h3>
      <p style="margin: 8px 0;"><strong>Type de billet :</strong> ${ticketType}</p>
      <p style="margin: 8px 0;"><strong>Prix payé :</strong> ${Number(price).toLocaleString()} XAF</p>
      <p style="margin: 15px 0 0 0; font-size: 13px; color: #718096; border-top: 1px dashed #cbd5e0; padding-top: 10px;">ID du billet : <span style="font-family: monospace;">${ticketJeton}</span></p>
    </div>
    
    <p style="font-size: 16px; line-height: 1.6;">Retrouvez votre billet avec son QR Code directement dans la section <strong>"Mes Billets"</strong> de votre application.</p>
  `);

  await transporter.sendMail({
    from: `"Eventik" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: `Confirmation d'achat : ${eventTitle} `,
    html,
    attachments: BRANDING_ATTACHMENTS
  });
}

export async function envoyerMailVenteOrganisateur({ to, eventTitle, ticketType, amount, buyerName, buyerEmail }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email Vente Organisateur pour ${to} | Vendu à: ${buyerName}`);
    return;
  }

  const html = wrapWithBranding(`
    <h2 style="color: #3A7BFF; margin-bottom: 20px;">Félicitations ! Un nouveau billet vendu </h2>
    <p style="font-size: 16px; line-height: 1.6;">Bravo, un nouveau participant a réservé sa place pour <strong>${eventTitle}</strong>.</p>
    
    <div style="background: #f0f7ff; padding: 25px; border-radius: 12px; margin: 30px 0; border: 1px solid #dbeafe;">
      <h3 style="margin-top: 0; color: #1e3a8a; font-size: 18px;">Détails de la vente</h3>
      <p style="margin: 8px 0;"><strong>Participant :</strong> ${buyerName} (${buyerEmail})</p>
      <p style="margin: 8px 0;"><strong>Type de billet :</strong> ${ticketType}</p>
      <p style="margin: 8px 0;"><strong>Montant :</strong> ${Number(amount).toLocaleString()} XAF</p>
    </div>
    
    <p style="font-size: 16px; line-height: 1.6;">Consultez vos statistiques en temps réel sur votre tableau de bord.</p>
  `);

  await transporter.sendMail({
    from: `"Eventik Sales" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: `Nouvelle vente !  : ${eventTitle}`,
    html,
    attachments: BRANDING_ATTACHMENTS
  });
}

export async function envoyerMailCreationEvenement({ to, eventTitle, startDate, city, idUrl }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email Création Événement pour ${to} | Événement: ${eventTitle}`);
    return;
  }

  const html = wrapWithBranding(`
    <h2 style="color: #3A7BFF; margin-bottom: 20px;">Événement créé avec succès ! </h2>
    <p style="font-size: 16px; line-height: 1.6;">Félicitations ! Votre événement <strong>${eventTitle}</strong> est désormais enregistré sur votre profil.</p>
    
    <div style="background: #f7fafc; padding: 25px; border-radius: 12px; margin: 30px 0; border-left: 5px solid #3A7BFF;">
      <h3 style="margin-top: 0; color: #4a5568; font-size: 18px;">Informations de l'événement</h3>
      <p style="margin: 8px 0;"><strong>Lieu :</strong> ${city}</p>
      <p style="margin: 8px 0;"><strong>Date de début :</strong> ${new Date(startDate).toLocaleDateString("fr-FR", { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </div>
    
    <p style="font-size: 16px; line-height: 1.6;">Vous pouvez maintenant configurer la billetterie et commencer la promotion.</p>
  `);

  await transporter.sendMail({
    from: `"Eventik Creator" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: `Succès : ${eventTitle} est maintenant en ligne ! `,
    html,
    attachments: BRANDING_ATTACHMENTS
  });
}
