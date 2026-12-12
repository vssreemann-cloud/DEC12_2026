export type ValidationStatus = 'valid' | 'needs_review' | 'invalid' | 'incomplete';

export type ValidationSeverity = 'error' | 'warning' | 'info';

export type ValidationCategory =
  | 'missing_field'
  | 'line_item_math'
  | 'subtotal_mismatch'
  | 'tax_mismatch'
  | 'grand_total_mismatch'
  | 'date_inconsistency'
  | 'currency_inconsistency'
  | 'duplicate_invoice'
  | 'low_confidence';

export interface LineItem {
  id: string;
  description: string;
  hsnSac?: string | null;
  quantity: number | null;
  unitPrice: number | null;
  taxRate?: number | null;
  amount: number | null;
  confidence?: number;
}

export interface InvoiceData {
  vendorName: string | null;
  vendorTaxId?: string | null;
  vendorAddress?: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  purchaseOrderNumber: string | null;
  currency: string | null;
  lineItems: LineItem[];
  subtotal: number | null;
  tax: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  discount: number | null;
  additionalCharges: number | null;
  grandTotal: number | null;
  notes?: string | null;
}

export interface FieldConfidence {
  vendorName: number;
  vendorTaxId?: number;
  invoiceNumber: number;
  invoiceDate: number;
  dueDate: number;
  purchaseOrderNumber: number;
  currency: number;
  lineItems: number;
  subtotal: number;
  tax: number;
  cgst: number;
  sgst: number;
  igst: number;
  discount: number;
  additionalCharges: number;
  grandTotal: number;
}

export interface ValidationIssue {
  code: string;
  category: ValidationCategory;
  severity: ValidationSeverity;
  field?: string;
  message: string;
  explanation: string;
  expectedValue?: string | number | null;
  actualValue?: string | number | null;
}

export interface ValidationResult {
  status: ValidationStatus;
  issues: ValidationIssue[];
  missingFields: string[];
  lowConfidenceFields: string[];
  duplicateMatches: Array<{
    id: string;
    invoiceNumber: string | null;
    vendorName: string | null;
    createdAt: string;
    reason: 'invoice_number_vendor' | 'file_hash';
  }>;
  computedSubtotal: number | null;
  computedEffectiveTax: number;
  computedGrandTotal: number | null;
  toleranceUsed: number;
  passedChecks: number;
  totalChecks: number;
}

export type SourceType = 'pdf' | 'image' | 'text' | 'sample';

export interface InvoiceRecord {
  id: string;
  fileHash: string;
  fileName: string;
  mimeType: string;
  filePath: string | null;
  sourceType: SourceType;
  rawText: string | null;
  originalData: InvoiceData;
  currentData: InvoiceData;
  confidence: FieldConfidence;
  overallConfidence: number;
  validation: ValidationResult;
  status: ValidationStatus;
  isCorrected: boolean;
  processingMs: number;
  extractionMethod: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  validationTolerance: number;
  confidenceThreshold: number;
  maxFileSizeMb: number;
  duplicateCheckEnabled: boolean;
  defaultCurrency: string;
}

export interface SystemHealth {
  status: 'ok' | 'degraded';
  database: 'connected' | 'error';
  ocrAvailable: boolean;
  ocrModel: string;
  supportedFormats: string[];
  maxFileSizeMb: number;
  maxPagesRecommended: number;
  serverTime: string;
}

export interface AnalyticsSummary {
  totalInvoices: number;
  statusCounts: Record<ValidationStatus, number>;
  correctedCount: number;
  averageConfidence: number;
  averageProcessingMs: number;
  currencyBreakdown: Array<{
    currency: string;
    count: number;
    totalAmount: number;
  }>;
  topErrorCategories: Array<{
    category: ValidationCategory;
    label: string;
    count: number;
  }>;
  dailyTrends: Array<{
    date: string;
    count: number;
    validCount: number;
    avgConfidence: number;
  }>;
}

export interface SampleInvoiceMeta {
  slug: string;
  title: string;
  subtitle: string;
  currency: string;
  sourceFormat: 'pdf' | 'text';
  tags: string[];
  hasDiscrepancy: boolean;
}

export interface GroundTruthAccuracyReport {
  slug: string;
  matchedFields: number;
  totalFields: number;
  accuracyPercent: number;
  fieldResults: Array<{
    field: string;
    expected: unknown;
    extracted: unknown;
    matched: boolean;
  }>;
}
