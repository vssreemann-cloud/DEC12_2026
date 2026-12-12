import type {
  FieldConfidence,
  InvoiceData,
  ValidationIssue,
  ValidationResult,
  ValidationStatus,
} from '../types/invoice';

export const DEFAULT_TOLERANCE = 0.05;
export const DEFAULT_CONFIDENCE_THRESHOLD = 0.75;

const VALID_CURRENCIES = new Set([
  'USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'SGD', 'AED', 'CHF', 'CNY', 'HKD',
]);

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Parse normalized or human-readable invoice date string into UTC timestamp (ms)
 * Returns null if unparseable or out of sane calendar range.
 */
export function parseInvoiceDateMs(raw: string | null | undefined): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return validateCalendarDate(year, month, day);
  }

  // Slash or dash numeric: DD/MM/YYYY or MM/DD/YYYY or DD-MM-YYYY
  const slashMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(trimmed);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;
    // If first part > 12, it must be DD/MM/YYYY; if second > 12, MM/DD/YYYY; else prefer DD/MM/YYYY if ambiguous
    if (p1 > 12) {
      return validateCalendarDate(year, p2, p1);
    }
    if (p2 > 12) {
      return validateCalendarDate(year, p1, p2);
    }
    return validateCalendarDate(year, p2, p1);
  }

  // Fallback native Date parse for "15 Nov 2026" / "Nov 15, 2026"
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    const y = d.getUTCFullYear();
    if (y >= 1990 && y <= 2100) return parsed;
  }
  return null;
}

function validateCalendarDate(year: number, month: number, day: number): number | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

export interface ExistingInvoiceSummary {
  id: string;
  fileHash: string;
  invoiceNumber: string | null;
  vendorName: string | null;
  createdAt: string;
}

export interface ValidateInvoiceOptions {
  tolerance?: number;
  confidenceThreshold?: number;
  duplicateCheckEnabled?: boolean;
  currentInvoiceId?: string;
  fileHash?: string;
  existingInvoices?: ExistingInvoiceSummary[];
  rawText?: string | null;
}

