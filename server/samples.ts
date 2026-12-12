import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { InvoiceData, SampleInvoiceMeta } from '../src/types/invoice';

export interface GroundTruthSampleEntry extends SampleInvoiceMeta {
  groundTruth: InvoiceData;
}

let cachedSamples: GroundTruthSampleEntry[] | null = null;

export function loadGroundTruthSamples(): GroundTruthSampleEntry[] {
  if (cachedSamples) return cachedSamples;
  const gtPath = path.resolve(process.cwd(), 'samples', 'ground_truth.json');
  const raw = fs.readFileSync(gtPath, 'utf-8');
  const parsed = JSON.parse(raw) as { samples: GroundTruthSampleEntry[] };
  cachedSamples = parsed.samples;
  return cachedSamples;
}

export function getSampleBySlug(slug: string): GroundTruthSampleEntry | undefined {
  return loadGroundTruthSamples().find((s) => s.slug === slug);
}

export function formatSamplePlainText(sample: GroundTruthSampleEntry): string {
  const gt = sample.groundTruth;
  const lines: string[] = [
    `TAX INVOICE / COMMERCIAL INVOICE`,
    `Vendor: ${gt.vendorName}`,
    gt.vendorTaxId ? `Tax ID / GSTIN: ${gt.vendorTaxId}` : '',
    gt.vendorAddress ? `Address: ${gt.vendorAddress}` : '',
    `Invoice Number: ${gt.invoiceNumber}`,
    `Invoice Date: ${gt.invoiceDate}`,
    `Due Date: ${gt.dueDate}`,
    `PO Number: ${gt.purchaseOrderNumber}`,
    `Currency: ${gt.currency}`,
    `--------------------------------------------------`,
    `LINE ITEMS:`,
    ...gt.lineItems.map(
      (item, idx) =>
        `${idx + 1}. ${item.description}${item.hsnSac ? ` [HSN: ${item.hsnSac}]` : ''} | Qty: ${item.quantity} x ${item.unitPrice?.toFixed(2)} = ${item.amount?.toFixed(2)}`
    ),
    `--------------------------------------------------`,
    `Subtotal: ${gt.subtotal?.toFixed(2)} ${gt.currency}`,
    gt.cgst !== null ? `CGST: ${gt.cgst.toFixed(2)} ${gt.currency}` : '',
    gt.sgst !== null ? `SGST: ${gt.sgst.toFixed(2)} ${gt.currency}` : '',
    gt.igst !== null ? `IGST: ${gt.igst.toFixed(2)} ${gt.currency}` : '',
    gt.tax !== null ? `Total Tax: ${gt.tax.toFixed(2)} ${gt.currency}` : '',
    gt.discount !== null ? `Discount: -${gt.discount.toFixed(2)} ${gt.currency}` : '',
    gt.additionalCharges !== null ? `Additional Charges: ${gt.additionalCharges.toFixed(2)} ${gt.currency}` : '',
    `GRAND TOTAL: ${gt.grandTotal?.toFixed(2)} ${gt.currency}`,
    gt.notes ? `Notes: ${gt.notes}` : '',
  ].filter(Boolean);

  return lines.join('\n');
}

/**
 * Generates an authentic, cleanly formatted PDF (including multi-page PDFs when lineItems > 4)
 * for any sample invoice using pdf-lib.
 */
