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

const htmlBody = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Test Email - mailsandbox</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f7f6; color: #333333;">

    <!-- Main Container -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f7f6; padding: 40px 20px;">
        <tr>
            <td align="center">
                
                <!-- Email Content Wrapper -->
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.05);">
                    
                    <!-- Header -->
                    <tr>
                        <td style="background-color: #4F46E5; padding: 30px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; letter-spacing: 1px;">mailsandbox</h1>
                        </td>
                    </tr>

                    <!-- Body Content -->
                    <tr>
                        <td style="padding: 40px 30px;">
                            <h2 style="color: #111827; margin-top: 0; font-size: 24px;">System Integration Test</h2>
                            
                            <p style="font-size: 16px; line-height: 1.6; color: #4b5563;">
                                Hello there,
                            </p>
                            <p style="font-size: 16px; line-height: 1.6; color: #4b5563;">
                                This is a routine test email sent from <strong>mailsandbox</strong>. We are currently verifying our SMTP configurations, webhook payloads, and overall email deliverability. 
                            </p>

                            <!-- Highlight/Info Box -->
                            <div style="background-color: #EEF2FF; border-left: 4px solid #4F46E5; padding: 15px 20px; margin: 25px 0; border-radius: 0 4px 4px 0;">
                                <p style="margin: 0; font-size: 15px; color: #3730A3;">
                                    <strong>Status:</strong> If you are reading this message, it means the routing and styling engines are working exactly as intended! No further action is required on your part.
                                </p>
                            </div>

                            <p style="font-size: 16px; line-height: 1.6; color: #4b5563;">
                                You can use this template to check how background colors, custom fonts, buttons, and responsive tables render across different mail clients (like Outlook, Gmail, and Apple Mail).
                            </p>

                            <!-- Call to Action Button -->
                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 35px 0;">
                                <tr>
                                    <td align="center">
                                        <a href="#" style="display: inline-block; background-color: #4F46E5; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 6px; font-weight: bold; font-size: 16px;">View Sandbox Dashboard</a>
                                    </td>
                                </tr>
                            </table>

                            <p style="font-size: 16px; line-height: 1.6; color: #4b5563; margin-bottom: 0;">
                                Best regards,<br>
                                <strong>The mailsandbox Team</strong>
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #f9fafb; padding: 25px 30px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.5;">
                                You received this email because your address is registered as a testing endpoint in mailsandbox.
                            </p>
                            <p style="margin: 10px 0 0 0; font-size: 13px; color: #9ca3af;">
                                &copy; 2026 mailsandbox. All rights reserved.<br>
                                123 Developer Lane, Tech District, Code City 90210
                            </p>
                            <p style="margin: 15px 0 0 0;">
                                <a href="#" style="color: #4F46E5; text-decoration: underline; font-size: 12px;">Unsubscribe from tests</a>
                            </p>
                        </td>
                    </tr>
                    
                </table>
                <!-- End Email Content Wrapper -->
                
            </td>
        </tr>
    </table>
    <!-- End Main Container -->

</body>
</html>`;

async function main() {
  const info = await transporter.sendMail({
    from,
    to,
    subject: "SMTP test from email-sandbox",
    text: "This is a plain text test email.",
    html: htmlBody,
  });

  console.log("Email sent:", info.messageId);
}

main().catch((err) => {
  console.error("Failed to send email:", err.message);
  process.exitCode = 1;
});
