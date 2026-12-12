import type {
  FieldConfidence,
  GroundTruthAccuracyReport,
  InvoiceData,
  LineItem,
} from '../types/invoice';
import { round2 } from './validation';

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Normalize common invoice date formats (DD/MM/YYYY, MM/DD/YYYY, 15 Nov 2026, Nov 15, 2026) to YYYY-MM-DD.
 */
export function normalizeDateString(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;

  // Already ISO YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) {
    return `${iso[1]}-${pad2(Number(iso[2]))}-${pad2(Number(iso[3]))}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YYYY
  const numeric = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s);
  if (numeric) {
    const p1 = Number(numeric[1]);
    const p2 = Number(numeric[2]);
    let yr = Number(numeric[3]);
    if (yr < 100) yr += 2000;
    if (p1 > 12 && p2 <= 12) {
      return `${yr}-${pad2(p2)}-${pad2(p1)}`;
    }
    if (p2 > 12 && p1 <= 12) {
      return `${yr}-${pad2(p1)}-${pad2(p2)}`;
    }
    // Ambiguous: preserve DD/MM convention cleanly as YYYY-MM-DD
    return `${yr}-${pad2(p2)}-${pad2(p1)}`;
  }

  // "15 Nov 2026" or "15-Nov-2026"
  const dmyText = /^(\d{1,2})[\s-]+([A-Za-z]+)[,\s-]+(\d{4})$/.exec(s);
  if (dmyText) {
    const month = MONTHS[dmyText[2].toLowerCase()];
    if (month) {
      return `${dmyText[3]}-${pad2(month)}-${pad2(Number(dmyText[1]))}`;
    }
  }

  // "Nov 15, 2026"
  const mdyText = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (mdyText) {
    const month = MONTHS[mdyText[1].toLowerCase()];
    if (month) {
      return `${mdyText[3]}-${pad2(month)}-${pad2(Number(mdyText[2]))}`;
    }
  }

  return s;
}

export function normalizeCurrency(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  if (s === '$' || s.toUpperCase() === 'US$' || s.toUpperCase() === 'USD') return 'USD';
  if (s === '₹' || s.toUpperCase() === 'RS' || s.toUpperCase() === 'RS.' || s.toUpperCase() === 'INR') return 'INR';
  if (s === '€' || s.toUpperCase() === 'EUR') return 'EUR';
  if (s === '£' || s.toUpperCase() === 'GBP') return 'GBP';
  return s.toUpperCase().slice(0, 3);
}

export function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? round2(val) : null;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[,$\u20B9\u20AC\u00A3\s]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? round2(parsed) : null;
  }
  return null;
}

export function clampConfidence(val: unknown, fallback = 0.0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  if (val > 1 && val <= 100) return Math.round(val) / 100;
  return Math.max(0, Math.min(1, Math.round(val * 100) / 100));
}

export function computeOverallConfidence(conf: FieldConfidence): number {
  const weights: Array<[number, number]> = [
    [conf.vendorName, 1.5],
    [conf.invoiceNumber, 1.5],
    [conf.invoiceDate, 1.2],
    [conf.currency, 1.0],
    [conf.lineItems, 1.5],
    [conf.subtotal, 1.2],
    [conf.tax, 1.0],
    [conf.grandTotal, 1.8],
  ];
  let weightedSum = 0;
  let totalWeight = 0;
  for (const [score, weight] of weights) {
    if (typeof score === 'number' && Number.isFinite(score)) {
      weightedSum += score * weight;
      totalWeight += weight;
    }
  }
  return totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 100) / 100 : 0;
}

export function normalizeExtractedPayload(raw: Record<string, unknown>): {
  data: InvoiceData;
  confidence: FieldConfidence;
} {
  const rawItems = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const lineItems: LineItem[] = rawItems.map((item: unknown, idx: number) => {
    const obj = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    return {
      id: typeof obj.id === 'string' && obj.id ? obj.id : `li-${idx + 1}`,
      description: typeof obj.description === 'string' ? obj.description.trim() : '',
      hsnSac: typeof obj.hsnSac === 'string' && obj.hsnSac.trim() ? obj.hsnSac.trim() : null,
      quantity: toNullableNumber(obj.quantity),
      unitPrice: toNullableNumber(obj.unitPrice),
      taxRate: toNullableNumber(obj.taxRate),
      amount: toNullableNumber(obj.amount),
      confidence: clampConfidence(obj.confidence, 0.85),
    };
  });

  const data: InvoiceData = {
    vendorName: typeof raw.vendorName === 'string' && raw.vendorName.trim() ? raw.vendorName.trim() : null,
    vendorTaxId: typeof raw.vendorTaxId === 'string' && raw.vendorTaxId.trim() ? raw.vendorTaxId.trim() : null,
    vendorAddress: typeof raw.vendorAddress === 'string' && raw.vendorAddress.trim() ? raw.vendorAddress.trim() : null,
    invoiceNumber: typeof raw.invoiceNumber === 'string' && raw.invoiceNumber.trim() ? raw.invoiceNumber.trim() : null,
    invoiceDate: normalizeDateString(typeof raw.invoiceDate === 'string' ? raw.invoiceDate : null),
    dueDate: normalizeDateString(typeof raw.dueDate === 'string' ? raw.dueDate : null),
    purchaseOrderNumber:
      typeof raw.purchaseOrderNumber === 'string' && raw.purchaseOrderNumber.trim()
        ? raw.purchaseOrderNumber.trim()
        : null,
    currency: normalizeCurrency(typeof raw.currency === 'string' ? raw.currency : null),
    lineItems,
    subtotal: toNullableNumber(raw.subtotal),
    tax: toNullableNumber(raw.tax),
    cgst: toNullableNumber(raw.cgst),
    sgst: toNullableNumber(raw.sgst),
    igst: toNullableNumber(raw.igst),
    discount: toNullableNumber(raw.discount),
    additionalCharges: toNullableNumber(raw.additionalCharges),
    grandTotal: toNullableNumber(raw.grandTotal),
    notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : null,
  };

  const rawConf = (typeof raw.fieldConfidence === 'object' && raw.fieldConfidence !== null
    ? raw.fieldConfidence
    : {}) as Record<string, unknown>;

  const avgLineConf =
    lineItems.length > 0
      ? lineItems.reduce((acc, it) => acc + (it.confidence ?? 0.85), 0) / lineItems.length
      : 0;

  const confidence: FieldConfidence = {
    vendorName: clampConfidence(rawConf.vendorName, data.vendorName ? 0.9 : 0),
    vendorTaxId: clampConfidence(rawConf.vendorTaxId, data.vendorTaxId ? 0.88 : 0),
    invoiceNumber: clampConfidence(rawConf.invoiceNumber, data.invoiceNumber ? 0.92 : 0),
    invoiceDate: clampConfidence(rawConf.invoiceDate, data.invoiceDate ? 0.9 : 0),
    dueDate: clampConfidence(rawConf.dueDate, data.dueDate ? 0.88 : 0),
    purchaseOrderNumber: clampConfidence(rawConf.purchaseOrderNumber, data.purchaseOrderNumber ? 0.85 : 0),
    currency: clampConfidence(rawConf.currency, data.currency ? 0.95 : 0),
    lineItems: clampConfidence(rawConf.lineItems, Math.round(avgLineConf * 100) / 100),
    subtotal: clampConfidence(rawConf.subtotal, data.subtotal !== null ? 0.9 : 0),
    tax: clampConfidence(rawConf.tax, data.tax !== null ? 0.9 : 0),
    cgst: clampConfidence(rawConf.cgst, data.cgst !== null ? 0.9 : 0),
    sgst: clampConfidence(rawConf.sgst, data.sgst !== null ? 0.9 : 0),
    igst: clampConfidence(rawConf.igst, data.igst !== null ? 0.9 : 0),
    discount: clampConfidence(rawConf.discount, data.discount !== null ? 0.88 : 0),
    additionalCharges: clampConfidence(rawConf.additionalCharges, data.additionalCharges !== null ? 0.88 : 0),
    grandTotal: clampConfidence(rawConf.grandTotal, data.grandTotal !== null ? 0.94 : 0),
  };

  return { data, confidence };
}

export function evaluateAgainstGroundTruth(
  slug: string,
  expected: InvoiceData,
  extracted: InvoiceData
): GroundTruthAccuracyReport {
  const scalarFields: Array<keyof InvoiceData> = [
    'vendorName',
    'invoiceNumber',
    'invoiceDate',
    'dueDate',
    'purchaseOrderNumber',
    'currency',
    'subtotal',
    'tax',
    'cgst',
    'sgst',
    'igst',
    'discount',
    'additionalCharges',
    'grandTotal',
  ];

  const fieldResults: GroundTruthAccuracyReport['fieldResults'] = [];
  let matchedFields = 0;

  for (const field of scalarFields) {
    const expVal = expected[field] ?? null;
    const extVal = extracted[field] ?? null;
    let matched = false;
    if (typeof expVal === 'number' && typeof extVal === 'number') {
      matched = Math.abs(expVal - extVal) <= 0.01;
    } else if (typeof expVal === 'string' && typeof extVal === 'string') {
      matched = expVal.trim().toLowerCase() === extVal.trim().toLowerCase();
    } else {
      matched = expVal === extVal;
    }
    if (matched) matchedFields += 1;
    fieldResults.push({
      field: String(field),
      expected: expVal,
      extracted: extVal,
      matched,
    });
  }

  // Line items count & total check
  const countMatch = expected.lineItems.length === extracted.lineItems.length;
  if (countMatch) matchedFields += 1;
  fieldResults.push({
    field: 'lineItems.length',
    expected: expected.lineItems.length,
    extracted: extracted.lineItems.length,
    matched: countMatch,
  });

  const totalFields = fieldResults.length;
  const accuracyPercent = totalFields > 0 ? Math.round((matchedFields / totalFields) * 1000) / 10 : 0;

  return {
    slug,
    matchedFields,
    totalFields,
    accuracyPercent,
    fieldResults,
  };
}