export async function generateSamplePdfBuffer(sample: GroundTruthSampleEntry): Promise<Buffer> {
  const gt = sample.groundTruth;
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const navy = rgb(0.06, 0.1, 0.18);
  const slate = rgb(0.28, 0.34, 0.44);
  const darkText = rgb(0.1, 0.14, 0.22);
  const borderGray = rgb(0.84, 0.87, 0.91);

  const page1 = pdfDoc.addPage([612, 792]);
  let y = 740;

  // Header band
  page1.drawRectangle({
    x: 44,
    y: y - 10,
    width: 524,
    height: 46,
    color: navy,
  });

  page1.drawText(gt.vendorName ?? 'Vendor Invoice', {
    x: 56,
    y: y + 10,
    size: 14,
    font: fontBold,
    color: rgb(0.64, 0.9, 0.21), // Lime accent
  });

  page1.drawText('INVOICE', {
    x: 492,
    y: y + 10,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  y -= 36;
  if (gt.vendorAddress) {
    page1.drawText(gt.vendorAddress, { x: 44, y, size: 9.5, font: fontRegular, color: slate });
    y -= 14;
  }
  if (gt.vendorTaxId) {
    page1.drawText(`Tax ID / GSTIN: ${gt.vendorTaxId}`, { x: 44, y, size: 9.5, font: fontBold, color: darkText });
    y -= 20;
  }

  // Metadata grid
  const metaRows: Array<[string, string]> = [
    ['Invoice Number:', gt.invoiceNumber ?? ''],
    ['Invoice Date:', gt.invoiceDate ?? ''],
    ['Due Date:', gt.dueDate ?? ''],
    ['PO Number:', gt.purchaseOrderNumber ?? ''],
    ['Currency:', gt.currency ?? ''],
  ];

  let metaY = y;
  for (const [label, val] of metaRows) {
    page1.drawText(label, { x: 44, y: metaY, size: 9.5, font: fontBold, color: slate });
    page1.drawText(val, { x: 145, y: metaY, size: 9.5, font: fontRegular, color: darkText });
    metaY -= 15;
  }

  y = metaY - 16;

  const drawTableHeader = (pg: typeof page1, topY: number) => {
    pg.drawRectangle({ x: 44, y: topY - 4, width: 524, height: 22, color: rgb(0.95, 0.96, 0.98) });
    pg.drawText('Description', { x: 50, y: topY + 3, size: 9, font: fontBold, color: navy });
    pg.drawText('HSN/SAC', { x: 295, y: topY + 3, size: 9, font: fontBold, color: navy });
    pg.drawText('Qty', { x: 365, y: topY + 3, size: 9, font: fontBold, color: navy });
    pg.drawText('Unit Price', { x: 415, y: topY + 3, size: 9, font: fontBold, color: navy });
    pg.drawText('Amount', { x: 498, y: topY + 3, size: 9, font: fontBold, color: navy });
    return topY - 24;
  };

  let activePage = page1;
  y = drawTableHeader(activePage, y);

  // Split line items cleanly onto page 2 if > 4 items to produce true multi-page PDF
  for (let i = 0; i < gt.lineItems.length; i++) {
    if (i === 4) {
      activePage.drawText('Continued on Page 2...', {
        x: 44,
        y: 64,
        size: 9,
        font: fontRegular,
        color: slate,
      });
      activePage = pdfDoc.addPage([612, 792]);
      activePage.drawText(`${gt.vendorName} — Invoice ${gt.invoiceNumber} (Page 2 of 2)`, {
        x: 44,
        y: 745,
        size: 11,
        font: fontBold,
        color: navy,
      });
      y = drawTableHeader(activePage, 710);
    }

    const item = gt.lineItems[i];
    const desc = item.description.length > 44 ? `${item.description.slice(0, 41)}...` : item.description;
    activePage.drawText(desc, { x: 50, y, size: 9.5, font: fontRegular, color: darkText });
    activePage.drawText(item.hsnSac ?? '-', { x: 295, y, size: 9, font: fontRegular, color: slate });
    activePage.drawText(String(item.quantity ?? ''), { x: 365, y, size: 9.5, font: fontRegular, color: darkText });
    activePage.drawText(item.unitPrice !== null ? item.unitPrice.toFixed(2) : '', {
      x: 415,
      y,
      size: 9.5,
      font: fontRegular,
      color: darkText,
    });
    activePage.drawText(item.amount !== null ? item.amount.toFixed(2) : '', {
      x: 498,
      y,
      size: 9.5,
      font: fontBold,
      color: darkText,
    });
    activePage.drawLine({
      start: { x: 44, y: y - 7 },
      end: { x: 568, y: y - 7 },
      thickness: 0.5,
      color: borderGray,
    });
    y -= 24;
  }

  y -= 14;
  const totals: Array<[string, number | null | undefined, boolean]> = [
    ['Subtotal', gt.subtotal, false],
    ['CGST (9%)', gt.cgst, false],
    ['SGST (9%)', gt.sgst, false],
    ['IGST', gt.igst, false],
    ['Tax', gt.tax, false],
    ['Discount', gt.discount !== null && gt.discount !== undefined ? -gt.discount : null, false],
    ['Additional Charges', gt.additionalCharges, false],
    [`Grand Total (${gt.currency})`, gt.grandTotal, true],
  ];

  for (const [label, val, bold] of totals) {
    if (val === null || val === undefined) continue;
    activePage.drawText(label, {
      x: 340,
      y,
      size: bold ? 11 : 9.5,
      font: bold ? fontBold : fontRegular,
      color: bold ? navy : slate,
    });
    activePage.drawText(val.toFixed(2), {
      x: 498,
      y,
      size: bold ? 11 : 9.5,
      font: bold ? fontBold : fontRegular,
      color: bold ? navy : darkText,
    });
    y -= bold ? 22 : 16;
  }

  if (gt.notes) {
    activePage.drawText(`Notes: ${gt.notes}`, {
      x: 44,
      y: Math.max(54, y - 18),
      size: 8.5,
      font: fontRegular,
      color: slate,
    });
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
