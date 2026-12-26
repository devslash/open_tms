/**
 * EmailTemplateRenderer — renders Handlebars email templates with event data.
 *
 * Provides:
 * - Template rendering with Handlebars
 * - Base layout wrapping (logo, branding from org theme)
 * - Default templates for each event type (used when no custom template exists)
 * - Plain-text auto-generation from HTML
 */

import Handlebars from 'handlebars';
import { BRAND } from '@open-tms/shared';
import { DomainEvent } from '../events/DomainEvent.js';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

interface OrgBranding {
  orgName: string;
  logoUrl?: string;
  primaryColor?: string;
  emailHeaderHtml?: string;
  emailFooterHtml?: string;
}

/** Strip HTML tags for plain-text fallback */
function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Wraps email content in a branded base layout */
function wrapInBaseLayout(content: string, branding: OrgBranding): string {
  const primaryColor = branding.primaryColor || '#1976d2';

  // Header: use custom HTML if provided, otherwise default logo/name
  const defaultHeaderHtml = branding.logoUrl
    ? `<img src="${branding.logoUrl}" alt="${branding.orgName}" style="max-height:40px;max-width:200px;" />`
    : `<span style="font-size:18px;font-weight:600;color:${primaryColor};">${branding.orgName}</span>`;
  const headerHtml = branding.emailHeaderHtml || defaultHeaderHtml;

  // Footer: use custom HTML if provided, otherwise default
  const defaultFooterHtml = `Sent by ${branding.orgName} via ${BRAND.name}`;
  const footerHtml = branding.emailFooterHtml || defaultFooterHtml;

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
        <!-- Header -->
        <tr><td style="padding:20px 24px;border-bottom:2px solid ${primaryColor};">
          ${headerHtml}
        </td></tr>
        <!-- Content -->
        <tr><td style="padding:24px;">
          ${content}
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding:16px 24px;border-top:1px solid #e0e0e0;color:#757575;font-size:12px;">
          ${footerHtml}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** Default templates for event types when no custom template exists */
const DEFAULT_TEMPLATES: Record<string, { subject: string; body: string }> = {
  'shipment.created': {
    subject: 'Nouveau voyage créé — {{shipmentReference}}',
    body: `<h2 style="margin:0 0 16px;">Nouveau voyage</h2>
<p>Un nouveau voyage <strong>{{shipmentReference}}</strong> a été créé avec le statut <strong>{{status}}</strong>.</p>`,
  },
  'shipment.status_changed': {
    subject: 'Voyage {{shipmentReference}} — Statut : {{newStatus}}',
    body: `<h2 style="margin:0 0 16px;">Mise à jour du statut du voyage</h2>
<p>Le voyage <strong>{{shipmentReference}}</strong> a changé de statut :</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;">
  <tr><td style="padding:8px 12px;background:#f5f5f5;font-weight:600;width:120px;">Précédent</td><td style="padding:8px 12px;">{{previousStatus}}</td></tr>
  <tr><td style="padding:8px 12px;background:#f5f5f5;font-weight:600;">Nouveau</td><td style="padding:8px 12px;">{{newStatus}}</td></tr>
</table>`,
  },
  'shipment.carrier_assigned': {
    subject: 'Transporteur affecté au voyage {{shipmentReference}}',
    body: `<h2 style="margin:0 0 16px;">Transporteur affecté</h2>
<p>Le transporteur <strong>{{carrierName}}</strong> a été affecté au voyage <strong>{{shipmentReference}}</strong>.</p>`,
  },
  'shipment.delivered': {
    subject: 'Voyage {{shipmentReference}} — Livré',
    body: `<h2 style="margin:0 0 16px;">Voyage livré</h2>
<p>Le voyage <strong>{{shipmentReference}}</strong> a été livré le <strong>{{deliveredAt}}</strong>.</p>`,
  },
  'shipment.exception': {
    subject: '⚠ Voyage {{shipmentReference}} — Exception',
    body: `<h2 style="margin:0 0 16px;color:#d32f2f;">Exception sur le voyage</h2>
<p>Une exception s'est produite sur le voyage <strong>{{shipmentReference}}</strong> :</p>
<p style="padding:12px;background:#fff3f3;border-left:4px solid #d32f2f;border-radius:4px;">{{description}}</p>`,
  },
  'shipment.cutoff_at_risk': {
    subject: '⚠ Voyage {{shipmentReference}} — Cutoff à risque',
    body: `<h2 style="margin:0 0 16px;color:#d32f2f;">Cutoff à risque</h2>
<p>Le voyage <strong>{{shipmentReference}}</strong> est à risque de manquer son cutoff.</p>`,
  },
  'order.created': {
    subject: 'Nouvelle commande créée — {{orderReference}}',
    body: `<h2 style="margin:0 0 16px;">Nouvelle commande</h2>
<p>La commande <strong>{{orderReference}}</strong> a été créée avec le statut <strong>{{status}}</strong>.</p>`,
  },
  'order.status_changed': {
    subject: 'Commande {{orderReference}} — Statut : {{newStatus}}',
    body: `<h2 style="margin:0 0 16px;">Mise à jour du statut de la commande</h2>
<p>La commande <strong>{{orderReference}}</strong> est passée de <strong>{{previousStatus}}</strong> à <strong>{{newStatus}}</strong>.</p>`,
  },
  'order.delivered': {
    subject: 'Commande {{orderReference}} — Livrée',
    body: `<h2 style="margin:0 0 16px;">Commande livrée</h2>
<p>La commande <strong>{{orderReference}}</strong> a été livrée.</p>`,
  },
  'order.exception': {
    subject: '⚠ Commande {{orderReference}} — Exception',
    body: `<h2 style="margin:0 0 16px;color:#d32f2f;">Exception sur la commande</h2>
<p>Une exception s'est produite sur la commande <strong>{{orderReference}}</strong> :</p>
<p style="padding:12px;background:#fff3f3;border-left:4px solid #d32f2f;border-radius:4px;">{{description}}</p>`,
  },
  'invoice.created': {
    subject: 'Nouvelle facture — {{invoiceNumber}}',
    body: `<h2 style="margin:0 0 16px;">Nouvelle facture</h2>
<p>La facture <strong>{{invoiceNumber}}</strong> a été créée pour un montant de <strong>{{totalAmount}}</strong>.</p>`,
  },
  'invoice.approved': {
    subject: 'Facture {{invoiceNumber}} — Approuvée',
    body: `<h2 style="margin:0 0 16px;">Facture approuvée</h2>
<p>La facture <strong>{{invoiceNumber}}</strong> a été approuvée.</p>`,
  },
  'invoice.sent': {
    subject: 'Facture {{invoiceNumber}} — Envoyée',
    body: `<h2 style="margin:0 0 16px;">Facture envoyée</h2>
<p>La facture <strong>{{invoiceNumber}}</strong> a été envoyée au client.</p>`,
  },
  'invoice.payment_received': {
    subject: 'Paiement reçu — Facture {{invoiceNumber}}',
    body: `<h2 style="margin:0 0 16px;">Paiement reçu</h2>
<p>Un paiement a été reçu pour la facture <strong>{{invoiceNumber}}</strong>.</p>`,
  },
  'invoice.paid': {
    subject: 'Facture {{invoiceNumber}} — Payée',
    body: `<h2 style="margin:0 0 16px;">Facture payée</h2>
<p>La facture <strong>{{invoiceNumber}}</strong> est intégralement payée.</p>`,
  },
  'invoice.overdue': {
    subject: '⚠ Facture {{invoiceNumber}} — En retard',
    body: `<h2 style="margin:0 0 16px;color:#d32f2f;">Facture en retard</h2>
<p>La facture <strong>{{invoiceNumber}}</strong> est en retard de paiement.</p>`,
  },
  'invoice.voided': {
    subject: 'Facture {{invoiceNumber}} — Annulée',
    body: `<h2 style="margin:0 0 16px;">Facture annulée</h2>
<p>La facture <strong>{{invoiceNumber}}</strong> a été annulée.</p>`,
  },
  'issue.created': {
    subject: 'Nouvel incident — {{title}}',
    body: `<h2 style="margin:0 0 16px;">Nouvel incident</h2>
<p>Un nouvel incident <strong>{{title}}</strong> a été créé avec la priorité <strong>{{priority}}</strong>.</p>`,
  },
  'issue.assigned': {
    subject: 'Incident affecté — {{title}}',
    body: `<h2 style="margin:0 0 16px;">Incident affecté</h2>
<p>L'incident <strong>{{title}}</strong> a été affecté à <strong>{{assigneeName}}</strong>.</p>`,
  },
  'issue.status_changed': {
    subject: 'Incident {{title}} — Statut : {{newStatus}}',
    body: `<h2 style="margin:0 0 16px;">Mise à jour de l'incident</h2>
<p>L'incident <strong>{{title}}</strong> est passé de <strong>{{previousStatus}}</strong> à <strong>{{newStatus}}</strong>.</p>`,
  },
  'issue.escalated': {
    subject: '⚠ Incident escaladé — {{title}}',
    body: `<h2 style="margin:0 0 16px;color:#d32f2f;">Incident escaladé</h2>
<p>L'incident <strong>{{title}}</strong> a été escaladé vers <strong>{{escalatedTo}}</strong>.</p>`,
  },
  'issue.resolved': {
    subject: 'Incident résolu — {{title}}',
    body: `<h2 style="margin:0 0 16px;">Incident résolu</h2>
<p>L'incident <strong>{{title}}</strong> a été résolu.</p>`,
  },
  'issue.closed': {
    subject: 'Incident clôturé — {{title}}',
    body: `<h2 style="margin:0 0 16px;">Incident clôturé</h2>
<p>L'incident <strong>{{title}}</strong> a été clôturé.</p>`,
  },
  'customer.created': {
    subject: 'Nouveau client — {{customerName}}',
    body: `<h2 style="margin:0 0 16px;">Nouveau client</h2>
<p>Le client <strong>{{customerName}}</strong> a été créé.</p>`,
  },
};

export class EmailTemplateRenderer {
  /**
   * Render an email from a stored template (custom) or default.
   */
  render(
    event: DomainEvent,
    branding: OrgBranding,
    customTemplate?: { subject: string; htmlBody: string; textBody?: string | null }
  ): RenderedEmail | null {
    const payload = event.payload as Record<string, unknown>;
    const context = { ...payload, eventType: event.type, entityId: event.entityId, entityType: event.entityType };

    if (customTemplate) {
      const subject = Handlebars.compile(customTemplate.subject)(context);
      const bodyHtml = Handlebars.compile(customTemplate.htmlBody)(context);
      const html = wrapInBaseLayout(bodyHtml, branding);
      const text = customTemplate.textBody
        ? Handlebars.compile(customTemplate.textBody)(context)
        : htmlToText(bodyHtml);
      return { subject, html, text };
    }

    // Fall back to default template
    const defaultTpl = DEFAULT_TEMPLATES[event.type];
    if (!defaultTpl) return null; // No template for this event type

    const subject = Handlebars.compile(defaultTpl.subject)(context);
    const bodyHtml = Handlebars.compile(defaultTpl.body)(context);
    const html = wrapInBaseLayout(bodyHtml, branding);
    const text = htmlToText(bodyHtml);

    return { subject, html, text };
  }
}
