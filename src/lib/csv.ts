import type { InvoiceRecord } from '../types/invoice';

/**
 * Protects CSV consumers (Excel, Google Sheets, LibreOffice Calc) from
 * CSV formula injection by prefixing leading =, +, -, @, tab, or CR with an apostrophe.
 * Numeric strings such as "-12.50" are preserved safely or escaped if non-numeric.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  let str = String(value);

  // Neutralize formula prefixes (unless it's strictly a valid negative decimal number like -12.50)
  const isStrictNegativeNumber = /^-\d+(\.\d+)?$/.test(str.trim());
  if (!isStrictNegativeNumber && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // RFC 4180 quoting if cell contains comma, double-quote, or newline
  if (/[",\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatCsvDecimal(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '';
  return val.toFixed(2);
}

export function formatCsvDate(val: string | null | undefined): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return trimmed;
}

const SINGLE_INVOICE_COLUMNS = [
  'Invoice ID',
  'Status',
  'Is Corrected',
  'Vendor Name',
  'Vendor Tax ID',
  'Invoice Number',
  'Invoice Date',
  'Due Date',
  'PO Number',
  'Currency',
  'Line #',
  'Line Description',
  'HSN/SAC',
  'Quantity',
  'Unit Price',
  'Line Amount',
  'Subtotal',
  'Tax',
  'CGST',
  'SGST',
  'IGST',
  'Discount',
  'Additional Charges',
  'Grand Total',
  'Overall Confidence (%)',
] as const;

export function buildSingleInvoiceCsv(record: InvoiceRecord): string {
  const d = record.currentData;
  const rows: string[] = [SINGLE_INVOICE_COLUMNS.map(sanitizeCsvCell).join(',')];

  const items = d.lineItems.length > 0 ? d.lineItems : [
    {
      id: 'empty',
      description: '',
      hsnSac: null,
      quantity: null,
      unitPrice: null,
      amount: null,
    },
  ];

  items.forEach((item, index) => {
    const cells = [
      record.id,
      record.status,
      record.isCorrected ? 'Yes' : 'No',
      d.vendorName ?? '',
      d.vendorTaxId ?? '',
      d.invoiceNumber ?? '',
      formatCsvDate(d.invoiceDate),
      formatCsvDate(d.dueDate),
      d.purchaseOrderNumber ?? '',
      d.currency ?? '',
      index + 1,
      item.description ?? '',
      item.hsnSac ?? '',
      item.quantity !== null && item.quantity !== undefined ? String(item.quantity) : '',
      formatCsvDecimal(item.unitPrice),
      formatCsvDecimal(item.amount),
      formatCsvDecimal(d.subtotal),
      formatCsvDecimal(d.tax),
      formatCsvDecimal(d.cgst),
      formatCsvDecimal(d.sgst),
      formatCsvDecimal(d.igst),
      formatCsvDecimal(d.discount),
      formatCsvDecimal(d.additionalCharges),
      formatCsvDecimal(d.grandTotal),
      Math.round(record.overallConfidence * 100),
    ];
    rows.push(cells.map(sanitizeCsvCell).join(','));
  });

  return rows.join('\r\n');
}

const BULK_INVOICE_COLUMNS = [
  'Invoice ID',
  'File Name',
  'Status',
  'Is Corrected',
  'Vendor Name',
  'Vendor Tax ID',
  'Invoice Number',
  'Invoice Date',
  'Due Date',
  'PO Number',
  'Currency',
  'Line Item Count',
  'Subtotal',
  'Tax',
  'CGST',
  'SGST',
  'IGST',
  'Discount',
  'Additional Charges',
  'Grand Total',
  'Overall Confidence (%)',
  'Issue Count',
  'Created At',
] as const;

export function buildBulkInvoicesCsv(records: InvoiceRecord[]): string {
  const rows: string[] = [BULK_INVOICE_COLUMNS.map(sanitizeCsvCell).join(',')];

  for (const record of records) {
    const d = record.currentData;
    const cells = [
      record.id,
      record.fileName,
      record.status,
      record.isCorrected ? 'Yes' : 'No',
      d.vendorName ?? '',
      d.vendorTaxId ?? '',
      d.invoiceNumber ?? '',
      formatCsvDate(d.invoiceDate),
      formatCsvDate(d.dueDate),
      d.purchaseOrderNumber ?? '',
      d.currency ?? '',
      d.lineItems.length,
      formatCsvDecimal(d.subtotal),
      formatCsvDecimal(d.tax),
      formatCsvDecimal(d.cgst),
      formatCsvDecimal(d.sgst),
      formatCsvDecimal(d.igst),
      formatCsvDecimal(d.discount),
      formatCsvDecimal(d.additionalCharges),
      formatCsvDecimal(d.grandTotal),
      Math.round(record.overallConfidence * 100),
      record.validation.issues.length,
      record.createdAt,
    ];
    rows.push(cells.map(sanitizeCsvCell).join(','));
  }

  return rows.join('\r\n');
}
