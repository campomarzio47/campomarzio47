import nodemailer from "nodemailer";

export type Attachment = { filename: string; content: string | Buffer };

type SmtpSettings = { host: string; port: number; user: string; pass: string; from: string };

/**
 * Server, utenza e mittente con cui inviare.
 *
 * La via prevista sono le variabili `SMTP_*` (vedi `sendMail` sul perché
 * non Gmail). Se `SMTP_HOST` è impostata ma manca un altro valore, l'invio
 * fallisce invece di ripiegare altrove: una configurazione a metà va
 * notata, non aggirata.
 *
 * `GMAIL_USER`/`GMAIL_APP_PASSWORD` restano accettate solo quando
 * `SMTP_HOST` manca del tutto, come ripiego per Campo Marzio 47: sono le
 * variabili della prima versione del sito, ancora le uniche impostate sul
 * suo progetto Vercel. Il passaggio a `SMTP_*` è andato online il 18
 * ottobre 2026 senza le variabili nuove e da allora non è partita nessuna
 * email, check-in compresi, fino a questo ripiego (dicembre 2026). Un sito
 * nuovo non ha le variabili Gmail, quindi per lui il ripiego non esiste:
 * non è una scorciatoia da usare per configurarlo.
 */
function smtpSettings(): SmtpSettings | null {
  const host = process.env.SMTP_HOST?.trim();
  if (host) {
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASSWORD?.trim();
    const from = process.env.MAIL_FROM?.trim() || user;
    if (!user || !pass || !from) return null;
    return { host, port: Number(process.env.SMTP_PORT?.trim() || 587), user, pass, from };
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  // Google mostra le password per le app in gruppi di quattro lettere
  // separati da spazi, che non fanno parte della password.
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (gmailUser && gmailPass) {
    // Gli stessi parametri di `service: "gmail"` di nodemailer, e lo stesso
    // mittente, che usava la prima versione del sito.
    return { host: "smtp.gmail.com", port: 465, user: gmailUser, pass: gmailPass, from: gmailUser };
  }

  return null;
}

/**
 * Invio delle email generate dal sito.
 *
 * Volutamente generico via SMTP e non legato a Gmail: le email contengono
 * dati personali (fino agli estremi di un documento d'identità), e chi li
 * trasporta per conto del titolare dev'essere un responsabile del
 * trattamento con cui esiste un accordo ai sensi dell'art. 28 GDPR. Un
 * account Gmail gratuito non ne ha uno — è un servizio per uso personale.
 * Con SMTP generico si può usare Brevo, Mailjet, la casella del proprio
 * dominio o qualunque altro fornitore adeguato, senza toccare il codice.
 *
 * `.trim()` su tutti i valori, password compresa, per la stessa ragione
 * per cui lo faceva la vecchia integrazione Stripe: un copia-incolla nella
 * dashboard di Vercel può lasciare uno spazio o un a-capo invisibile, che
 * qui produrrebbe un errore di connessione o di accesso difficile da
 * diagnosticare. Nessuna password SMTP comincia o finisce con uno spazio.
 */
export async function sendMail(options: {
  subject: string;
  text: string;
  to?: string;
  replyTo?: string;
  attachments?: Attachment[];
}) {
  const smtp = smtpSettings();
  const hostEmail = process.env.HOST_EMAIL?.trim();

  if (!smtp || !hostEmail) {
    throw new Error(
      "Invio email non configurato: impostare SMTP_HOST, SMTP_USER, SMTP_PASSWORD, MAIL_FROM e HOST_EMAIL.",
    );
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    // 465 è SMTPS (TLS dall'inizio); 587 e 25 partono in chiaro e passano
    // a TLS con STARTTLS, che nodemailer negozia da sé.
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.pass },
  });

  await transporter.sendMail({
    from: smtp.from,
    to: options.to || hostEmail,
    replyTo: options.replyTo,
    subject: options.subject,
    text: options.text,
    attachments: options.attachments,
  });
}
