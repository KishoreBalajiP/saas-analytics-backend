/**
 * Branded HTML layout for built-in transactional emails.
 *
 * Produces a body-only, table-based fragment with inline styles (what email
 * clients reliably render). `{{placeholders}}` are left in place and are
 * HTML-escaped by the template service when the email is rendered, so
 * callers pass template source text here, never user values.
 *
 * Deliberately avoids <meta>, <link>, <script> and event handlers so the
 * output also passes the admin template editor's FORBIDDEN_HTML rules.
 */

const C = {
  canvas: '#f4f6f9',
  card: '#ffffff',
  border: '#e3e8ef',
  ink: '#111827',
  muted: '#5b6576',
  faint: '#8a93a3',
  brand: '#0e7c8a',
  brandInk: '#ffffff',
  navy: '#1b2333',
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/**
 * @param {Object} o
 * @param {string} o.preheader  Inbox preview line.
 * @param {string} o.heading
 * @param {string[]} o.paragraphs  Plain text (may contain {{vars}}).
 * @param {{label: string, url: string}} [o.cta]  url is usually a {{var}}.
 * @param {string[]} [o.notes]  Small print under the button.
 * @param {string} [o.badge]  Optional label above the heading (e.g. "Admin portal").
 */
export function emailHtml({ preheader, heading, paragraphs, cta, notes = [], badge }) {
  const p = (text) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${C.ink};">${text}</p>`;
  const small = (text) =>
    `<p style="margin:0 0 8px;font-size:13px;line-height:20px;color:${C.muted};">${text}</p>`;

  const button = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr><td style="border-radius:8px;background:${C.brand};">
    <a href="${cta.url}" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:${C.brandInk};text-decoration:none;border-radius:8px;">${cta.label}</a>
  </td></tr>
</table>
<p style="margin:0 0 4px;font-size:12px;line-height:18px;color:${C.faint};">If the button does not work, copy this link into your browser:</p>
<p style="margin:0 0 24px;font-size:12px;line-height:18px;word-break:break-all;"><a href="${cta.url}" style="color:${C.brand};text-decoration:underline;">${cta.url}</a></p>`
    : '';

  const badgeHtml = badge
    ? `<p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${C.brand};">${badge}</p>`
    : '';

  return `<div style="margin:0;padding:0;background:${C.canvas};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.canvas};font-family:${FONT};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td style="padding:0 4px 20px;">
        <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em;color:${C.navy};">Analivo</span>
      </td></tr>
      <tr><td style="background:${C.card};border:1px solid ${C.border};border-radius:12px;padding:36px 32px;">
        ${badgeHtml}
        <h1 style="margin:0 0 20px;font-size:22px;line-height:30px;font-weight:700;letter-spacing:-0.01em;color:${C.ink};">${heading}</h1>
        ${paragraphs.map(p).join('\n        ')}
        ${button}
        ${notes.length
    ? `<div style="border-top:1px solid ${C.border};padding-top:16px;">
          ${notes.map(small).join('\n          ')}
        </div>`
    : ''}
      </td></tr>
      <tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:${C.faint};">
        You received this email because of activity on an Analivo account. This mailbox is not monitored, so please do not reply.
      </td></tr>
    </table>
  </td></tr>
</table>
</div>`;
}

export default { emailHtml };
