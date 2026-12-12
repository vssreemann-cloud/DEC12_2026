import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  evaluateAgainstGroundTruth,
  normalizeCurrency,
  normalizeDateString,
  normalizeExtractedPayload,
} from './extraction';
import type { InvoiceData } from '../types/invoice';

test('normalizes diverse date and currency formats accurately', () => {
  assert.equal(normalizeDateString('18/11/2026'), '2026-11-18');
  assert.equal(normalizeDateString('11/25/2026'), '2026-11-25');
  assert.equal(normalizeDateString('15 Nov 2026'), '2026-11-15');
  assert.equal(normalizeDateString('Nov 5, 2026'), '2026-11-05');
  assert.equal(normalizeCurrency('₹'), 'INR');
  assert.equal(normalizeCurrency('$'), 'USD');
  assert.equal(normalizeCurrency('€'), 'EUR');
});

test('never invents missing fields during payload normalization', () => {
  const { data, confidence } = normalizeExtractedPayload({
    vendorName: 'Acme Corp',
    invoiceNumber: null,
    lineItems: [],
    fieldConfidence: {},
  });
  assert.equal(data.vendorName, 'Acme Corp');
  assert.equal(data.invoiceNumber, null);
  assert.equal(data.grandTotal, null);
  assert.equal(confidence.invoiceNumber, 0);
});

test('ground_truth.json loads cleanly and scores 100% against exact match', () => {
  const gtPath = path.resolve(process.cwd(), 'samples', 'ground_truth.json');
  const parsed = JSON.parse(fs.readFileSync(gtPath, 'utf-8')) as {
    samples: Array<{ slug: string; groundTruth: InvoiceData }>;
  };
  assert.ok(parsed.samples.length >= 4);

  for (const sample of parsed.samples) {
    const report = evaluateAgainstGroundTruth(sample.slug, sample.groundTruth, sample.groundTruth);
    assert.equal(report.accuracyPercent, 100, `Expected 100% self-consistency for ${sample.slug}`);
  }
});
