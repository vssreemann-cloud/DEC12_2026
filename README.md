# InvoiceIQ
### Intelligent Invoice Processing, Financial Auditing & Validation System

<p align="center">
  **Turning Unstructured Invoices into Structured Financial Intelligence**
</p>

<p align="center">
  An AI-powered platform for automated invoice extraction, financial verification, discrepancy detection, and reporting.
</p>

---

## 1. Project Overview

InvoiceIQ is an intelligent, full-stack invoice processing and financial validation platform designed to simplify the way invoices and receipts are handled.

Traditional invoice processing involves manually reading documents, entering financial information, calculating taxes, verifying totals, and identifying discrepancies. These repetitive activities consume time and can lead to human errors.

InvoiceIQ addresses these challenges by integrating AI-powered document understanding with automated financial validation and an interactive invoice review system.

The platform extracts relevant information from uploaded invoices, converts it into structured data, verifies financial calculations, highlights inconsistencies, and allows users to review and correct the extracted information before exporting it.

**InvoiceIQ brings document intelligence, financial accuracy, and invoice management together in one integrated platform.**

## 2. Key Features

### AI-Powered Document Extraction
- Extracts invoice information using Google Gemini AI.
- Supports PDF, PNG, JPG/JPEG, and pasted invoice text.
- Handles multi-page PDF documents.
- Identifies vendor information, invoice numbers, dates, line items, taxes, and totals.
- Provides field-level extraction confidence information.

### Automated Financial Validation
- Verifies quantity and unit-price calculations.
- Checks subtotal and grand-total consistency.
- Validates GST calculations, including CGST, SGST, and IGST.
- Checks discounts and additional charges.
- Identifies missing and inconsistent information.
- Detects potential duplicate invoices.
- Flags low-confidence information for manual review.

### Interactive Invoice Review
- Displays the original invoice alongside extracted information.
- Allows users to edit extracted invoice fields.
- Supports adding, updating, and correcting line items.
- Recalculates and revalidates information after corrections.
- Maintains processed invoice records.

### Validation Reports
- Identifies financial discrepancies.
- Highlights missing or inconsistent fields.
- Displays validation issues and duplicate alerts.
- Helps users identify invoices requiring attention.

### Invoice History
- Maintains previously processed invoice records.
- Supports searching, sorting, and filtering.
- Provides individual and bulk CSV exports.
- Makes historical invoice information accessible.

### Analytics Dashboard
- Presents invoice processing statistics.
- Displays financial and validation insights.
- Provides processing trends and database-backed summaries.
- Organizes financial summaries by currency.

### Configuration & Evaluation
- Configurable financial validation tolerances.
- OCR confidence threshold settings.
- Duplicate detection settings.
- OCR and database availability information.
- Ground-truth sample evaluation for extraction testing.

## 3. How the System Works

InvoiceIQ follows a systematic document-processing and validation workflow.

**Step 1 — Document Upload**

The user uploads an invoice or receipt in a supported format.

**Step 2 — Document Processing**

The backend receives the document, checks its format, and prepares it for extraction.

**Step 3 — AI-Based Information Extraction**

Google Gemini AI processes the document and identifies important invoice information.

**Step 4 — Structured Data Generation**

The extracted information is converted into a structured invoice representation.

**Step 5 — Financial Validation**

The validation engine checks mathematical calculations, tax values, totals, dates, currency consistency, and possible duplicate records.

**Step 6 — Discrepancy Detection**

The system identifies missing information, calculation mismatches, and fields requiring manual verification.

**Step 7 — Human Review & Correction**

Users can inspect the original document, edit extracted values, and correct identified discrepancies.

**Step 8 — Database Storage**

Processed invoice information is maintained in the SQLite database.

**Step 9 — Reports & Export**

Users can access invoice history, validation reports, analytics, and structured CSV exports.

## 4. System Architecture

InvoiceIQ follows a three-layer application architecture.

### Frontend Layer
Responsible for user interaction and information presentation.

- React-based application interface.
- Invoice upload and extraction pages.
- Interactive invoice review.
- Reports and analytics dashboard.
- Invoice history and configuration pages.

### Backend Layer
Responsible for application logic and processing operations.

