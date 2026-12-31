import { mailer } from '../config/mailer.js';
import { siteUrl } from '../config/site.js';
import User from '../models/User.js';

// Gmail allows a few hundred emails a day, shared with the sign-in codes. These
// limits leave room for the codes, and stop one person being flooded. They are
// kept in memory, so they start again when the server restarts.
const MAX_PER_DAY = 200;
const MAX_PER_PERSON = 10;
let today = { date: '', total: 0, perPerson: new Map() };

export function resetEmailLimits() {
  today = { date: new Date().toDateString(), total: 0, perPerson: new Map() };
}

function takeTurn(userId) {
  if (today.date !== new Date().toDateString()) resetEmailLimits();
  const sent = today.perPerson.get(userId) || 0;
  if (today.total >= MAX_PER_DAY || sent >= MAX_PER_PERSON) return false;
  today.total += 1;
  today.perPerson.set(userId, sent + 1);
  return true;
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (letter) => ENTITIES[letter]);

/**
 * Email somebody that something has happened. `subject` must be a fixed text
 * such as "Booking approved": names and listing titles are encrypted in the
 * database, so they are not sent by email either. The details are on the site.
 *
 * It never fails and nobody has to wait for it.
 */
export async function sendUpdateEmail(userId, subject, path = '/notifications') {
  try {
    if (!mailer.isOn()) return;
    const user = await User.findById(userId).select('-profileImage');
    if (!user?.isActive || !user.isEmailVerified || user.emailUpdates === false) return;
    if (!takeTurn(String(userId))) return;

    const url = `${siteUrl()}${path}`;
    const footer = 'You can switch these emails off in your profile settings.';
    await mailer.send({
      to: { name: '', address: user.getDecryptedData().email },
      subject,
      text: `${subject}\n\nSee the details on UrbanNest: ${url}\n\n${footer}`,
      html: `<div style="font-family:'Segoe UI',Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px">
  <p style="margin:0 0 16px;font-size:18px;font-weight:700;color:#0891b2">UrbanNest</p>
  <h1 style="margin:0 0 16px;font-size:22px;color:#111827">${escapeHtml(subject)}</h1>
  <p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#0891b2;color:#ffffff;font-weight:600;text-decoration:none">See the details</a></p>
  <p style="margin:0;font-size:12px;color:#6b7280">${footer}</p>
</div>`
    });
  } catch (error) {
    console.error('Could not send an update email:', error.message.replaceAll(/[\r\n]/g, ' '));
  }
}
