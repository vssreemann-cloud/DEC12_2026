import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { buildBulkInvoicesCsv, buildSingleInvoiceCsv } from './src/lib/csv';
import { validateInvoice } from './src/lib/validation';
import type { InvoiceData } from './src/types/invoice';
import {
  deleteInvoiceRecord,
  getAnalyticsSummary,
  getDb,
  getInvoiceById,
  getSettings,
  insertInvoiceRecord,
  listAllInvoicesForExport,
  listExistingSummaries,
  listInvoices,
  resetInvoiceToOriginal,
  seedInitialInvoicesIfEmpty,
  updateInvoiceData,
  updateSettings,
  UPLOADS_DIR,
} from './server/db';
import { extractInvoiceFromBuffer, isOcrConfigured, OCR_MODEL } from './server/ocr';
import {
  formatSamplePlainText,
  generateSamplePdfBuffer,
  getSampleBySlug,
  loadGroundTruthSamples,
} from './server/samples';

dotenv.config();

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'image/png',
  'image/x-png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
  'text/plain',
  'application/octet-stream',
  '',
]);

export function detectFileSignature(
  buf: Buffer
): 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buf.length < 4) return null;
  // %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function createApp(options: { dbPath?: string; skipVite?: boolean } = {}) {
  const db = getDb(options.dbPath);
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES },
  });

  // Health & system diagnostics
  app.get('/api/health', (_req: Request, res: Response) => {
    const settings = getSettings(db);
    res.json({
      status: isOcrConfigured() ? 'ok' : 'degraded',
      database: 'connected',
      ocrAvailable: isOcrConfigured(),
      ocrModel: OCR_MODEL,
      supportedFormats: ['PDF', 'PNG', 'JPG/JPEG', 'Plain Text'],
      maxFileSizeMb: settings.maxFileSizeMb,
      maxPagesRecommended: 10,
      serverTime: new Date().toISOString(),
    });
  });

  // Settings
  app.get('/api/settings', (_req: Request, res: Response) => {
    res.json(getSettings(db));
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const updated = updateSettings(
      {
        validationTolerance:
          typeof body.validationTolerance === 'number' ? body.validationTolerance : undefined,
        confidenceThreshold:
          typeof body.confidenceThreshold === 'number' ? body.confidenceThreshold : undefined,
        maxFileSizeMb: typeof body.maxFileSizeMb === 'number' ? body.maxFileSizeMb : undefined,
        duplicateCheckEnabled:
          typeof body.duplicateCheckEnabled === 'boolean' ? body.duplicateCheckEnabled : undefined,
        defaultCurrency: typeof body.defaultCurrency === 'string' ? body.defaultCurrency : undefined,
      },
      db
    );
    res.json(updated);
  });

  // Samples & ground truth
  app.get('/api/samples', (_req: Request, res: Response) => {
    const samples = loadGroundTruthSamples().map((s) => ({
      slug: s.slug,
      title: s.title,
      subtitle: s.subtitle,
      currency: s.currency,
      sourceFormat: s.sourceFormat,
      tags: s.tags,
      hasDiscrepancy: s.hasDiscrepancy,
      groundTruth: s.groundTruth,
    }));
    res.json({ samples });
  });

  app.get('/api/samples/:slug/file', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sample = getSampleBySlug(String(req.params.slug));
      if (!sample) {
        res.status(404).json({ error: 'Sample invoice not found.' });
        return;
      }
      const pdf = await generateSamplePdfBuffer(sample);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${sample.slug}.pdf"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pdf);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/samples/:slug/process', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sample = getSampleBySlug(String(req.params.slug));
      if (!sample) {
        res.status(404).json({ error: 'Sample invoice not found.' });
        return;
      }

      if (!isOcrConfigured()) {
        res.status(503).json({
          error: 'OCR engine is not configured. Please ensure GEMINI_API_KEY is set in server secrets.',
        });
        return;
      }

      const pdfBuffer = await generateSamplePdfBuffer(sample);
      const fileHash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
      const storedFileName = `${crypto.randomUUID()}.pdf`;
      const targetPath = path.resolve(UPLOADS_DIR, storedFileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload target path.' });
        return;
      }
      fs.writeFileSync(targetPath, pdfBuffer);

      const extraction = await extractInvoiceFromBuffer({
        buffer: pdfBuffer,
        mimeType: 'application/pdf',
      });

      const record = insertInvoiceRecord(
        {
          fileHash,
          fileName: `${sample.slug}.pdf`,
          mimeType: 'application/pdf',
          filePath: storedFileName,
          sourceType: 'sample',
          rawText: extraction.rawText || formatSamplePlainText(sample),
          data: extraction.data,
          confidence: extraction.confidence,
          processingMs: extraction.processingMs,
          extractionMethod: extraction.extractionMethod,
        },
        db
      );

      res.status(201).json(record);
    } catch (err) {
      next(err);
    }
  });

  // Extract from uploaded file or pasted text
  app.post(
    '/api/invoices/extract',
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!isOcrConfigured()) {
          res.status(503).json({
            error: 'OCR engine unavailable: GEMINI_API_KEY is missing from server environment.',
          });
          return;
        }

        const settings = getSettings(db);
        const maxAllowedBytes = settings.maxFileSizeMb * 1024 * 1024;

        // Branch 1: Uploaded PDF/PNG/JPEG/WEBP or .txt file
        if (req.file) {
          const { originalname, mimetype, buffer } = req.file;
          if (!buffer || buffer.length === 0) {
            res.status(400).json({ error: 'Uploaded file is empty (0 bytes).' });
            return;
          }
          if (buffer.length > maxAllowedBytes) {
            res.status(413).json({
              error: `File exceeds the ${settings.maxFileSizeMb} MB limit.`,
            });
            return;
          }

          const lowerMime = (mimetype || '').toLowerCase().trim();
          const verifiedMime = detectFileSignature(buffer);

          // Support plain text invoice files (.txt) if uploaded via dropzone
          const isTxtUpload =
            !verifiedMime &&
            (lowerMime === 'text/plain' || originalname.toLowerCase().endsWith('.txt')) &&
            !buffer.includes(0);

          if (isTxtUpload) {
            const text = buffer.toString('utf-8').trim();
            if (text.length < 15) {
              res.status(400).json({
                error: 'Uploaded text invoice file is too short to extract.',
              });
              return;
            }
            const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
            const storedName = `${crypto.randomUUID()}.txt`;
            const targetPath = path.resolve(UPLOADS_DIR, storedName);
            if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
              fs.writeFileSync(targetPath, buffer);
            }
            const extraction = await extractInvoiceFromBuffer({
              mimeType: 'text/plain',
              textContent: text,
            });
            const record = insertInvoiceRecord(
              {
                fileHash,
                fileName: path.basename(originalname).slice(0, 180),
                mimeType: 'text/plain',
                filePath: storedName,
                sourceType: 'text',
                rawText: text,
                data: extraction.data,
                confidence: extraction.confidence,
                processingMs: extraction.processingMs,
                extractionMethod: extraction.extractionMethod,
              },
              db
            );
            res.status(201).json(record);
            return;
          }

          if (!verifiedMime) {
            if (!ALLOWED_MIME_TYPES.has(lowerMime)) {
              res.status(400).json({
                error: `Unsupported file type "${mimetype}". Allowed formats: PDF, PNG, JPG, JPEG, WEBP, TXT.`,
              });
              return;
            }
            res.status(400).json({
              error: 'Invalid or corrupted document: file header does not match PDF, PNG, JPEG, or WEBP.',
            });
            return;
          }

          const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
          const ext =
            verifiedMime === 'application/pdf'
              ? '.pdf'
              : verifiedMime === 'image/png'
                ? '.png'
                : verifiedMime === 'image/webp'
                  ? '.webp'
                  : '.jpg';
          const storedName = `${crypto.randomUUID()}${ext}`;
          const targetPath = path.resolve(UPLOADS_DIR, storedName);
          if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid upload storage path.' });
            return;
          }
          fs.writeFileSync(targetPath, buffer);

          const extraction = await extractInvoiceFromBuffer({
            buffer,
            mimeType: verifiedMime,
          });

          const record = insertInvoiceRecord(
            {
              fileHash,
              fileName: path.basename(originalname).slice(0, 180),
              mimeType: verifiedMime,
              filePath: storedName,
              sourceType: verifiedMime === 'application/pdf' ? 'pdf' : 'image',
              rawText: extraction.rawText,
              data: extraction.data,
              confidence: extraction.confidence,
              processingMs: extraction.processingMs,
              extractionMethod: extraction.extractionMethod,
            },
            db
          );

          res.status(201).json(record);
          return;
        }

        // Branch 2: Pasted invoice text
        const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
        if (!text) {
          res.status(400).json({
            error: 'Please upload a PDF/image file or paste invoice text before submitting.',
          });
          return;
        }
        if (text.length < 15) {
          res.status(400).json({
            error: 'Pasted text is too short to be a valid invoice.',
          });
          return;
        }

        const rawName =
          typeof req.body?.fileName === 'string' && req.body.fileName.trim()
            ? path.basename(req.body.fileName.trim()).slice(0, 120)
            : `pasted-invoice-${new Date().toISOString().slice(0, 10)}.txt`;

        const textBuf = Buffer.from(text, 'utf-8');
        const fileHash = crypto.createHash('sha256').update(textBuf).digest('hex');
        const storedName = `${crypto.randomUUID()}.txt`;
        const targetPath = path.resolve(UPLOADS_DIR, storedName);
        if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          fs.writeFileSync(targetPath, textBuf);
        }

        const extraction = await extractInvoiceFromBuffer({
          mimeType: 'text/plain',
          textContent: text,
        });

        const record = insertInvoiceRecord(
          {
            fileHash,
            fileName: rawName,
            mimeType: 'text/plain',
            filePath: storedName,
            sourceType: 'text',
            rawText: text,
            data: extraction.data,
            confidence: extraction.confidence,
            processingMs: extraction.processingMs,
            extractionMethod: extraction.extractionMethod,
          },
          db
        );

        res.status(201).json(record);
      } catch (err) {
        next(err);
      }
    }
  );

  // List invoices with search, filter, sort, pagination
  app.get('/api/invoices', (req: Request, res: Response) => {
    const result = listInvoices(
      {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        currency: typeof req.query.currency === 'string' ? req.query.currency : undefined,
        correctedOnly: req.query.correctedOnly === 'true',
        sortBy: (typeof req.query.sortBy === 'string'
          ? req.query.sortBy
          : 'created_at') as 'created_at' | 'grand_total' | 'overall_confidence' | 'vendor_name' | 'invoice_date',
        sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 10,
      },
      db
    );
    res.json(result);
  });

  // Bulk CSV export (placed before :id route)
  app.get('/api/invoices/export/bulk', (req: Request, res: Response) => {
    const items = listAllInvoicesForExport(
      {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        currency: typeof req.query.currency === 'string' ? req.query.currency : undefined,
        correctedOnly: req.query.correctedOnly === 'true',
      },
      db
    );
    const csv = buildBulkInvoicesCsv(items);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoiceiq-export-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
  });

  // Get single invoice
  app.get('/api/invoices/:id', (req: Request, res: Response) => {
    const record = getInvoiceById(String(req.params.id), db);
    if (!record) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }
    res.json(record);
  });

  // Serve original uploaded file safely
  app.get('/api/invoices/:id/file', (req: Request, res: Response) => {
    const record = getInvoiceById(String(req.params.id), db);
    if (!record) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }

    if (record.filePath) {
      const resolved = path.resolve(UPLOADS_DIR, record.filePath);
      if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
        res.setHeader('Content-Type', record.mimeType);
        res.setHeader('Content-Disposition', `inline; filename="${path.basename(record.fileName)}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.sendFile(resolved);
        return;
      }
    }

    if (record.rawText) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(record.rawText);
      return;
    }

    res.status(404).json({ error: 'Original file not available on disk.' });
  });

  // Save manual corrections
  app.put('/api/invoices/:id', (req: Request, res: Response) => {
    const payload = req.body as InvoiceData | undefined;
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.lineItems)) {
      res.status(400).json({ error: 'Invalid invoice update payload: lineItems array is required.' });
      return;
    }
    const updated = updateInvoiceData(String(req.params.id), payload, db);
    if (!updated) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }
    res.json(updated);
  });

  // Revalidate draft or stored invoice without losing original data
  app.post('/api/invoices/:id/revalidate', (req: Request, res: Response) => {
    const existing = getInvoiceById(String(req.params.id), db);
    if (!existing) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }

    const draftData =
      req.body && typeof req.body === 'object' && Array.isArray((req.body as InvoiceData).lineItems)
        ? (req.body as InvoiceData)
        : existing.currentData;

    const settings = getSettings(db);
    const summaries = listExistingSummaries(db);
    const validation = validateInvoice(draftData, existing.confidence, {
      tolerance: settings.validationTolerance,
      confidenceThreshold: settings.confidenceThreshold,
      duplicateCheckEnabled: settings.duplicateCheckEnabled,
      currentInvoiceId: existing.id,
      fileHash: existing.fileHash,
      existingInvoices: summaries,
      rawText: existing.rawText,
    });

    res.json({ validation });
  });

  // Reset corrections back to original OCR output
  app.post('/api/invoices/:id/reset', (req: Request, res: Response) => {
    const reset = resetInvoiceToOriginal(String(req.params.id), db);
    if (!reset) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }
    res.json(reset);
  });

  // Delete invoice
  app.delete('/api/invoices/:id', (req: Request, res: Response) => {
    const deleted = deleteInvoiceRecord(String(req.params.id), db);
    if (!deleted) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Export single invoice CSV
  app.get('/api/invoices/:id/export', (req: Request, res: Response) => {
    const record = getInvoiceById(String(req.params.id), db);
    if (!record) {
      res.status(404).json({ error: 'Invoice record not found.' });
      return;
    }
    const csv = buildSingleInvoiceCsv(record);
    const safeSlug = (record.currentData.invoiceNumber || record.id)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 64);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${safeSlug}.csv"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
  });

  // Validation reports across all stored invoices
  app.get('/api/reports/validation', (_req: Request, res: Response) => {
    const all = listAllInvoicesForExport({}, db);
    const reports = all.map((inv) => ({
      id: inv.id,
      fileName: inv.fileName,
      vendorName: inv.currentData.vendorName,
      invoiceNumber: inv.currentData.invoiceNumber,
      invoiceDate: inv.currentData.invoiceDate,
      currency: inv.currentData.currency,
      grandTotal: inv.currentData.grandTotal,
      overallConfidence: inv.overallConfidence,
      status: inv.status,
      isCorrected: inv.isCorrected,
      validation: inv.validation,
      createdAt: inv.createdAt,
    }));
    res.json({ reports });
  });

  // Analytics derived strictly from stored DB records
  app.get('/api/analytics', (_req: Request, res: Response) => {
    res.json(getAnalyticsSummary(db));
  });

  // Centralized error handler (including multer file size errors)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Uploaded file exceeds the maximum 15 MB limit.' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error('[InvoiceIQ API Error]', message);
    const status = message.includes('unavailable') ? 503 : 500;
    res.status(status).json({ error: message });
  });

  return { app, db };
}

async function startServer() {
  const { app, db } = createApp();
  await seedInitialInvoicesIfEmpty(db);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT ?? 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InvoiceIQ server listening on http://localhost:${PORT}`);
  });
}

// Only start HTTP server when executed directly (not when imported by unit tests)
const isDirectRun =
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start InvoiceIQ server:', err);
    process.exit(1);
  });
}
