import { transporter } from "../config/mailer.js";
import { env } from "../config/env.js";

export async function envoyerMailVerification({ to, lien, code }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email pour ${to} : ${lien} | CODE: ${code}`);
    return;
  }

  await transporter.sendMail({
    from: `"Eventik Security" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: "Activez votre compte Eventik",
    html: `
      <div style="font-family: sans-serif; padding: 20px; color: #333;">
        <h2>Bienvenue sur Eventik !</h2>
        <p>Veuillez utiliser ce code de validation pour confirmer votre inscription :</p>
        <div style="background: #f4f6f8; padding: 15px; border-radius: 8px; text-align: center; margin: 20px 0;">
          <h1 style="letter-spacing: 5px; color: #3A7BFF; margin: 0;">${code}</h1>
        </div>
        <p style="margin-top: 20px; font-size: 12px; color: #666;">Ce code expire dans 30 minutes.</p>
      </div>
    `
  });
}

export async function envoyerMailStaff({ to, eventTitle, message, qrCodeBase64 }) {
  if (!env.SMTP_USER) {
    console.log(`[DEV] Email Staff pour ${to} | Événement: ${eventTitle}`);
    return;
  }

  await transporter.sendMail({
    from: `"Eventik Team" <${env.NAME_USE || 'Eventik'}>`,
    to,
    subject: `Accès Staff : ${eventTitle}`,
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 30px; color: #1a202c; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px;">
        <h2 style="color: #3A7BFF; margin-bottom: 20px;">Invitation Staff - ${eventTitle}</h2>
        <p style="font-size: 16px; line-height: 1.6;">Bonjour,</p>
        <p style="font-size: 16px; line-height: 1.6;">${message || "Vous avez été désigné comme membre du staff pour cet événement."}</p>
        
        <div style="background: #f7fafc; padding: 25px; border-radius: 12px; text-align: center; margin: 30px 0;">
          <p style="margin-bottom: 20px; font-weight: 700; color: #4a5568;">VOTRE CODE D'ACCÈS (QR)</p>
          <img src="cid:qrcode" style="width: 200px; height: 200px; border: 10px solid #fff; border-radius: 10px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);" alt="QR Code" />
          <p style="margin-top: 15px; font-size: 12px; color: #718096;">Présentez ce code à l'entrée pour valider votre accès staff.</p>
        </div>
        
        <p style="font-size: 14px; color: #718096; text-align: center;">Merci de faire partie de l'équipe Eventik !</p>
      </div>
    `,
    attachments: [
      {
        filename: 'qrcode.png',
        content: qrCodeBase64.split("base64,")[1],
        encoding: 'base64',
        cid: 'qrcode' // Matches src="cid:qrcode"
      }
    ]
  });
}
