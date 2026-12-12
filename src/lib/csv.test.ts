import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBulkInvoicesCsv, buildSingleInvoiceCsv, sanitizeCsvCell } from './csv';
import type { InvoiceRecord } from '../types/invoice';

test('neutralizes CSV formula injection payloads while keeping negative numbers intact', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), `'+SUM(A1:A2)`);
  assert.equal(sanitizeCsvCell('@IMPORTXML(...)'), `'@IMPORTXML(...)`);
  assert.equal(sanitizeCsvCell('-cmd|stuff'), `'-cmd|stuff`);
  assert.equal(sanitizeCsvCell('-42.50'), '-42.50');
  assert.equal(sanitizeCsvCell('Acme, Inc.'), '"Acme, Inc."');
});

test('builds individual and bulk CSV exports from saved record data with 2-decimal precision', () => {
  const record: InvoiceRecord = {
    id: 'inv_test_1',
    fileHash: 'hash1',
    fileName: 'sample.pdf',
    mimeType: 'application/pdf',
    filePath: null,
    sourceType: 'pdf',
    rawText: null,
    originalData: {
      vendorName: 'Original Vendor',
      invoiceNumber: 'INV-1',
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      purchaseOrderNumber: 'PO-1',
      currency: 'USD',
      lineItems: [{ id: 'li-1', description: 'Cloud Compute', quantity: 2, unitPrice: 50, amount: 100 }],
      subtotal: 100,
      tax: 10,
      cgst: null,
      sgst: null,
      igst: null,
      discount: 0,
      additionalCharges: 0,
      grandTotal: 110,
    },
    currentData: {
      vendorName: '=Corrected Vendor',
      invoiceNumber: 'INV-1',
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      purchaseOrderNumber: 'PO-1',
      currency: 'USD',
      lineItems: [{ id: 'li-1', description: 'Cloud Compute', quantity: 2, unitPrice: 55, amount: 110 }],
      subtotal: 110,
      tax: 11,
      cgst: null,
      sgst: null,
      igst: null,
      discount: 0,
      additionalCharges: 0,
      grandTotal: 121,
    },
    confidence: {
      vendorName: 0.9,
      invoiceNumber: 0.9,
      invoiceDate: 0.9,
      dueDate: 0.9,
      purchaseOrderNumber: 0.9,
      currency: 0.9,
      lineItems: 0.9,
      subtotal: 0.9,
      tax: 0.9,
      cgst: 0,
      sgst: 0,
      igst: 0,
      discount: 0,
      additionalCharges: 0,
      grandTotal: 0.9,
    },
    overallConfidence: 0.9,
    validation: {
      status: 'valid',
      issues: [],
      missingFields: [],
      lowConfidenceFields: [],
      duplicateMatches: [],
      computedSubtotal: 110,
      computedEffectiveTax: 11,
      computedGrandTotal: 121,
      toleranceUsed: 0.05,
      passedChecks: 8,
      totalChecks: 8,
    },
    status: 'valid',
    isCorrected: true,
    processingMs: 850,
    extractionMethod: 'test',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  const singleCsv = buildSingleInvoiceCsv(record);
  assert.ok(singleCsv.includes("'=Corrected Vendor"));
  assert.ok(singleCsv.includes('121.00'));
  assert.ok(singleCsv.includes('Yes'));

  const bulkCsv = buildBulkInvoicesCsv([record]);
  assert.ok(bulkCsv.includes('inv_test_1'));
  assert.ok(bulkCsv.includes('121.00'));
});