- Express.js REST API.
- Document upload and handling.
- AI extraction coordination.
- Financial validation operations.
- Database communication.
- CSV export processing.

### AI & Data Layer
Responsible for intelligent extraction and persistent information management.

- Google Gemini API for document understanding.
- TypeScript-based financial validation engine.
- SQLite for invoice and application data storage.
- Ground-truth samples for extraction evaluation.

## 5. Technology Stack

| Technology | Application |
|---|---|
| React 19 | Frontend development |
| TypeScript | Type-safe application logic |
| Tailwind CSS | Responsive interface styling |
| Node.js | Server-side runtime |
| Express.js | Backend API development |
| Google Gemini AI | Intelligent document extraction |
| SQLite | Persistent data storage |
| Better-SQLite3 | Database operations |
| Multer | Document upload handling |
| Three.js | Interactive 3D visual elements |
| GSAP | Animation and visual transitions |
| Motion | Interface animations |
| Vite | Frontend development and build tooling |
| PDF-Lib | PDF document handling |

## 6. Project Directory Structure

```text
InvoiceIQ/
│
├── src/
│   ├── components/
│   │   ├── motion/
│   │   └── AppShell.tsx
│   │
│   ├── pages/
│   │   ├── LandingPage.tsx
│   │   ├── ExtractPage.tsx
│   │   ├── ReviewPage.tsx
│   │   ├── ReportsPage.tsx
│   │   ├── HistoryPage.tsx
│   │   ├── AnalyticsPage.tsx
│   │   └── SettingsPage.tsx
│   │
│   ├── lib/
│   │   ├── api.ts
│   │   ├── extraction.ts
│   │   ├── validation.ts
│   │   └── csv.ts
│   │
│   ├── types/
│   │   └── invoice.ts
│   │
│   └── App.tsx
│
├── server/
│   ├── ocr.ts
│   ├── db.ts
│   └── samples.ts
│
├── samples/
│   └── ground_truth.json
│
├── uploads/
│
├── server.ts
├── package.json
├── .env.example
└── README.md
```

## 7. Installation & Execution

### Prerequisites

Ensure the following are installed:

- Node.js
- npm
- Google Gemini API key

### Step 1: Clone the Repository

```bash
git clone <repository-url>
cd InvoiceIQ
```

### Step 2: Install Dependencies

```bash
npm install
```

### Step 3: Configure Environment Variables

Create a `.env` file in the root directory.

```env
GEMINI_API_KEY=your_gemini_api_key
APP_URL=your_application_url
```

The Gemini API key is required for AI-powered document extraction. Keep API credentials private and never commit your `.env` file.

### Step 4: Start the Application

```bash
npm run dev
```

The development server runs on:

```text
http://localhost:3000
```

### Step 5: Build the Application

```bash
npm run build
```

### Step 6: Run the Production Server

```bash
npm start
```

## 8. Application Modules

| Module | Purpose |
|---|---|
| Landing Page | Introduces the platform and its functionality |
| Extract Invoice | Uploads documents and initiates AI extraction |
| Invoice Review | Displays and edits extracted invoice information |
| Validation Reports | Presents discrepancies and validation results |
| Invoice History | Manages previously processed invoices |
| Analytics | Displays processing and financial insights |
| Settings | Configures validation and extraction parameters |

## 9. Testing & Quality Assurance

The project includes automated tests covering important application functionality.

- Financial validation testing.
- Invoice extraction utility testing.
- CSV generation testing.
- Backend API testing.
- Sample-based extraction evaluation.

Run the automated tests using:

```bash
npm test
```

Run TypeScript validation using:

```bash
npm run lint
```

## 10. Future Enhancements

- Integration with accounting software and ERP platforms.
- Advanced supplier and vendor management.
- Support for additional document languages and formats.
- Enhanced financial anomaly detection.
- Comprehensive audit trails and role-based access control.

## 11. Project Objective

The primary objective of InvoiceIQ is to develop an intelligent invoice processing solution that reduces repetitive manual work, improves financial data consistency, and simplifies the complete process of invoice extraction, verification, review, and reporting.

---

<p align="center">

### InvoiceIQ

**From Unstructured Invoices to Structured Financial Intelligence.**

*Intelligent Extraction. Automated Validation. Better Financial Management.*

</p>
