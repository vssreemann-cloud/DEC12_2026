import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';
import { createApp, detectFileSignature } from '../server';
import { insertInvoiceRecord, seedInitialInvoicesIfEmpty } from './db';
import { generateSamplePdfBuffer, loadGroundTruthSamples } from './samples';
import type { FieldConfidence } from '../src/types/invoice';

function fullConfidence(): FieldConfidence {
  return {
    vendorName: 0.98,
    vendorTaxId: 0.96,
    invoiceNumber: 0.99,
    invoiceDate: 0.97,
    dueDate: 0.95,
    purchaseOrderNumber: 0.94,
    currency: 0.99,
    lineItems: 0.95,
    subtotal: 0.97,
    tax: 0.96,
    cgst: 0,
    sgst: 0,
    igst: 0,
    discount: 0.95,
    additionalCharges: 0.95,
    grandTotal: 0.98,
  };
}

test('detectFileSignature rejects corrupted or spoofed files and accepts real PDF/PNG/JPEG/WEBP', async () => {
  const sample = loadGroundTruthSamples()[0];
  const realPdf = await generateSamplePdfBuffer(sample);
  assert.equal(detectFileSignature(realPdf), 'application/pdf');
  assert.equal(detectFileSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])), 'image/png');
  assert.equal(detectFileSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(
    detectFileSignature(Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary')),
    'image/webp'
  );
  assert.equal(detectFileSignature(Buffer.from('corrupted-not-a-pdf')), null);
  assert.equal(detectFileSignature(Buffer.alloc(0)), null);
});

test('Express API handles persistence, corrections, reset, validation reports, analytics, exports, and upload validation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceiq-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const { app, db } = createApp({ dbPath, skipVite: true });
  await seedInitialInvoicesIfEmpty(db);

  const server = app.listen(0);
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health & Settings
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { database: string };
    assert.equal(health.database, 'connected');

    const putSettings = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ validationTolerance: 0.25 }),
    });
    assert.equal(putSettings.status, 200);
    const updatedSettings = (await putSettings.json()) as { validationTolerance: number };
    assert.equal(updatedSettings.validationTolerance, 0.25);

    // 2. Reject empty or corrupted upload
    const emptyForm = new FormData();
    emptyForm.append('file', new Blob([], { type: 'application/pdf' }), 'empty.pdf');
    const emptyRes = await fetch(`${baseUrl}/api/invoices/extract`, {
      method: 'POST',
      body: emptyForm,
    });
    assert.equal(emptyRes.status, 400);

    const corruptForm = new FormData();
    corruptForm.append('file', new Blob(['NOT_A_PDF_BYTES'], { type: 'application/pdf' }), 'corrupt.pdf');
    const corruptRes = await fetch(`${baseUrl}/api/invoices/extract`, {
      method: 'POST',
      body: corruptForm,
    });
    assert.equal(corruptRes.status, 400);

    // 3. Reject too-short pasted text
    const shortTextRes = await fetch(`${baseUrl}/api/invoices/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'hi' }),
    });
    assert.equal(shortTextRes.status, 400);

    // 4. Insert & verify seeded list + manual correction + reset
    const listRes = await fetch(`${baseUrl}/api/invoices`);
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { items: Array<{ id: string; status: string }>; total: number };
    assert.equal(listJson.total, 3);

    const discrepancyRecord = listJson.items.find((i) => i.status === 'invalid');
    assert.ok(discrepancyRecord, 'Seeded discrepancy invoice should be marked invalid');

    const detailRes = await fetch(`${baseUrl}/api/invoices/${discrepancyRecord.id}`);
    const detail = (await detailRes.json()) as {
      id: string;
      originalData: { grandTotal: number; dueDate: string; lineItems: Array<{ amount: number; unitPrice: number; quantity: number }> };
      currentData: { grandTotal: number; dueDate: string; lineItems: Array<{ amount: number; unitPrice: number; quantity: number }> };
    };

    // Correct the discrepancy record to make it valid
    const correctedPayload = structuredClone(detail.currentData);
    correctedPayload.lineItems[0].amount = 2520; // 3 * 840
    correctedPayload.dueDate = '2026-12-10';
    (correctedPayload as Record<string, unknown>).subtotal = 2840;
    (correctedPayload as Record<string, unknown>).grandTotal = 3499.3; // 2840 + 564.30 + 95

    const updateRes = await fetch(`${baseUrl}/api/invoices/${detail.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(correctedPayload),
    });
    assert.equal(updateRes.status, 200);
    const updated = (await updateRes.json()) as {
      status: string;
      isCorrected: boolean;
      originalData: { grandTotal: number };
      currentData: { grandTotal: number };
    };
    assert.equal(updated.status, 'valid');
    assert.equal(updated.isCorrected, true);
    assert.equal(updated.originalData.grandTotal, 3790);
    assert.equal(updated.currentData.grandTotal, 3499.3);

    // Export CSV uses corrected data
    const csvRes = await fetch(`${baseUrl}/api/invoices/${detail.id}/export`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('3499.30'));
    assert.ok(csvText.includes('Yes'));

    // Reset back to original
    const resetRes = await fetch(`${baseUrl}/api/invoices/${detail.id}/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetJson = (await resetRes.json()) as { status: string; isCorrected: boolean };
    assert.equal(resetJson.status, 'invalid');
    assert.equal(resetJson.isCorrected, false);

    // 5. Duplicate detection when inserting identical vendor + invoiceNumber
    const sample0 = loadGroundTruthSamples()[0];
    const dupRec = insertInvoiceRecord(
      {
        fileHash: 'unique-hash-for-dup-test',
        fileName: 'dup.pdf',
        mimeType: 'application/pdf',
        filePath: null,
        sourceType: 'pdf',
        rawText: null,
        data: sample0.groundTruth,
        confidence: fullConfidence(),
        processingMs: 400,
        extractionMethod: 'unit-test',
      },
      db
    );
    assert.equal(dupRec.status, 'needs_review');
    assert.ok(dupRec.validation.duplicateMatches.length >= 1);

    // 6. Analytics & Reports reflect actual DB state
    const analyticsRes = await fetch(`${baseUrl}/api/analytics`);
    const analytics = (await analyticsRes.json()) as { totalInvoices: number };
    assert.equal(analytics.totalInvoices, 4);

    const reportsRes = await fetch(`${baseUrl}/api/reports/validation`);
    const reports = (await reportsRes.json()) as { reports: Array<{ id: string }> };
    assert.equal(reports.reports.length, 4);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