export function normalizeTextKey(v: string | null | undefined): string {
  return (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function validateInvoice(
  data: InvoiceData,
  confidence: FieldConfidence,
  options: ValidateInvoiceOptions = {}
): ValidationResult {
  const tolerance = isFiniteNumber(options.tolerance) && options.tolerance >= 0
    ? options.tolerance
    : DEFAULT_TOLERANCE;
  const confThreshold = isFiniteNumber(options.confidenceThreshold)
    ? options.confidenceThreshold
    : DEFAULT_CONFIDENCE_THRESHOLD;
  const duplicateCheckEnabled = options.duplicateCheckEnabled !== false;

  const issues: ValidationIssue[] = [];
  const missingFields: string[] = [];
  const lowConfidenceFields: string[] = [];
  const duplicateMatches: ValidationResult['duplicateMatches'] = [];

  let totalChecks = 0;
  let passedChecks = 0;

  // 1. Required critical fields check
  const requiredChecks: Array<{ key: keyof InvoiceData; label: string }> = [
    { key: 'vendorName', label: 'Vendor Name' },
    { key: 'invoiceNumber', label: 'Invoice Number' },
    { key: 'invoiceDate', label: 'Invoice Date' },
    { key: 'currency', label: 'Currency' },
    { key: 'grandTotal', label: 'Grand Total' },
  ];

  for (const req of requiredChecks) {
    totalChecks += 1;
    const val = data[req.key];
    const isPresent =
      req.key === 'grandTotal'
        ? isFiniteNumber(val)
        : typeof val === 'string' && val.trim().length > 0;
    if (!isPresent) {
      missingFields.push(req.label);
      issues.push({
        code: `MISSING_${String(req.key).toUpperCase()}`,
        category: 'missing_field',
        severity: 'error',
        field: String(req.key),
        message: `Missing required field: ${req.label}`,
        explanation: `${req.label} could not be extracted or is blank. Populate this field before approving.`,
        expectedValue: 'Non-empty value',
        actualValue: null,
      });
    } else {
      passedChecks += 1;
    }
  }

  // Line items presence check
  totalChecks += 1;
  if (!Array.isArray(data.lineItems) || data.lineItems.length === 0) {
    missingFields.push('Line Items');
    issues.push({
      code: 'MISSING_LINE_ITEMS',
      category: 'missing_field',
      severity: 'error',
      field: 'lineItems',
      message: 'No line items extracted',
      explanation: 'At least one line item with description and amount is required for financial verification.',
      expectedValue: '>= 1 line item',
      actualValue: 0,
    });
  } else {
    passedChecks += 1;
  }

  // 2. Line-item arithmetic (quantity * unitPrice = amount)
  let lineItemsSum = 0;
  let validLineAmountCount = 0;

  for (let idx = 0; idx < (data.lineItems ?? []).length; idx++) {
    const item = data.lineItems[idx];
    const rowLabel = `Line Item #${idx + 1}`;
    if (isFiniteNumber(item.amount)) {
      lineItemsSum += item.amount;
      validLineAmountCount += 1;
    }

    if (isFiniteNumber(item.quantity) && isFiniteNumber(item.unitPrice) && isFiniteNumber(item.amount)) {
      totalChecks += 1;
      const expectedAmount = round2(item.quantity * item.unitPrice);
      const diff = Math.abs(expectedAmount - item.amount);
      if (diff > tolerance) {
        issues.push({
          code: `LINE_ITEM_MATH_${idx + 1}`,
          category: 'line_item_math',
          severity: 'error',
          field: `lineItems[${idx}].amount`,
          message: `${rowLabel} arithmetic mismatch`,
          explanation: `"${item.description || rowLabel}": ${item.quantity} × ${item.unitPrice.toFixed(2)} equals ${expectedAmount.toFixed(2)}, but amount is ${item.amount.toFixed(2)} (difference ${diff.toFixed(2)} > tolerance ${tolerance.toFixed(2)}).`,
          expectedValue: expectedAmount,
          actualValue: item.amount,
        });
      } else {
        passedChecks += 1;
      }
    } else if (!isFiniteNumber(item.amount)) {
      totalChecks += 1;
      issues.push({
        code: `LINE_ITEM_MISSING_AMOUNT_${idx + 1}`,
        category: 'missing_field',
        severity: 'warning',
        field: `lineItems[${idx}].amount`,
        message: `${rowLabel} is missing line amount`,
        explanation: `"${item.description || rowLabel}" does not have a numeric line amount.`,
      });
    }

    if (isFiniteNumber(item.confidence) && item.confidence < confThreshold) {
      lowConfidenceFields.push(`Line Item #${idx + 1}`);
    }
  }

  const computedSubtotal = validLineAmountCount > 0 ? round2(lineItemsSum) : null;

  // 3. Subtotal reconciliation
  if (computedSubtotal !== null && isFiniteNumber(data.subtotal)) {
    totalChecks += 1;
    const diff = Math.abs(computedSubtotal - data.subtotal);
    if (diff > tolerance) {
      issues.push({
        code: 'SUBTOTAL_MISMATCH',
        category: 'subtotal_mismatch',
        severity: 'error',
        field: 'subtotal',
        message: 'Subtotal does not match sum of line items',
        explanation: `Line items sum to ${computedSubtotal.toFixed(2)}, whereas extracted subtotal is ${data.subtotal.toFixed(2)} (difference ${diff.toFixed(2)} exceeds tolerance ${tolerance.toFixed(2)}).`,
        expectedValue: computedSubtotal,
        actualValue: data.subtotal,
      });
    } else {
      passedChecks += 1;
    }
  }

  // 4. Tax & GST validation (never assume universal tax rates)
  const cgst = isFiniteNumber(data.cgst) ? data.cgst : 0;
  const sgst = isFiniteNumber(data.sgst) ? data.sgst : 0;
  const igst = isFiniteNumber(data.igst) ? data.igst : 0;
  const hasGstComponents =
    isFiniteNumber(data.cgst) || isFiniteNumber(data.sgst) || isFiniteNumber(data.igst);
  const gstSum = round2(cgst + sgst + igst);
  const explicitTax = isFiniteNumber(data.tax) ? data.tax : null;

  if (hasGstComponents) {
    // Check intra-state vs inter-state conflict
    if ((cgst > 0 || sgst > 0) && igst > 0) {
      totalChecks += 1;
      issues.push({
        code: 'GST_MIXED_INTRA_INTER',
        category: 'tax_mismatch',
        severity: 'warning',
        field: 'igst',
        message: 'Both CGST/SGST and IGST are non-zero',
        explanation: `Under Indian GST rules, intra-state supply uses CGST+SGST while inter-state supply uses IGST. Verify whether this invoice mixes supply types.`,
        expectedValue: 'Either CGST+SGST or IGST',
        actualValue: `CGST ${cgst.toFixed(2)}, SGST ${sgst.toFixed(2)}, IGST ${igst.toFixed(2)}`,
      });
    }

    // Check CGST == SGST symmetry when both are used
    if (cgst > 0 && sgst > 0 && Math.abs(cgst - sgst) > tolerance) {
      totalChecks += 1;
      issues.push({
        code: 'GST_CGST_SGST_ASYMMETRY',
        category: 'tax_mismatch',
        severity: 'warning',
        field: 'sgst',
        message: 'CGST and SGST amounts differ',
        explanation: `CGST (${cgst.toFixed(2)}) and SGST (${sgst.toFixed(2)}) are normally equal halves of intra-state GST.`,
        expectedValue: cgst,
        actualValue: sgst,
      });
    }

    // Reconcile GST component sum vs explicit tax field if both present
    if (explicitTax !== null) {
      totalChecks += 1;
      const taxDiff = Math.abs(gstSum - explicitTax);
      if (taxDiff > tolerance) {
        issues.push({
          code: 'GST_TOTAL_TAX_MISMATCH',
          category: 'tax_mismatch',
          severity: 'error',
          field: 'tax',
          message: 'Tax total does not equal CGST + SGST + IGST',
          explanation: `Sum of GST components (${gstSum.toFixed(2)}) does not match total tax (${explicitTax.toFixed(2)}).`,
          expectedValue: gstSum,
          actualValue: explicitTax,
        });
      } else {
        passedChecks += 1;
      }
    }
  }

  const computedEffectiveTax = hasGstComponents && (explicitTax === null || gstSum > 0)
    ? (explicitTax !== null && Math.abs(gstSum - explicitTax) <= tolerance ? explicitTax : (gstSum > 0 ? gstSum : explicitTax ?? 0))
    : (explicitTax ?? 0);

  // 5. Grand Total reconciliation
  const baseSubtotal = isFiniteNumber(data.subtotal)
    ? data.subtotal
    : computedSubtotal;
  const discount = isFiniteNumber(data.discount) ? data.discount : 0;
  const additionalCharges = isFiniteNumber(data.additionalCharges) ? data.additionalCharges : 0;

  let computedGrandTotal: number | null = null;
  if (baseSubtotal !== null) {
    computedGrandTotal = round2(baseSubtotal + computedEffectiveTax + additionalCharges - discount);
    if (isFiniteNumber(data.grandTotal)) {
      totalChecks += 1;
      const totalDiff = Math.abs(computedGrandTotal - data.grandTotal);
      if (totalDiff > tolerance) {
        issues.push({
          code: 'GRAND_TOTAL_MISMATCH',
          category: 'grand_total_mismatch',
          severity: 'error',
          field: 'grandTotal',
          message: 'Grand total calculation mismatch',
          explanation: `Subtotal (${baseSubtotal.toFixed(2)}) + Tax (${computedEffectiveTax.toFixed(2)}) + Additional Charges (${additionalCharges.toFixed(2)}) − Discount (${discount.toFixed(2)}) = ${computedGrandTotal.toFixed(2)}, but Grand Total is ${data.grandTotal.toFixed(2)} (difference ${totalDiff.toFixed(2)} > tolerance ${tolerance.toFixed(2)}).`,
          expectedValue: computedGrandTotal,
          actualValue: data.grandTotal,
        });
      } else {
        passedChecks += 1;
      }
    }
  }

  // Negative amount guardrails
  if (isFiniteNumber(data.grandTotal) && data.grandTotal < 0) {
    totalChecks += 1;
    issues.push({
      code: 'NEGATIVE_GRAND_TOTAL',
      category: 'grand_total_mismatch',
      severity: 'error',
      field: 'grandTotal',
      message: 'Grand total is negative',
      explanation: 'Invoice grand total cannot be negative unless it is explicitly a credit note.',
      expectedValue: '>= 0',
      actualValue: data.grandTotal,
    });
  }

  // 6. Date validation & consistency
  const invoiceDateMs = parseInvoiceDateMs(data.invoiceDate);
  const dueDateMs = parseInvoiceDateMs(data.dueDate);

  if (data.invoiceDate) {
    totalChecks += 1;
    if (invoiceDateMs === null) {
      issues.push({
        code: 'INVALID_INVOICE_DATE',
        category: 'date_inconsistency',
        severity: 'error',
        field: 'invoiceDate',
        message: 'Invalid invoice date format',
        explanation: `Could not parse invoice date "${data.invoiceDate}". Use YYYY-MM-DD format.`,
        expectedValue: 'YYYY-MM-DD',
        actualValue: data.invoiceDate,
      });
    } else {
      passedChecks += 1;
    }
  }

  if (data.dueDate) {
    totalChecks += 1;
    if (dueDateMs === null) {
      issues.push({
        code: 'INVALID_DUE_DATE',
        category: 'date_inconsistency',
        severity: 'warning',
        field: 'dueDate',
        message: 'Invalid due date format',
        explanation: `Could not parse due date "${data.dueDate}". Use YYYY-MM-DD format.`,
        expectedValue: 'YYYY-MM-DD',
        actualValue: data.dueDate,
      });
    } else if (invoiceDateMs !== null && dueDateMs < invoiceDateMs) {
      issues.push({
        code: 'DUE_DATE_BEFORE_INVOICE_DATE',
        category: 'date_inconsistency',
        severity: 'error',
        field: 'dueDate',
        message: 'Due date precedes invoice date',
        explanation: `Due date (${data.dueDate}) is earlier than invoice date (${data.invoiceDate}).`,
        expectedValue: `>= ${data.invoiceDate}`,
        actualValue: data.dueDate,
      });
    } else {
      passedChecks += 1;
    }
  }

  // 7. Currency validation
  if (data.currency) {
    totalChecks += 1;
    const upper = data.currency.trim().toUpperCase();
    if (!VALID_CURRENCIES.has(upper)) {
      issues.push({
        code: 'UNRECOGNIZED_CURRENCY',
        category: 'currency_inconsistency',
        severity: 'warning',
        field: 'currency',
        message: `Unrecognized currency code "${data.currency}"`,
        explanation: `Expected a standard 3-letter ISO-4217 currency code (e.g., USD, INR, EUR, GBP).`,
        expectedValue: 'ISO-4217 code',
        actualValue: data.currency,
      });
    } else {
      passedChecks += 1;
      // Check mixed currency symbols in raw text if available
      if (options.rawText) {
        const hasRupee = /₹/.test(options.rawText);
        const hasEuro = /€/.test(options.rawText);
        const hasPound = /£/.test(options.rawText);
        const hasDollar = /(?:^|[\s:])\$[0-9]/.test(options.rawText);
        const symbolCount = [hasRupee, hasEuro, hasPound, hasDollar].filter(Boolean).length;
        if (symbolCount > 1) {
          issues.push({
            code: 'MIXED_CURRENCY_SYMBOLS',
            category: 'currency_inconsistency',
            severity: 'warning',
            field: 'currency',
            message: 'Multiple currency symbols detected in source text',
            explanation: `The document text contains multiple currency symbols while extracted currency is ${upper}. Confirm currency conversion or line amounts.`,
          });
        }
      }
    }
  }

  // 8. Duplicate invoice detection
  if (duplicateCheckEnabled && options.existingInvoices && options.existingInvoices.length > 0) {
    const currentVendor = normalizeTextKey(data.vendorName);
    const currentInvNo = normalizeTextKey(data.invoiceNumber);

    for (const other of options.existingInvoices) {
      if (options.currentInvoiceId && other.id === options.currentInvoiceId) continue;

      if (options.fileHash && other.fileHash === options.fileHash) {
        duplicateMatches.push({
          id: other.id,
          invoiceNumber: other.invoiceNumber,
          vendorName: other.vendorName,
          createdAt: other.createdAt,
          reason: 'file_hash',
        });
        continue;
      }

      if (
        currentInvNo &&
        currentVendor &&
        normalizeTextKey(other.invoiceNumber) === currentInvNo &&
        normalizeTextKey(other.vendorName) === currentVendor
      ) {
        duplicateMatches.push({
          id: other.id,
          invoiceNumber: other.invoiceNumber,
          vendorName: other.vendorName,
          createdAt: other.createdAt,
          reason: 'invoice_number_vendor',
        });
      }
    }

    if (duplicateMatches.length > 0) {
      issues.push({
        code: 'DUPLICATE_INVOICE',
        category: 'duplicate_invoice',
        severity: 'warning',
        field: 'invoiceNumber',
        message: `Potential duplicate invoice detected (${duplicateMatches.length} match${duplicateMatches.length > 1 ? 'es' : ''})`,
        explanation: `Matches existing invoice ${duplicateMatches[0].invoiceNumber || duplicateMatches[0].id} from ${duplicateMatches[0].vendorName || 'same vendor'} (${duplicateMatches[0].reason === 'file_hash' ? 'identical source file' : 'same vendor and invoice number'}).`,
      });
    }
  }

  // 9. Low-confidence field warnings
  const confidenceCheckFields: Array<{ key: keyof FieldConfidence; label: string; valuePresent: boolean }> = [
    { key: 'vendorName', label: 'Vendor Name', valuePresent: Boolean(data.vendorName) },
    { key: 'invoiceNumber', label: 'Invoice Number', valuePresent: Boolean(data.invoiceNumber) },
    { key: 'invoiceDate', label: 'Invoice Date', valuePresent: Boolean(data.invoiceDate) },
    { key: 'currency', label: 'Currency', valuePresent: Boolean(data.currency) },
    { key: 'subtotal', label: 'Subtotal', valuePresent: isFiniteNumber(data.subtotal) },
    { key: 'tax', label: 'Tax', valuePresent: isFiniteNumber(data.tax) || hasGstComponents },
    { key: 'grandTotal', label: 'Grand Total', valuePresent: isFiniteNumber(data.grandTotal) },
  ];

  for (const cf of confidenceCheckFields) {
    const score = confidence[cf.key];
    if (cf.valuePresent && isFiniteNumber(score) && score < confThreshold) {
      lowConfidenceFields.push(cf.label);
      issues.push({
        code: `LOW_CONFIDENCE_${String(cf.key).toUpperCase()}`,
        category: 'low_confidence',
        severity: 'warning',
        field: String(cf.key),
        message: `Low confidence on ${cf.label} (${Math.round(score * 100)}%)`,
        explanation: `OCR certainty for ${cf.label} is below the ${Math.round(confThreshold * 100)}% review threshold. Verify against the original document.`,
        expectedValue: `>= ${Math.round(confThreshold * 100)}%`,
        actualValue: `${Math.round(score * 100)}%`,
      });
    }
  }

  // Determine overall ValidationStatus clearly
  const hasMathOrDateError = issues.some(
    (i) =>
      i.severity === 'error' &&
      i.category !== 'missing_field'
  );
  const hasMissingCritical = missingFields.length > 0;
  const hasWarnings = issues.some((i) => i.severity === 'warning');

  let status: ValidationStatus;
  if (hasMathOrDateError) {
    status = 'invalid';
  } else if (hasMissingCritical) {
    status = 'incomplete';
  } else if (hasWarnings || lowConfidenceFields.length > 0 || duplicateMatches.length > 0) {
    status = 'needs_review';
  } else {
    status = 'valid';
  }

  return {
    status,
    issues,
    missingFields,
    lowConfidenceFields,
    duplicateMatches,
    computedSubtotal,
    computedEffectiveTax: round2(computedEffectiveTax),
    computedGrandTotal,
    toleranceUsed: tolerance,
    passedChecks,
    totalChecks,
  };
}
