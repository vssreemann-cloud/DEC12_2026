import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { computeOverallConfidence } from '../src/lib/extraction';
import {
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_TOLERANCE,
  validateInvoice,
  type ExistingInvoiceSummary,
} from '../src/lib/validation';
import type {
  AnalyticsSummary,
  AppSettings,
  FieldConfidence,
  InvoiceData,
  InvoiceRecord,
  SourceType,
  ValidationCategory,
  ValidationResult,
  ValidationStatus,
} from '../src/types/invoice';
import {
  formatSamplePlainText,
  generateSamplePdfBuffer,
  loadGroundTruthSamples,
} from './samples';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

let dbInstance: Database.Database | null = null;

export function getDb(dbPath?: string): Database.Database {
  if (dbInstance && !dbPath) return dbInstance;
  ensureDirectories();
  const targetPath = dbPath ?? path.join(DATA_DIR, 'invoiceiq.db');
  const db = new Database(targetPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      file_hash TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_path TEXT,
      source_type TEXT NOT NULL CHECK(source_type IN ('pdf', 'image', 'text', 'sample')),
      raw_text TEXT,
      original_data_json TEXT NOT NULL,
      current_data_json TEXT NOT NULL,
      confidence_json TEXT NOT NULL,
      overall_confidence REAL NOT NULL DEFAULT 0,
      validation_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('valid', 'needs_review', 'invalid', 'incomplete')),
      is_corrected INTEGER NOT NULL DEFAULT 0,
      vendor_name TEXT,
      invoice_number TEXT,
      invoice_date TEXT,
      currency TEXT,
      grand_total REAL,
      processing_ms INTEGER NOT NULL DEFAULT 0,
      extraction_method TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
    CREATE INDEX IF NOT EXISTS idx_invoices_vendor_inv ON invoices(vendor_name, invoice_number);
    CREATE INDEX IF NOT EXISTS idx_invoices_file_hash ON invoices(file_hash);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  if (!dbPath) {
    dbInstance = db;
  }
  return db;
}

const DEFAULT_SETTINGS: AppSettings = {
  validationTolerance: DEFAULT_TOLERANCE,
  confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
  maxFileSizeMb: 15,
  duplicateCheckEnabled: true,
  defaultCurrency: 'USD',
};

export function getSettings(db: Database.Database = getDb()): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    validationTolerance: map.has('validationTolerance')
      ? Number(map.get('validationTolerance'))
      : DEFAULT_SETTINGS.validationTolerance,
    confidenceThreshold: map.has('confidenceThreshold')
      ? Number(map.get('confidenceThreshold'))
      : DEFAULT_SETTINGS.confidenceThreshold,
    maxFileSizeMb: map.has('maxFileSizeMb')
      ? Number(map.get('maxFileSizeMb'))
      : DEFAULT_SETTINGS.maxFileSizeMb,
    duplicateCheckEnabled: map.has('duplicateCheckEnabled')
      ? map.get('duplicateCheckEnabled') === 'true'
      : DEFAULT_SETTINGS.duplicateCheckEnabled,
    defaultCurrency: map.get('defaultCurrency') ?? DEFAULT_SETTINGS.defaultCurrency,
  };
}

