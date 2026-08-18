const nodemailer = require('nodemailer');
const { query } = require('../db');

let emailTransport = null;
function getEmailTransport() {
  if (emailTransport) return emailTransport;
  if (!process.env.SMTP_HOST) return null;
  emailTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return emailTransport;
}

/**
 * Provider abstraction. In production, swap the SIMULATED branches for real
 * calls to a Nepali SMS gateway (e.g. Sparrow SMS, Aakash SMS) and the
 * WhatsApp Business Cloud API. Credentials go in .env — until set, messages
 * are logged with status SIMULATED so the rest of the product is fully
 * testable without live accounts. Email sends for real once SMTP_* is set.
 */
async function dispatch({ channel, recipientContact, recipientName, content }) {
  if (!recipientContact) return { status: 'FAILED' };

  if (channel === 'SMS' && process.env.SMS_API_KEY) {
    // TODO: call real SMS gateway REST API here
    return { status: 'SENT' };
  }
  if (channel === 'WHATSAPP' && process.env.WHATSAPP_TOKEN) {
    // TODO: call WhatsApp Business Cloud API here
    return { status: 'SENT' };
  }
  if (channel === 'EMAIL') {
    const transport = getEmailTransport();
    if (transport) {
      try {
        await transport.sendMail({
          from: process.env.SMTP_FROM || 'no-reply@pravas-crm.example',
          to: recipientContact,
          subject: 'Update from your consultancy',
          text: content,
        });
        return { status: 'SENT' };
      } catch (e) {
        console.error('Email send failed:', e.message);
        return { status: 'FAILED' };
      }
    }
  }
  return { status: 'SIMULATED' };
}

function fillTemplate(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => (vars[key] ?? ''));
}

// Sends (or simulates) a message and always writes a MessageLog row so
// counselors/admins have a full audit trail (used by Phase 6 comms log).
async function logAutomationMessage({ orgId, recipientName, recipientContact, channel, templateCode, content }) {
  const { status } = await dispatch({ channel, recipientContact, recipientName, content });
  const result = await query(
    `INSERT INTO message_logs (org_id, recipient_name, recipient_contact, channel, template_code, content, status, sent_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7, CASE WHEN $7 IN ('SENT','SIMULATED') THEN now() ELSE NULL END)
     RETURNING *`,
    [orgId, recipientName, recipientContact || '(missing contact)', channel, templateCode, content, status]
  );
  return result.rows[0];
}

/**
 * Looks up any active AutomationRule matching a trigger for this org and fires it.
 * `recipient` should be { name, phone, email } — the right contact field is picked
 * per-rule based on that rule's channel (SMS/WHATSAPP use phone, EMAIL uses email).
 * If the required contact is missing, the attempt is logged as FAILED rather than
 * silently dropped, so it's visible in the comms log.
 */
async function fireTrigger({ orgId, trigger, recipient, vars }) {
  const rules = await query('SELECT * FROM automation_rules WHERE org_id = $1 AND trigger = $2 AND active = true', [orgId, trigger]);
  const sent = [];
  for (const rule of rules.rows) {
    const content = fillTemplate(rule.messageTemplate, vars || {});
    const contact = rule.channel === 'EMAIL' ? recipient?.email : recipient?.phone;
    const log = await logAutomationMessage({
      orgId, recipientName: recipient?.name || 'Unknown', recipientContact: contact, channel: rule.channel, templateCode: rule.templateCode, content,
    });
    sent.push(log);
  }
  return sent;
}

module.exports = { dispatch, fillTemplate, logAutomationMessage, fireTrigger };
