const nodemailer = require("nodemailer");

const host = process.env.SMTP_HOST || "127.0.0.1";
const port = Number(process.env.SMTP_PORT || 2525);
const user = process.env.SMTP_USER || "proj_d6aec53b";
const pass = process.env.SMTP_PASS || "342cdf5f-2c53-4a";

const from = process.env.MAIL_FROM || "sender@example.com";
const to = process.env.MAIL_TO || "receiver@example.com";

const transporter = nodemailer.createTransport({
  host,
  port,
  secure: false,
  auth: {
    user,
    pass,
  },
});

async function main() {
  const info = await transporter.sendMail({
    from,
    to,
    subject: "SMTP test from email-sandbox",
    text: "This is a plain text test email.",
    html: "<p>This is a <b>HTML</b> test email.</p>",
  });

  console.log("Email sent:", info.messageId);
}

main().catch((err) => {
  console.error("Failed to send email:", err.message);
  process.exitCode = 1;
});