export function updateSettings(
  patch: Partial<AppSettings>,
  db: Database.Database = getDb()
): AppSettings {
  const current = getSettings(db);
  const next: AppSettings = {
    validationTolerance:
      typeof patch.validationTolerance === 'number' && Number.isFinite(patch.validationTolerance) && patch.validationTolerance >= 0 && patch.validationTolerance <= 100
        ? Math.round(patch.validationTolerance * 100) / 100
        : current.validationTolerance,
    confidenceThreshold:
      typeof patch.confidenceThreshold === 'number' && Number.isFinite(patch.confidenceThreshold) && patch.confidenceThreshold >= 0.1 && patch.confidenceThreshold <= 0.99
        ? Math.round(patch.confidenceThreshold * 100) / 100
        : current.confidenceThreshold,
    maxFileSizeMb:
      typeof patch.maxFileSizeMb === 'number' && Number.isFinite(patch.maxFileSizeMb) && patch.maxFileSizeMb >= 1 && patch.maxFileSizeMb <= 50
        ? Math.round(patch.maxFileSizeMb)
        : current.maxFileSizeMb,
    duplicateCheckEnabled:
      typeof patch.duplicateCheckEnabled === 'boolean'
        ? patch.duplicateCheckEnabled
        : current.duplicateCheckEnabled,
    defaultCurrency:
      typeof patch.defaultCurrency === 'string' && /^[A-Za-z]{3}$/.test(patch.defaultCurrency.trim())
        ? patch.defaultCurrency.trim().toUpperCase()
        : current.defaultCurrency,
  };

  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const tx = db.transaction(() => {
    upsert.run('validationTolerance', String(next.validationTolerance));
    upsert.run('confidenceThreshold', String(next.confidenceThreshold));
    upsert.run('maxFileSizeMb', String(next.maxFileSizeMb));
    upsert.run('duplicateCheckEnabled', String(next.duplicateCheckEnabled));
    upsert.run('defaultCurrency', next.defaultCurrency);
  });
  tx();
  return next;
}

interface InvoiceRow {
  id: string;
  file_hash: string;
  file_name: string;
  mime_type: string;
  file_path: string | null;
  source_type: SourceType;
  raw_text: string | null;
  original_data_json: string;
  current_data_json: string;
  confidence_json: string;
  overall_confidence: number;
  validation_json: string;
  status: ValidationStatus;
  is_corrected: number;
  processing_ms: number;
  extraction_method: string;
  created_at: string;
  updated_at: string;
}

