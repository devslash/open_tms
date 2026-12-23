/**
 * Default Bill of Lading HTML Template
 * Uses Handlebars syntax for variable substitution.
 * This template is rendered to HTML, then converted to PDF via pdf-lib.
 * The HTML is also stored in the database and can be customized via the template management UI.
 */
export const defaultBolTemplate = `
{{#if branding.orgName}}
<div style="text-align:center;margin-bottom:8px;">
  <span style="font-size:20px;font-weight:bold;color:{{branding.primaryColor}};">{{branding.orgName}}</span>
</div>
{{/if}}
<h1>LETTRE DE VOITURE / BILL OF LADING</h1>
<table>
  <tr>
    <td><strong>N° BOL :</strong> {{bolNumber}}</td>
    <td><strong>Date :</strong> {{date}}</td>
    <td><strong>N° voyage :</strong> {{shipment.reference}}</td>
  </tr>
  <tr>
    {{#if cmrNumber}}<td><strong>N° CMR :</strong> {{cmrNumber}}</td>{{/if}}
    {{#if currency}}<td><strong>Devise :</strong> {{currency}}</td>{{/if}}
  </tr>
</table>

<h2>Expéditeur (origine)</h2>
<p>
  {{shipment.origin.name}}<br/>
  {{shipment.origin.address1}}<br/>
  {{#if shipment.origin.address2}}{{shipment.origin.address2}}<br/>{{/if}}
  {{shipment.origin.city}}, {{shipment.origin.state}} {{shipment.origin.postalCode}}<br/>
  {{shipment.origin.country}}
</p>

<h2>Destinataire (destination)</h2>
<p>
  {{shipment.destination.name}}<br/>
  {{shipment.destination.address1}}<br/>
  {{#if shipment.destination.address2}}{{shipment.destination.address2}}<br/>{{/if}}
  {{shipment.destination.city}}, {{shipment.destination.state}} {{shipment.destination.postalCode}}<br/>
  {{shipment.destination.country}}
</p>

<h2>Transporteur</h2>
<table>
  <tr>
    <td><strong>Transporteur :</strong> {{carrier.name}}</td>
    {{#if carrier.mcNumber}}<td><strong>MC# :</strong> {{carrier.mcNumber}}</td>{{/if}}
    {{#if carrier.dotNumber}}<td><strong>DOT# :</strong> {{carrier.dotNumber}}</td>{{/if}}
  </tr>
  <tr>
    <td><strong>Contact :</strong> {{carrier.contactName}}</td>
    <td><strong>Téléphone :</strong> {{carrier.contactPhone}}</td>
    <td><strong>Email :</strong> {{carrier.contactEmail}}</td>
  </tr>
</table>

{{#if vehicle}}
<h2>Véhicule et chauffeur</h2>
<table>
  <tr>
    <td><strong>Camion :</strong> {{vehicle.plate}} ({{vehicle.type}})</td>
    {{#if trailer}}<td><strong>Remorque :</strong> {{trailer.plate}}</td>{{/if}}
    <td><strong>Chauffeur :</strong> {{driver.name}}</td>
    <td><strong>Téléphone :</strong> {{driver.phone}}</td>
  </tr>
</table>
{{/if}}

<h2>Client</h2>
<p>{{customer.name}} {{#if customer.contactEmail}}({{customer.contactEmail}}){{/if}}</p>

<h2>Détails du voyage</h2>
<table>
  <tr>
    <td><strong>Chargement :</strong> {{shipment.pickupDate}}</td>
    <td><strong>Déchargement :</strong> {{shipment.deliveryDate}}</td>
    <td><strong>Statut :</strong> {{shipment.status}}</td>
  </tr>
</table>

{{#if stops.length}}
<h2>Arrêts</h2>
<table>
  <tr><th>#</th><th>Type</th><th>Lieu</th><th>Ville/Région</th><th>Arrivée prévue</th><th>Instructions</th></tr>
  {{#each stops}}
  <tr>
    <td>{{this.sequenceNumber}}</td>
    <td>{{this.stopType}}</td>
    <td>{{this.location.name}}</td>
    <td>{{this.location.city}}, {{this.location.state}}</td>
    <td>{{this.estimatedArrival}}</td>
    <td>{{this.instructions}}</td>
  </tr>
  {{/each}}
</table>
{{/if}}

<h2>Commandes et articles</h2>
{{#each orders}}
<h3>Commande : {{this.orderNumber}} {{#if this.poNumber}}(Réf. client : {{this.poNumber}}){{/if}}</h3>
<table>
  <tr>
    <td><strong>Service :</strong> {{this.serviceLevel}}</td>
    <td><strong>Temp. :</strong> {{this.temperatureControl}}</td>
    <td><strong>Matières dangereuses :</strong> {{#if this.requiresHazmat}}OUI{{else}}Non{{/if}}</td>
  </tr>
</table>

{{#if this.trackableUnits.length}}
<p><strong>Unités :</strong></p>
<table>
  <tr><th>ID</th><th>Type</th><th>Barcode</th></tr>
  {{#each this.trackableUnits}}
  <tr>
    <td>{{this.identifier}}</td>
    <td>{{this.unitType}}</td>
    <td>{{this.barcode}}</td>
  </tr>
  {{/each}}
</table>
{{/if}}

{{#if this.lineItems.length}}
<p><strong>Lignes :</strong></p>
<table>
  <tr><th>SKU</th><th>Description</th><th>Qté</th><th>Poids</th><th>Dimensions</th><th>Danger</th></tr>
  {{#each this.lineItems}}
  <tr>
    <td>{{this.sku}}</td>
    <td>{{this.description}}</td>
    <td>{{this.quantity}}</td>
    <td>{{this.weight}} {{this.weightUnit}}</td>
    <td>{{this.length}}x{{this.width}}x{{this.height}} {{this.dimUnit}}</td>
    <td>{{#if this.hazmat}}YES{{else}}-{{/if}}</td>
  </tr>
  {{/each}}
</table>
{{/if}}
{{/each}}

<h2>Totaux</h2>
<table>
  <tr>
    <td><strong>Commandes :</strong> {{totals.orderCount}}</td>
    <td><strong>Unités :</strong> {{totals.unitCount}}</td>
    <td><strong>Articles :</strong> {{totals.itemCount}}</td>
    <td><strong>Poids total :</strong> {{totals.totalWeight}} kg</td>
  </tr>
</table>

{{#if specialInstructions}}
<h2>Instructions particulières</h2>
<p>{{specialInstructions}}</p>
{{/if}}

<h2>Signatures</h2>
<table>
  <tr>
    <td style="width:33%"><strong>Expéditeur :</strong><br/><br/><br/>_________________________<br/>Signature / Date</td>
    <td style="width:33%"><strong>Transporteur :</strong><br/><br/><br/>_________________________<br/>Signature / Date</td>
    <td style="width:33%"><strong>Destinataire :</strong><br/><br/><br/>_________________________<br/>Signature / Date</td>
  </tr>
</table>

<div style="text-align:center;margin-top:16px;font-size:10px;color:#757575;">
  Généré par {{branding.orgName}}
</div>
`;
