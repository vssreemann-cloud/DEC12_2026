# InvoiceIQ — Intelligent Invoice & Receipt Data Extraction System

InvoiceIQ is a full-stack invoice and receipt extraction, financial auditing, review, and CSV export platform.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (`src/pages/*`, `src/components/*`).
- **Backend**: Express (`server.ts`) with Multer multipart upload handling, magic-byte file signature checks, path-confined file storage, and SQLite (`better-sqlite3` in `server/db.ts`).
- **OCR & Structured Extraction**: Server-side `@google/genai` multimodal pipeline (`server/ocr.ts`) supporting PDF (single & multi-page), PNG, JPG/JPEG, and pasted invoice text without exposing API keys to the client.
- **Validation Engine**: Pure TypeScript validation (`src/lib/validation.ts`) verifying line-item arithmetic (`qty × unitPrice`), subtotal reconciliation, tax & Indian GST (`CGST`, `SGST`, `IGST`), discounts, additional charges, date sequencing, currency consistency, duplicate invoice detection, and per-field OCR confidence thresholds.
- **Exports**: Safe RFC 4180 CSV exports (`src/lib/csv.ts`) with formula injection neutralization, 2-decimal precision, and ISO `YYYY-MM-DD` date formatting.

## Setup & Running

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (see `.env.example`):
   ```bash
   GEMINI_API_KEY="your-gemini-api-key"
   ```
3. Start development server on port 3000:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```
5. Run automated unit & API tests:
   ```bash
   npm test
   ```
