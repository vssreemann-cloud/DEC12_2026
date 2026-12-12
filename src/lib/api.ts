import type {
  AnalyticsSummary,
  AppSettings,
  InvoiceData,
  InvoiceRecord,
  SampleInvoiceMeta,
  SystemHealth,
  ValidationResult,
} from '../types/invoice';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg =
      res.status === 504 || res.status === 502
        ? `Server timed out while processing (${res.status}). Please try again.`
        : `Request failed (${res.status})`;
    try {
      const rawText = await res.text();
      if (rawText) {
        try {
          const errBody = JSON.parse(rawText) as { error?: string };
          if (errBody.error) msg = errBody.error;
        } catch {
          if (!rawText.trim().startsWith('<')) {
            msg = rawText.trim().slice(0, 240);
          }
        }
      }
    } catch {
      // Ignore body read failure
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<SystemHealth> {
  const res = await fetch('/api/health');
  return handleResponse<SystemHealth>(res);
}

export async function fetchSettings(): Promise<AppSettings> {
  const res = await fetch('/api/settings');
  return handleResponse<AppSettings>(res);
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleResponse<AppSettings>(res);
}

export interface SampleWithTruth extends SampleInvoiceMeta {
  groundTruth: InvoiceData;
}

export async function fetchSamples(): Promise<SampleWithTruth[]> {
  const res = await fetch('/api/samples');
  const data = await handleResponse<{ samples: SampleWithTruth[] }>(res);
  return data.samples;
}

export async function processSampleInvoice(slug: string): Promise<InvoiceRecord> {
  const res = await fetch(`/api/samples/${encodeURIComponent(slug)}/process`, {
    method: 'POST',
  });
  return handleResponse<InvoiceRecord>(res);
}

export async function extractFromFile(file: File): Promise<InvoiceRecord> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/invoices/extract', {
    method: 'POST',
    body: form,
  });
  return handleResponse<InvoiceRecord>(res);
}

export async function extractFromText(text: string, fileName?: string): Promise<InvoiceRecord> {
  const res = await fetch('/api/invoices/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, fileName }),
  });
  return handleResponse<InvoiceRecord>(res);
}

export interface ListInvoicesParams {
  search?: string;
  status?: string;
  currency?: string;
  correctedOnly?: boolean;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface PaginatedInvoices {
  items: InvoiceRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function fetchInvoices(params: ListInvoicesParams = {}): Promise<PaginatedInvoices> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.status) qs.set('status', params.status);
  if (params.currency) qs.set('currency', params.currency);
  if (params.correctedOnly) qs.set('correctedOnly', 'true');
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortDir) qs.set('sortDir', params.sortDir);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/invoices?${qs.toString()}`);
  return handleResponse<PaginatedInvoices>(res);
}

export async function fetchInvoice(id: string): Promise<InvoiceRecord> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`);
  return handleResponse<InvoiceRecord>(res);
}

export async function saveInvoiceCorrections(id: string, data: InvoiceData): Promise<InvoiceRecord> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return handleResponse<InvoiceRecord>(res);
}

export async function revalidateInvoiceDraft(id: string, data: InvoiceData): Promise<ValidationResult> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}/revalidate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await handleResponse<{ validation: ValidationResult }>(res);
  return body.validation;
}

export async function resetInvoiceCorrections(id: string): Promise<InvoiceRecord> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}/reset`, {
    method: 'POST',
  });
  return handleResponse<InvoiceRecord>(res);
}

export async function deleteInvoice(id: string): Promise<void> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await handleResponse<{ deleted: boolean }>(res);
}

export interface ValidationReportRow {
  id: string;
  fileName: string;
  vendorName: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  currency: string | null;
  grandTotal: number | null;
  overallConfidence: number;
  status: InvoiceRecord['status'];
  isCorrected: boolean;
  validation: ValidationResult;
  createdAt: string;
}

export async function fetchValidationReports(): Promise<ValidationReportRow[]> {
  const res = await fetch('/api/reports/validation');
  const body = await handleResponse<{ reports: ValidationReportRow[] }>(res);
  return body.reports;
}

export async function fetchAnalytics(): Promise<AnalyticsSummary> {
  const res = await fetch('/api/analytics');
  return handleResponse<AnalyticsSummary>(res);
}
