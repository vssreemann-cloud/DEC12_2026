import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInvoice } from './validation';
import type { FieldConfidence, InvoiceData } from '../types/invoice';

function baseConfidence(): FieldConfidence {
  return {
    vendorName: 0.96,
    vendorTaxId: 0.95,
    invoiceNumber: 0.98,
    invoiceDate: 0.95,
    dueDate: 0.94,
    purchaseOrderNumber: 0.9,
    currency: 0.99,
    lineItems: 0.95,
    subtotal: 0.96,
    tax: 0.95,
    cgst: 0.95,
    sgst: 0.95,
    igst: 0.95,
    discount: 0.95,
    additionalCharges: 0.95,
    grandTotal: 0.97,
  };
}

function validUsdInvoice(): InvoiceData {
  return {
    vendorName: 'Northwind Supply Co.',
    vendorTaxId: 'US-91-440219',
    invoiceNumber: 'INV-1001',
    invoiceDate: '2026-11-01',
    dueDate: '2026-12-01',
    purchaseOrderNumber: 'PO-445',
    currency: 'USD',
    lineItems: [
      { id: 'li-1', description: 'Server Rack Units', quantity: 2, unitPrice: 500, amount: 1000, confidence: 0.96 },
      { id: 'li-2', description: 'Fiber Patch Cables', quantity: 10, unitPrice: 20, amount: 200, confidence: 0.94 },
    ],
    subtotal: 1200,
    tax: 96,
    cgst: null,
    sgst: null,
    igst: null,
    discount: 50,
    additionalCharges: 25,
    grandTotal: 1271,
  };
}

test('validates clean multi-item USD invoice with discount and additional charges as valid', () => {
  const res = validateInvoice(validUsdInvoice(), baseConfidence());
  assert.equal(res.status, 'valid');
  assert.equal(res.issues.length, 0);
  assert.equal(res.computedSubtotal, 1200);
  assert.equal(res.computedGrandTotal, 1271);
});

test('validates Indian GST invoice with CGST and SGST accurately', () => {
  const gstInvoice: InvoiceData = {
    vendorName: 'Bharat Precision Components Pvt. Ltd.',
    vendorTaxId: '29AABCB4129M1Z5',
    invoiceNumber: 'BPC/26-27/0894',
    invoiceDate: '2026-11-18',
    dueDate: '2026-12-03',
    purchaseOrderNumber: 'PO-IND-7712',
    currency: 'INR',
    lineItems: [
      { id: 'li-1', description: 'Aluminum Flange', hsnSac: '76169990', quantity: 50, unitPrice: 420, amount: 21000, confidence: 0.95 },
      { id: 'li-2', description: 'Bearing Housing', hsnSac: '84833000', quantity: 20, unitPrice: 1150, amount: 23000, confidence: 0.95 },
    ],
    subtotal: 44000,
    tax: 7920,
    cgst: 3960,
    sgst: 3960,
    igst: 0,
    discount: 1000,
    additionalCharges: 850,
    grandTotal: 51770,
  };
  const res = validateInvoice(gstInvoice, baseConfidence());
  assert.equal(res.status, 'valid');
  assert.equal(res.computedEffectiveTax, 7920);
  assert.equal(res.computedGrandTotal, 51770);
});

test('flags missing critical fields as incomplete', () => {
  const incomplete = validUsdInvoice();
  incomplete.vendorName = null;
  incomplete.invoiceNumber = null;
  const res = validateInvoice(incomplete, baseConfidence());
  assert.equal(res.status, 'incomplete');
  assert.ok(res.missingFields.includes('Vendor Name'));
  assert.ok(res.missingFields.includes('Invoice Number'));
});

test('flags line item arithmetic mismatch and grand total mismatch as invalid', () => {
  const bad = validUsdInvoice();
  bad.lineItems[0].amount = 1150; // 2 * 500 = 1000
  bad.grandTotal = 1400; // expected 1271
  const res = validateInvoice(bad, baseConfidence());
  assert.equal(res.status, 'invalid');
  assert.ok(res.issues.some((i) => i.category === 'line_item_math'));
  assert.ok(res.issues.some((i) => i.category === 'grand_total_mismatch'));
});

test('respects configurable rounding tolerance', () => {
  const slightRounding = validUsdInvoice();
  slightRounding.grandTotal = 1271.15; // 0.15 rounding variance
  const strictRes = validateInvoice(slightRounding, baseConfidence(), { tolerance: 0.05 });
  assert.equal(strictRes.status, 'invalid');

  const relaxedRes = validateInvoice(slightRounding, baseConfidence(), { tolerance: 0.25 });
  assert.equal(relaxedRes.status, 'valid');
});

test('flags due date earlier than invoice date as invalid', () => {
  const badDates = validUsdInvoice();
  badDates.invoiceDate = '2026-11-25';
  badDates.dueDate = '2026-11-10';
  const res = validateInvoice(badDates, baseConfidence());
  assert.equal(res.status, 'invalid');
  assert.ok(res.issues.some((i) => i.code === 'DUE_DATE_BEFORE_INVOICE_DATE'));
});

test('detects duplicate invoice by vendor + invoice number and by file hash', () => {
  const inv = validUsdInvoice();
  const res = validateInvoice(inv, baseConfidence(), {
    currentInvoiceId: 'inv_new',
    fileHash: 'abc123',
    existingInvoices: [
      {
        id: 'inv_old',
        fileHash: 'otherhash',
        invoiceNumber: 'INV-1001',
        vendorName: 'Northwind Supply Co.',
        createdAt: '2026-11-01T10:00:00Z',
      },
    ],
  });
  assert.equal(res.status, 'needs_review');
  assert.equal(res.duplicateMatches.length, 1);
  assert.equal(res.duplicateMatches[0].reason, 'invoice_number_vendor');
});

test('flags low confidence fields for manual review', () => {
  const conf = baseConfidence();
  conf.grandTotal = 0.58;
  const res = validateInvoice(validUsdInvoice(), conf, { confidenceThreshold: 0.75 });
  assert.equal(res.status, 'needs_review');
  assert.ok(res.lowConfidenceFields.includes('Grand Total'));
});