function rowToRecord(row: InvoiceRow): InvoiceRecord {
  return {
    id: row.id,
    fileHash: row.file_hash,
    fileName: row.file_name,
    mimeType: row.mime_type,
    filePath: row.file_path,
    sourceType: row.source_type,
    rawText: row.raw_text,
    originalData: JSON.parse(row.original_data_json) as InvoiceData,
    currentData: JSON.parse(row.current_data_json) as InvoiceData,
    confidence: JSON.parse(row.confidence_json) as FieldConfidence,
    overallConfidence: row.overall_confidence,
    validation: JSON.parse(row.validation_json) as ValidationResult,
    status: row.status,
    isCorrected: Boolean(row.is_corrected),
    processingMs: row.processing_ms,
    extractionMethod: row.extraction_method,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listExistingSummaries(db: Database.Database = getDb()): ExistingInvoiceSummary[] {
  const rows = db
    .prepare('SELECT id, file_hash, invoice_number, vendor_name, created_at FROM invoices')
    .all() as Array<{
      id: string;
      file_hash: string;
      invoice_number: string | null;
      vendor_name: string | null;
      created_at: string;
    }>;
  return rows.map((r) => ({
    id: r.id,
    fileHash: r.file_hash,
    invoiceNumber: r.invoice_number,
    vendorName: r.vendor_name,
    createdAt: r.created_at,
  }));
}

export function insertInvoiceRecord(
  params: {
    id?: string;
    fileHash: string;
    fileName: string;
    mimeType: string;
    filePath: string | null;
    sourceType: SourceType;
    rawText: string | null;
    data: InvoiceData;
    confidence: FieldConfidence;
    processingMs: number;
    extractionMethod: string;
    createdAt?: string;
  },
  db: Database.Database = getDb()
): InvoiceRecord {
  const id = params.id ?? `inv_${crypto.randomUUID().slice(0, 12)}`;
  const now = params.createdAt ?? new Date().toISOString();
  const settings = getSettings(db);
  const existing = listExistingSummaries(db);

  const validation = validateInvoice(params.data, params.confidence, {
    tolerance: settings.validationTolerance,
    confidenceThreshold: settings.confidenceThreshold,
    duplicateCheckEnabled: settings.duplicateCheckEnabled,
    currentInvoiceId: id,
    fileHash: params.fileHash,
    existingInvoices: existing,
    rawText: params.rawText,
  });

  const overallConfidence = computeOverallConfidence(params.confidence);

  const stmt = db.prepare(`
    INSERT INTO invoices (
      id, file_hash, file_name, mime_type, file_path, source_type, raw_text,
      original_data_json, current_data_json, confidence_json, overall_confidence,
      validation_json, status, is_corrected, vendor_name, invoice_number,
      invoice_date, currency, grand_total, processing_ms, extraction_method,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    stmt.run(
      id,
      params.fileHash,
      params.fileName,
      params.mimeType,
      params.filePath,
      params.sourceType,
      params.rawText,
      JSON.stringify(params.data),
      JSON.stringify(params.data),
      JSON.stringify(params.confidence),
      overallConfidence,
      JSON.stringify(validation),
      validation.status,
      0,
      params.data.vendorName,
      params.data.invoiceNumber,
      params.data.invoiceDate,
      params.data.currency,
      params.data.grandTotal,
      params.processingMs,
      params.extractionMethod,
      now,
      now
    );
  });
  tx();

  return getInvoiceById(id, db)!;
}

export function getInvoiceById(id: string, db: Database.Database = getDb()): InvoiceRecord | null {
  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as InvoiceRow | undefined;
  return row ? rowToRecord(row) : null;
}

export interface ListInvoicesQuery {
  search?: string;
  status?: string;
  currency?: string;
  correctedOnly?: boolean;
  sortBy?: 'created_at' | 'grand_total' | 'overall_confidence' | 'vendor_name' | 'invoice_date';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function listInvoices(
  query: ListInvoicesQuery = {},
  db: Database.Database = getDb()
): {
  items: InvoiceRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const where: string[] = [];
  const args: unknown[] = [];

  if (query.search && query.search.trim()) {
    const term = `%${query.search.trim().toLowerCase()}%`;
    where.push(
      '(LOWER(COALESCE(vendor_name, \'\')) LIKE ? OR LOWER(COALESCE(invoice_number, \'\')) LIKE ? OR LOWER(file_name) LIKE ?)'
    );
    args.push(term, term, term);
  }

  if (query.status && ['valid', 'needs_review', 'invalid', 'incomplete'].includes(query.status)) {
    where.push('status = ?');
    args.push(query.status);
  }

  if (query.currency && query.currency.trim()) {
    where.push('UPPER(COALESCE(currency, \'\')) = ?');
    args.push(query.currency.trim().toUpperCase());
  }

  if (query.correctedOnly) {
    where.push('is_corrected = 1');
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sortColMap: Record<string, string> = {
    created_at: 'created_at',
    grand_total: 'COALESCE(grand_total, 0)',
    overall_confidence: 'overall_confidence',
    vendor_name: 'LOWER(COALESCE(vendor_name, \'\'))',
    invoice_date: 'COALESCE(invoice_date, \'\')',
  };
  const sortCol = sortColMap[query.sortBy ?? 'created_at'] ?? 'created_at';
  const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';

  const page = Math.max(1, Number(query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 10)));
  const offset = (page - 1) * pageSize;

  const countRow = db
    .prepare(`SELECT COUNT(*) as total FROM invoices ${whereClause}`)
    .get(...args) as { total: number };

  const rows = db
    .prepare(`SELECT * FROM invoices ${whereClause} ORDER BY ${sortCol} ${sortDir} LIMIT ? OFFSET ?`)
    .all(...args, pageSize, offset) as InvoiceRow[];

  return {
    items: rows.map(rowToRecord),
    total: countRow.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(countRow.total / pageSize)),
  };
}

export function listAllInvoicesForExport(
  query: Omit<ListInvoicesQuery, 'page' | 'pageSize'> = {},
  db: Database.Database = getDb()
): InvoiceRecord[] {
  return listInvoices({ ...query, page: 1, pageSize: 1000 }, db).items;
}

export function updateInvoiceData(
  id: string,
  nextData: InvoiceData,
  db: Database.Database = getDb()
): InvoiceRecord | null {
  const existing = getInvoiceById(id, db);
  if (!existing) return null;

  const settings = getSettings(db);
  const summaries = listExistingSummaries(db);

  const validation = validateInvoice(nextData, existing.confidence, {
    tolerance: settings.validationTolerance,
    confidenceThreshold: settings.confidenceThreshold,
    duplicateCheckEnabled: settings.duplicateCheckEnabled,
    currentInvoiceId: id,
    fileHash: existing.fileHash,
    existingInvoices: summaries,
    rawText: existing.rawText,
  });

  const isCorrected =
    JSON.stringify(nextData) !== JSON.stringify(existing.originalData) ? 1 : 0;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE invoices SET
        current_data_json = ?,
        validation_json = ?,
        status = ?,
        is_corrected = ?,
        vendor_name = ?,
        invoice_number = ?,
        invoice_date = ?,
        currency = ?,
        grand_total = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(nextData),
      JSON.stringify(validation),
      validation.status,
      isCorrected,
      nextData.vendorName,
      nextData.invoiceNumber,
      nextData.invoiceDate,
      nextData.currency,
      nextData.grandTotal,
      now,
      id
    );
  });
  tx();

  return getInvoiceById(id, db);
}

export function resetInvoiceToOriginal(
  id: string,
  db: Database.Database = getDb()
): InvoiceRecord | null {
  const existing = getInvoiceById(id, db);
  if (!existing) return null;

  const settings = getSettings(db);
  const summaries = listExistingSummaries(db);

  const validation = validateInvoice(existing.originalData, existing.confidence, {
    tolerance: settings.validationTolerance,
    confidenceThreshold: settings.confidenceThreshold,
    duplicateCheckEnabled: settings.duplicateCheckEnabled,
    currentInvoiceId: id,
    fileHash: existing.fileHash,
    existingInvoices: summaries,
    rawText: existing.rawText,
  });

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE invoices SET
        current_data_json = original_data_json,
        validation_json = ?,
        status = ?,
        is_corrected = 0,
        vendor_name = ?,
        invoice_number = ?,
        invoice_date = ?,
        currency = ?,
        grand_total = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(validation),
      validation.status,
      existing.originalData.vendorName,
      existing.originalData.invoiceNumber,
      existing.originalData.invoiceDate,
      existing.originalData.currency,
      existing.originalData.grandTotal,
      now,
      id
    );
  });
  tx();

  return getInvoiceById(id, db);
}

export function deleteInvoiceRecord(id: string, db: Database.Database = getDb()): boolean {
  const existing = getInvoiceById(id, db);
  if (!existing) return false;

  const res = db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
  if (existing.filePath) {
    const resolved = path.resolve(UPLOADS_DIR, existing.filePath);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // Ignore cleanup failure on missing file
      }
    }
  }
  return res.changes > 0;
}

const CATEGORY_LABELS: Record<ValidationCategory, string> = {
  missing_field: 'Missing Required Field',
  line_item_math: 'Line Item Arithmetic Mismatch',
  subtotal_mismatch: 'Subtotal Reconciliation Error',
  tax_mismatch: 'Tax / GST Discrepancy',
  grand_total_mismatch: 'Grand Total Mismatch',
  date_inconsistency: 'Date Format or Sequence Error',
  currency_inconsistency: 'Currency Inconsistency',
  duplicate_invoice: 'Duplicate Invoice Detected',
  low_confidence: 'Low OCR Confidence Field',
};

export function getAnalyticsSummary(db: Database.Database = getDb()): AnalyticsSummary {
  const rows = db.prepare('SELECT * FROM invoices ORDER BY created_at ASC').all() as InvoiceRow[];
  const records = rows.map(rowToRecord);

  const statusCounts: Record<ValidationStatus, number> = {
    valid: 0,
    needs_review: 0,
    invalid: 0,
    incomplete: 0,
  };

  let correctedCount = 0;
  let confidenceSum = 0;
  let processingSum = 0;
  const currencyMap = new Map<string, { count: number; totalAmount: number }>();
  const errorMap = new Map<ValidationCategory, number>();
  const dayMap = new Map<string, { count: number; validCount: number; confSum: number }>();

  for (const rec of records) {
    statusCounts[rec.status] += 1;
    if (rec.isCorrected) correctedCount += 1;
    confidenceSum += rec.overallConfidence;
    processingSum += rec.processingMs;

    const curr = rec.currentData.currency ?? 'UNKNOWN';
    const currEntry = currencyMap.get(curr) ?? { count: 0, totalAmount: 0 };
    currEntry.count += 1;
    currEntry.totalAmount += rec.currentData.grandTotal ?? 0;
    currencyMap.set(curr, currEntry);

    for (const issue of rec.validation.issues) {
      errorMap.set(issue.category, (errorMap.get(issue.category) ?? 0) + 1);
    }

    const dayKey = rec.createdAt.slice(0, 10);
    const dayEntry = dayMap.get(dayKey) ?? { count: 0, validCount: 0, confSum: 0 };
    dayEntry.count += 1;
    if (rec.status === 'valid') dayEntry.validCount += 1;
    dayEntry.confSum += rec.overallConfidence;
    dayMap.set(dayKey, dayEntry);
  }

  const totalInvoices = records.length;

  return {
    totalInvoices,
    statusCounts,
    correctedCount,
    averageConfidence: totalInvoices > 0 ? Math.round((confidenceSum / totalInvoices) * 1000) / 10 : 0,
    averageProcessingMs: totalInvoices > 0 ? Math.round(processingSum / totalInvoices) : 0,
    currencyBreakdown: Array.from(currencyMap.entries()).map(([currency, v]) => ({
      currency,
      count: v.count,
      totalAmount: Math.round(v.totalAmount * 100) / 100,
    })),
    topErrorCategories: Array.from(errorMap.entries())
      .map(([category, count]) => ({
        category,
        label: CATEGORY_LABELS[category],
        count,
      }))
      .sort((a, b) => b.count - a.count),
    dailyTrends: Array.from(dayMap.entries()).map(([date, d]) => ({
      date,
      count: d.count,
      validCount: d.validCount,
      avgConfidence: d.count > 0 ? Math.round((d.confSum / d.count) * 1000) / 10 : 0,
    })),
  };
}

/**
 * Seeds 3 initial authentic PDF invoice records on an empty database so History,
 * Reports, and Analytics display real database-backed entries with downloadable PDFs.
 */
export async function seedInitialInvoicesIfEmpty(db: Database.Database = getDb()): Promise<void> {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM invoices').get() as { cnt: number };
  if (row.cnt > 0) return;

  const samples = loadGroundTruthSamples().slice(0, 3);
  const dayOffsets = [2, 1, 0];

  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    const pdfBuffer = await generateSamplePdfBuffer(sample);
    const fileHash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
    const storedName = `seed-${sample.slug}.pdf`;
    const targetPath = path.resolve(UPLOADS_DIR, storedName);
    if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      fs.writeFileSync(targetPath, pdfBuffer);
    }

    const gt = sample.groundTruth;
    const confidence: FieldConfidence = {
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
      cgst: gt.cgst !== null ? 0.96 : 0,
      sgst: gt.sgst !== null ? 0.96 : 0,
      igst: gt.igst !== null ? 0.94 : 0,
      discount: gt.discount !== null ? 0.95 : 0,
      additionalCharges: gt.additionalCharges !== null ? 0.95 : 0,
      grandTotal: 0.98,
    };

    const createdAt = new Date(Date.now() - dayOffsets[i] * 86400_000).toISOString();
    insertInvoiceRecord(
      {
        fileHash,
        fileName: `${sample.slug}.pdf`,
        mimeType: 'application/pdf',
        filePath: storedName,
        sourceType: 'sample',
        rawText: formatSamplePlainText(sample),
        data: gt,
        confidence,
        processingMs: 1120 + i * 240,
        extractionMethod: 'Reference Sample PDF Seed',
        createdAt,
      },
      db
    );
  }
}
