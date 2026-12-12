import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import type { AppRoute } from '../components/AppShell';
import { DataFlowBar, ScanReticle } from '../components/motion/MotionPrimitives';
import {
  confidenceColorClass,
  formatConfidencePct,
  formatMoney,
  StatusIndicator,
} from '../components/StatusText';
import {
  fetchInvoice,
  fetchInvoices,
  resetInvoiceCorrections,
  revalidateInvoiceDraft,
  saveInvoiceCorrections,
} from '../lib/api';
import { round2 } from '../lib/validation';
import type { InvoiceData, InvoiceRecord, LineItem, ValidationResult } from '../types/invoice';

interface ReviewPageProps {
  invoiceId: string | null;
  onSelectInvoice: (id: string) => void;
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
}

function parseInputNumber(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function ReviewPage({ invoiceId, onSelectInvoice, onNavigate }: ReviewPageProps) {
  const [record, setRecord] = useState<InvoiceRecord | null>(null);
  const [draft, setDraft] = useState<InvoiceData | null>(null);
  const [liveValidation, setLiveValidation] = useState<ValidationResult | null>(null);
  const [recentList, setRecentList] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revalidating, setRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'document' | 'rawText'>('document');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setNotice(null);

    async function load() {
      try {
        const listRes = await fetchInvoices({ page: 1, pageSize: 20 });
        if (!active) return;
        setRecentList(listRes.items);

        const targetId = invoiceId || listRes.items[0]?.id;
        if (!targetId) {
          setRecord(null);
          setDraft(null);
          setLiveValidation(null);
          setLoading(false);
          return;
        }

        const loaded = await fetchInvoice(targetId);
        if (!active) return;
        setRecord(loaded);
        setDraft(structuredClone(loaded.currentData));
        setLiveValidation(loaded.validation);
        if (!invoiceId) {
          onSelectInvoice(loaded.id);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load invoice.');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [invoiceId]);

  const hasUnsavedChanges = useMemo(() => {
    if (!record || !draft) return false;
    return JSON.stringify(record.currentData) !== JSON.stringify(draft);
  }, [record, draft]);

  const updateField = <K extends keyof InvoiceData>(key: K, value: InvoiceData[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    setNotice(null);
  };

  const updateLineItem = (idx: number, patch: Partial<LineItem>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextItems = prev.lineItems.map((item, i) => (i === idx ? { ...item, ...patch } : item));
      return { ...prev, lineItems: nextItems };
    });
    setNotice(null);
  };

  const handleAddLineItem = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextItem: LineItem = {
        id: `li-${Date.now()}`,
        description: '',
        hsnSac: null,
        quantity: 1,
        unitPrice: 0,
        taxRate: null,
        amount: 0,
        confidence: 1,
      };
      return { ...prev, lineItems: [...prev.lineItems, nextItem] };
    });
  };

  const handleDeleteLineItem = (idx: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, lineItems: prev.lineItems.filter((_, i) => i !== idx) };
    });
  };

  const handleAutoRecalcTotals = () => {
    if (!draft) return;
    const updatedItems = draft.lineItems.map((it) => {
      if (it.quantity !== null && it.unitPrice !== null) {
        return { ...it, amount: round2(it.quantity * it.unitPrice) };
      }
      return it;
    });
    const subtotal = round2(updatedItems.reduce((sum, it) => sum + (it.amount ?? 0), 0));
    const effectiveTax =
      draft.cgst !== null || draft.sgst !== null || draft.igst !== null
        ? round2((draft.cgst ?? 0) + (draft.sgst ?? 0) + (draft.igst ?? 0))
        : (draft.tax ?? 0);
    const grandTotal = round2(
      subtotal + effectiveTax + (draft.additionalCharges ?? 0) - (draft.discount ?? 0)
    );
    setDraft({
      ...draft,
      lineItems: updatedItems,
      subtotal,
      tax: effectiveTax > 0 ? effectiveTax : draft.tax,
      grandTotal,
    });
    setNotice('Recalculated line amounts, subtotal, and grand total.');
  };

  const handleRevalidate = async () => {
    if (!record || !draft) return;
    setRevalidating(true);
    setError(null);
    try {
      const val = await revalidateInvoiceDraft(record.id, draft);
      setLiveValidation(val);
      setNotice(`Revalidated: ${val.passedChecks} of ${val.totalChecks} checks passed (${val.status.replace('_', ' ')}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revalidation failed.');
    } finally {
      setRevalidating(false);
    }
  };

  const handleSave = async () => {
    if (!record || !draft) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveInvoiceCorrections(record.id, draft);
      setRecord(saved);
      setDraft(structuredClone(saved.currentData));
      setLiveValidation(saved.validation);
      setNotice('Corrections saved to database and revalidated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save corrections.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!record) return;
    setSaving(true);
    setError(null);
    try {
      const reset = await resetInvoiceCorrections(record.id);
      setRecord(reset);
      setDraft(structuredClone(reset.currentData));
      setLiveValidation(reset.validation);
      setNotice('Restored original extracted values.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 bg-slate-800/60 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 h-[520px] bg-slate-800/40 rounded-xl animate-pulse" />
          <div className="lg:col-span-7 h-[520px] bg-slate-800/40 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!record || !draft || !liveValidation) {
    return (
      <div className="rounded-xl hud-glass-panel p-10 text-center">
        <FileText className="w-8 h-8 text-slate-500 mx-auto mb-3" aria-hidden="true" />
        <h2 className="font-display text-lg font-semibold text-white">No Invoices Available to Review</h2>
        <p className="mt-1.5 text-sm text-slate-400">
          Upload a PDF/image invoice or process a sample document to start reviewing extracted fields.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('extract')}
          className="mt-5 px-5 py-2.5 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#090E1A] text-sm font-semibold"
        >
          Go to Extract Invoice
        </button>
      </div>
    );
  }

  const orig = record.originalData;
  const isFieldEdited = (key: keyof InvoiceData) =>
    JSON.stringify(orig[key] ?? null) !== JSON.stringify(draft[key] ?? null);

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 pb-4 border-b border-slate-800">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="min-w-0">
              <label htmlFor="review-invoice-selector" className="sr-only">
                Select invoice to review
              </label>
              <select
                id="review-invoice-selector"
                value={record.id}
                onChange={(e) => onSelectInvoice(e.target.value)}
                className="max-w-[270px] truncate px-3 py-1.5 rounded-lg bg-[#11192C] border border-slate-700 text-xs text-white focus:outline-none focus:border-lime-400"
              >
                {recentList.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {(inv.currentData.vendorName || inv.fileName)} · {inv.currentData.invoiceNumber || inv.id}
                  </option>
                ))}
              </select>
            </div>

            <StatusIndicator status={liveValidation.status} />

            <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
              {formatConfidencePct(record.overallConfidence)} conf
            </span>

            {(record.isCorrected || hasUnsavedChanges) && (
              <span className="text-xs text-lime-300 font-medium whitespace-nowrap">
                {hasUnsavedChanges ? 'Unsaved' : 'Corrected'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoRecalcTotals}
              className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              Auto-Sum
            </button>
            <button
              type="button"
              disabled={revalidating}
              onClick={handleRevalidate}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${revalidating ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Revalidate</span>
            </button>
            <button
              type="button"
              disabled={saving || (!record.isCorrected && !hasUnsavedChanges)}
              onClick={handleReset}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 disabled:opacity-40 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Changes</span>
            </button>
            <a
              href={`/api/invoices/${encodeURIComponent(record.id)}/export`}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-3.5 py-1.5 rounded-lg bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#090E1A] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Corrections'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="alert"
          className="rounded-lg bg-rose-950/40 border border-rose-500/40 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </motion.div>
      )}
      {notice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="rounded-lg bg-lime-950/35 border border-lime-500/40 px-4 py-3 text-xs text-lime-200"
        >
          {notice}
        </motion.div>
      )}

      {/* Split Review Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Original Document Preview */}
        <div className="lg:col-span-5 rounded-xl hud-glass-panel overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{record.fileName}</div>
              <div className="text-[11px] text-slate-400">
                {record.mimeType} · {record.extractionMethod}
              </div>
            </div>
            <div className="inline-flex p-0.5 rounded-md bg-[#090E1A] border border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewTab('document')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                  previewTab === 'document' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Document
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('rawText')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                  previewTab === 'rawText' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                OCR Text
              </button>
            </div>
          </div>

          <div className="relative bg-[#090E1A] min-h-[520px] max-h-[720px] overflow-auto">
            {previewTab === 'document' && record.mimeType === 'application/pdf' ? (
              <iframe
                title={`Original PDF preview for ${record.fileName}`}
                src={`/api/invoices/${encodeURIComponent(record.id)}/file`}
                className="w-full h-[640px] border-0 bg-white"
              />
            ) : previewTab === 'document' && record.mimeType.startsWith('image/') ? (
              <div className="relative p-4 flex items-center justify-center">
                <ScanReticle active={saving || revalidating} tone="lime" />
                <img
                  src={`/api/invoices/${encodeURIComponent(record.id)}/file`}
                  alt={`Original invoice scan ${record.fileName}`}
                  referrerPolicy="no-referrer"
                  className="max-w-full rounded-lg border border-slate-800"
                />
              </div>
            ) : (
              <div className="relative min-h-[520px]">
                <ScanReticle active={saving || revalidating} tone="amber" />
                <pre className="p-4 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {record.rawText || 'No raw OCR text captured for this document.'}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Right: Editable Fields + Line Items + Validation Warnings */}
        <div className="lg:col-span-7 space-y-6">
          {/* Validation Warnings Summary */}
          <div className="rounded-xl hud-glass-panel p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-sm font-semibold text-white">
                Financial &amp; Structural Validation ({liveValidation.passedChecks}/{liveValidation.totalChecks} Passed)
              </h2>
              <span className="text-xs font-mono text-slate-400">
                Tolerance ±{liveValidation.toleranceUsed.toFixed(2)}
              </span>
            </div>

            <DataFlowBar
              percent={
                liveValidation.totalChecks > 0
                  ? Math.round((liveValidation.passedChecks / liveValidation.totalChecks) * 100)
                  : 0
              }
              colorClass={
                liveValidation.status === 'valid'
                  ? 'bg-lime-400'
                  : liveValidation.status === 'needs_review'
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
              }
              heightClass="h-1.5"
            />

            {liveValidation.issues.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-lime-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>All arithmetic, tax, date, and duplicate checks passed within tolerance.</span>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {liveValidation.issues.map((issue, idx) => (
                  <li
                    key={`${issue.code}-${idx}`}
                    className="rounded-lg bg-[#0B1120] border border-slate-800 p-3 text-xs"
                  >
                    <div className="flex items-center gap-2 font-medium">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          issue.severity === 'error' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className={issue.severity === 'error' ? 'text-rose-300' : 'text-amber-300'}>
                        {issue.message}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-400 leading-relaxed pl-5">{issue.explanation}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Header & Vendor Details Form */}
          <div className="rounded-xl hud-glass-panel p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-white">
              Extracted Header &amp; Vendor Fields
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldInput
                id="field-vendorName"
                label="Vendor Name"
                value={draft.vendorName ?? ''}
                originalValue={orig.vendorName}
                edited={isFieldEdited('vendorName')}
                confidence={record.confidence.vendorName}
                onChange={(v) => updateField('vendorName', v || null)}
              />
              <FieldInput
                id="field-vendorTaxId"
                label="Vendor Tax ID / GSTIN"
                value={draft.vendorTaxId ?? ''}
                originalValue={orig.vendorTaxId}
                edited={isFieldEdited('vendorTaxId')}
                confidence={record.confidence.vendorTaxId}
                onChange={(v) => updateField('vendorTaxId', v || null)}
              />
              <FieldInput
                id="field-invoiceNumber"
                label="Invoice Number"
                value={draft.invoiceNumber ?? ''}
                originalValue={orig.invoiceNumber}
                edited={isFieldEdited('invoiceNumber')}
                confidence={record.confidence.invoiceNumber}
                mono
                onChange={(v) => updateField('invoiceNumber', v || null)}
              />
              <FieldInput
                id="field-purchaseOrderNumber"
                label="Purchase Order Number"
                value={draft.purchaseOrderNumber ?? ''}
                originalValue={orig.purchaseOrderNumber}
                edited={isFieldEdited('purchaseOrderNumber')}
                confidence={record.confidence.purchaseOrderNumber}
                mono
                onChange={(v) => updateField('purchaseOrderNumber', v || null)}
              />
              <FieldInput
                id="field-invoiceDate"
                label="Invoice Date (YYYY-MM-DD)"
                value={draft.invoiceDate ?? ''}
                originalValue={orig.invoiceDate}
                edited={isFieldEdited('invoiceDate')}
                confidence={record.confidence.invoiceDate}
                mono
                onChange={(v) => updateField('invoiceDate', v || null)}
              />
              <FieldInput
                id="field-dueDate"
                label="Due Date (YYYY-MM-DD)"
                value={draft.dueDate ?? ''}
                originalValue={orig.dueDate}
                edited={isFieldEdited('dueDate')}
                confidence={record.confidence.dueDate}
                mono
                onChange={(v) => updateField('dueDate', v || null)}
              />
              <FieldInput
                id="field-currency"
                label="Currency (ISO-4217)"
                value={draft.currency ?? ''}
                originalValue={orig.currency}
                edited={isFieldEdited('currency')}
                confidence={record.confidence.currency}
                mono
                onChange={(v) => updateField('currency', v ? v.toUpperCase() : null)}
              />
              <FieldInput
                id="field-vendorAddress"
                label="Vendor Address"
                value={draft.vendorAddress ?? ''}
                originalValue={orig.vendorAddress}
                edited={isFieldEdited('vendorAddress')}
                onChange={(v) => updateField('vendorAddress', v || null)}
              />
            </div>
          </div>

          {/* Line Items Table */}
          <div className="rounded-xl hud-glass-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Line Items ({draft.lineItems.length})
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Computed Subtotal: <span className="font-mono text-slate-200">{formatMoney(liveValidation.computedSubtotal, draft.currency)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddLineItem}
                className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-lime-400/60 text-xs font-medium text-lime-300 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Line Item</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-left">
                    <th className="py-2 pr-2 font-medium">Description</th>
                    <th className="py-2 px-1.5 font-medium w-20">HSN/SAC</th>
                    <th className="py-2 px-1.5 font-medium w-20 text-right">Qty</th>
                    <th className="py-2 px-1.5 font-medium w-20 text-right">Unit Price</th>
                    <th className="py-2 px-1.5 font-medium w-24 text-right">Amount</th>
                    <th className="py-2 pl-1.5 w-8"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {draft.lineItems.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-800/20">
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          aria-label={`Line ${idx + 1} description`}
                          value={item.description}
                          onChange={(e) => updateLineItem(idx, { description: e.target.value })}
                          className="w-full min-w-[180px] px-2.5 py-1.5 rounded bg-[#090E1A] border border-slate-800 text-slate-100 focus:outline-none focus:border-lime-400"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="text"
                          aria-label={`Line ${idx + 1} HSN or SAC`}
                          value={item.hsnSac ?? ''}
                          onChange={(e) => updateLineItem(idx, { hsnSac: e.target.value || null })}
                          className="w-full px-2 py-1.5 rounded bg-[#090E1A] border border-slate-800 font-mono text-slate-200 focus:outline-none focus:border-lime-400"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Line ${idx + 1} quantity`}
                          value={item.quantity ?? ''}
                          onChange={(e) => updateLineItem(idx, { quantity: parseInputNumber(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded bg-[#090E1A] border border-slate-800 font-mono tabular-nums text-right text-slate-100 focus:outline-none focus:border-lime-400"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Line ${idx + 1} unit price`}
                          value={item.unitPrice ?? ''}
                          onChange={(e) => updateLineItem(idx, { unitPrice: parseInputNumber(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded bg-[#090E1A] border border-slate-800 font-mono tabular-nums text-right text-slate-100 focus:outline-none focus:border-lime-400"
                        />
                      </td>
                      <td className="py-2 px-1.5">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Line ${idx + 1} amount`}
                          value={item.amount ?? ''}
                          onChange={(e) => updateLineItem(idx, { amount: parseInputNumber(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded bg-[#090E1A] border border-slate-800 font-mono tabular-nums text-right text-white font-medium focus:outline-none focus:border-lime-400"
                        />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          aria-label={`Delete line item ${idx + 1}`}
                          onClick={() => handleDeleteLineItem(idx)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Financial Totals & GST Breakdown */}
          <div className="rounded-xl hud-glass-panel p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-white">
              Totals, Taxes &amp; Adjustments
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <NumericFieldInput
                id="field-subtotal"
                label="Subtotal"
                value={draft.subtotal}
                originalValue={orig.subtotal}
                edited={isFieldEdited('subtotal')}
                confidence={record.confidence.subtotal}
                onChange={(v) => updateField('subtotal', v)}
              />
              <NumericFieldInput
                id="field-tax"
                label="Total Tax"
                value={draft.tax}
                originalValue={orig.tax}
                edited={isFieldEdited('tax')}
                confidence={record.confidence.tax}
                onChange={(v) => updateField('tax', v)}
              />
              <NumericFieldInput
                id="field-cgst"
                label="CGST"
                value={draft.cgst}
                originalValue={orig.cgst}
                edited={isFieldEdited('cgst')}
                confidence={record.confidence.cgst}
                onChange={(v) => updateField('cgst', v)}
              />
              <NumericFieldInput
                id="field-sgst"
                label="SGST"
                value={draft.sgst}
                originalValue={orig.sgst}
                edited={isFieldEdited('sgst')}
                confidence={record.confidence.sgst}
                onChange={(v) => updateField('sgst', v)}
              />
              <NumericFieldInput
                id="field-igst"
                label="IGST"
                value={draft.igst}
                originalValue={orig.igst}
                edited={isFieldEdited('igst')}
                confidence={record.confidence.igst}
                onChange={(v) => updateField('igst', v)}
              />
              <NumericFieldInput
                id="field-discount"
                label="Discount"
                value={draft.discount}
                originalValue={orig.discount}
                edited={isFieldEdited('discount')}
                confidence={record.confidence.discount}
                onChange={(v) => updateField('discount', v)}
              />
              <NumericFieldInput
                id="field-additionalCharges"
                label="Additional Charges"
                value={draft.additionalCharges}
                originalValue={orig.additionalCharges}
                edited={isFieldEdited('additionalCharges')}
                confidence={record.confidence.additionalCharges}
                onChange={(v) => updateField('additionalCharges', v)}
              />
              <NumericFieldInput
                id="field-grandTotal"
                label="Grand Total"
                value={draft.grandTotal}
                originalValue={orig.grandTotal}
                edited={isFieldEdited('grandTotal')}
                confidence={record.confidence.grandTotal}
                highlight
                onChange={(v) => updateField('grandTotal', v)}
              />
            </div>

            {liveValidation.computedGrandTotal !== null && (
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                <span>
                  Calculated Expected Grand Total:{' '}
                  <strong className="font-mono tabular-nums text-slate-200">
                    {formatMoney(liveValidation.computedGrandTotal, draft.currency)}
                  </strong>
                </span>
                <span>
                  Original Extracted Total:{' '}
                  <strong className="font-mono tabular-nums text-slate-300">
                    {formatMoney(orig.grandTotal, orig.currency)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldInput(props: {
  id: string;
  label: string;
  value: string;
  originalValue?: string | null;
  edited: boolean;
  confidence?: number;
  mono?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label htmlFor={props.id} className="text-xs font-medium text-slate-300">
          {props.label}
        </label>
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
          {props.edited && (
            <span className="text-lime-400" title={`Original: ${props.originalValue ?? 'Empty'}`}>
              Orig: {props.originalValue ?? '—'}
            </span>
          )}
          {typeof props.confidence === 'number' && props.confidence > 0 && (
            <span className={confidenceColorClass(props.confidence)}>
              {formatConfidencePct(props.confidence)}
            </span>
          )}
        </div>
      </div>
      <input
        id={props.id}
        type="text"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className={`w-full px-3 py-2 rounded-lg bg-[#090E1A] border text-sm text-slate-100 focus:outline-none focus:border-lime-400 ${
          props.edited ? 'border-lime-400/50' : 'border-slate-700'
        } ${props.mono ? 'font-mono tabular-nums' : ''}`}
      />
    </div>
  );
}

function NumericFieldInput(props: {
  id: string;
  label: string;
  value: number | null;
  originalValue: number | null;
  edited: boolean;
  confidence?: number;
  highlight?: boolean;
  onChange: (value: number | null) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label htmlFor={props.id} className="text-xs font-medium text-slate-300 truncate">
          {props.label}
        </label>
        {typeof props.confidence === 'number' && props.confidence > 0 && (
          <span className={`text-[11px] font-mono tabular-nums ${confidenceColorClass(props.confidence)}`}>
            {formatConfidencePct(props.confidence)}
          </span>
        )}
      </div>
      <input
        id={props.id}
        type="number"
        step="any"
        value={props.value ?? ''}
        onChange={(e) => props.onChange(parseInputNumber(e.target.value))}
        className={`w-full px-3 py-2 rounded-lg bg-[#090E1A] border font-mono tabular-nums text-sm text-right focus:outline-none focus:border-lime-400 ${
          props.edited ? 'border-lime-400/60' : 'border-slate-700'
        } ${props.highlight ? 'text-lime-300 font-semibold' : 'text-slate-100'}`}
      />
      {props.edited && (
        <div className="text-[11px] font-mono text-lime-400/90 mt-1 text-right">
          Orig: {props.originalValue !== null ? props.originalValue.toFixed(2) : '—'}
        </div>
      )}
    </div>
  );
}
