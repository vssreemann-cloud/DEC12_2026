import {
  AlertCircle,
  ArrowRight,
  FileText,
  FileUp,
  Loader2,
  Play,
  Type as TypeIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import type { AppRoute } from '../components/AppShell';
import { ScanReticle } from '../components/motion/MotionPrimitives';
import {
  extractFromFile,
  extractFromText,
  fetchHealth,
  fetchSamples,
  processSampleInvoice,
  type SampleWithTruth,
} from '../lib/api';
import type { InvoiceRecord, SystemHealth } from '../types/invoice';

interface ExtractPageProps {
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
}

const SAMPLE_PASTE_TEXT = `TAX INVOICE
Vendor: Cascade Precision Packaging Inc.
Tax ID: US-EIN-74-9012834
Invoice No: CPP-2026-309
Invoice Date: 2026-11-22
Due Date: 2026-12-22
PO Number: PO-55210
Currency: USD

1. Heavy-Duty Corrugated Shipping Cartons (Qty: 120, Unit Price: 4.50) = 540.00
2. Custom Biodegradable Foam Inserts (Qty: 120, Unit Price: 1.75) = 210.00

Subtotal: 750.00
Discount: 25.00
Freight Charge: 40.00
Tax (8%): 60.00
Grand Total: 825.00`;

export function ExtractPage({ onNavigate }: ExtractPageProps) {
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [textLabel, setTextLabel] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lastRecord, setLastRecord] = useState<InvoiceRecord | null>(null);
  const [samples, setSamples] = useState<SampleWithTruth[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchSamples().then(setSamples).catch(() => {});
    fetchHealth().then(setHealth).catch(() => {});
  }, []);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size === 0) {
      setError('The selected file is empty (0 bytes).');
      return;
    }
    const maxMb = health?.maxFileSizeMb ?? 15;
    if (file.size > maxMb * 1024 * 1024) {
      setError(`File exceeds the ${maxMb} MB maximum upload limit.`);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePick(file);
  };

  const handleExtractFile = async () => {
    if (!selectedFile) {
      setError('Choose or drop a PDF, PNG, or JPG/JPEG invoice before extracting.');
      return;
    }
    setError(null);
    setIsProcessing(true);
    setProcessingLabel(`Running OCR & financial validation on ${selectedFile.name}...`);
    try {
      const record = await extractFromFile(selectedFile);
      setLastRecord(record);
      onNavigate('review', record.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setIsProcessing(false);
      setProcessingLabel('');
    }
  };

  const handleExtractText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pastedText.trim().length < 15) {
      setError('Paste complete invoice text (at least 15 characters) before extracting.');
      return;
    }
    setError(null);
    setIsProcessing(true);
    setProcessingLabel('Parsing pasted invoice text and validating totals...');
    try {
      const record = await extractFromText(
        pastedText,
        textLabel.trim() ? `${textLabel.trim()}.txt` : undefined
      );
      setLastRecord(record);
      onNavigate('review', record.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Text extraction failed.');
    } finally {
      setIsProcessing(false);
      setProcessingLabel('');
    }
  };

  const handleRunSample = async (sample: SampleWithTruth) => {
    setError(null);
    setIsProcessing(true);
    setProcessingLabel(`Processing sample PDF "${sample.title}" through OCR pipeline...`);
    try {
      const record = await processSampleInvoice(sample.slug);
      setLastRecord(record);
      onNavigate('review', record.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sample extraction failed.');
    } finally {
      setIsProcessing(false);
      setProcessingLabel('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Extract Invoice Data
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Upload a PDF or image scan, paste raw invoice text, or process a built-in benchmark sample.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex p-1 rounded-lg hud-glass-panel self-start">
          <button
            type="button"
            onClick={() => {
              setMode('file');
              setError(null);
            }}
            className={`relative px-3.5 py-2 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
              mode === 'file' ? 'text-[#090E1A] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            {mode === 'file' && (
              <motion.span
                layoutId="extract-mode-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-md bg-lime-400"
                aria-hidden="true"
              />
            )}
            <FileUp className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
            <span className="relative z-10">Upload Document</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('text');
              setError(null);
            }}
            className={`relative px-3.5 py-2 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
              mode === 'text' ? 'text-[#090E1A] font-semibold' : 'text-slate-300 hover:text-white'
            }`}
          >
            {mode === 'text' && (
              <motion.span
                layoutId="extract-mode-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-md bg-lime-400"
                aria-hidden="true"
              />
            )}
            <TypeIcon className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
            <span className="relative z-10">Paste Invoice Text</span>
          </button>
        </div>
      </div>

      {/* Status / Error / Processing Banners */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="alert"
          className="rounded-xl bg-rose-950/45 border border-rose-500/40 p-4 flex items-start gap-3 text-sm text-rose-200"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <div className="font-medium text-rose-100">Extraction Error</div>
            <div className="mt-0.5 text-rose-200/90">{error}</div>
          </div>
        </motion.div>
      )}

      {isProcessing && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          aria-live="polite"
          className="relative overflow-hidden rounded-xl hud-glass-panel border-lime-400/50 p-5 space-y-3"
        >
          <ScanReticle active tone="lime" />
          <div className="relative z-10 flex items-center gap-4">
            <Loader2 className="w-5 h-5 text-lime-400 animate-spin shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white">Extracting &amp; Validating Invoice</div>
              <div className="text-xs text-slate-300 mt-0.5">{processingLabel}</div>
            </div>
          </div>
          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono text-slate-300">
            <div className="rounded bg-[#090E1A]/80 border border-lime-400/35 px-2.5 py-1.5 text-lime-300">
              1. Signature Check
            </div>
            <div className="rounded bg-[#090E1A]/80 border border-lime-400/35 px-2.5 py-1.5 text-lime-300">
              2. Multimodal OCR
            </div>
            <div className="rounded bg-[#090E1A]/80 border border-amber-300/35 px-2.5 py-1.5 text-amber-200">
              3. GST &amp; Line Items
            </div>
            <div className="rounded bg-[#090E1A]/80 border border-slate-700 px-2.5 py-1.5 text-slate-300">
              4. Tolerance Audit
            </div>
          </div>
        </motion.div>
      )}

      {/* Main Upload / Paste Workspace + Supported Formats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-xl hud-glass-panel p-6">
          {mode === 'file' ? (
            <div className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`relative overflow-hidden rounded-xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors ${
                  dragActive
                    ? 'border-lime-400 bg-lime-400/8'
                    : 'border-slate-700/80 hover:border-lime-400/40 bg-[#0B1120]/70'
                }`}
              >
                <ScanReticle active={dragActive || isProcessing || Boolean(selectedFile)} tone="lime" />
                <FileUp className="relative z-10 w-9 h-9 text-lime-400 mx-auto mb-3" aria-hidden="true" />
                <p className="relative z-10 font-display text-base font-semibold text-white">
                  Drag and drop an invoice file here
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Supports single or multi-page PDF, PNG, JPG, and JPEG up to {health?.maxFileSizeMb ?? 15} MB
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <label
                    htmlFor="invoice-file-input"
                    className="cursor-pointer px-4 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 hover:text-white transition-colors"
                  >
                    Browse File
                  </label>
                  <input
                    ref={fileInputRef}
                    id="invoice-file-input"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain"
                    className="sr-only"
                    onChange={(e) => {
                      handleFilePick(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {selectedFile && (
                    <span className="text-xs font-mono text-lime-300">
                      {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <span className="text-xs text-slate-400">
                  OCR Model: {health?.ocrModel ?? 'gemini-4-hydrogen'} · Magic-byte verified
                </span>
                <button
                  type="button"
                  disabled={isProcessing || !selectedFile}
                  onClick={handleExtractFile}
                  className="px-5 py-2.5 rounded-lg bg-lime-400 hover:bg-lime-300 disabled:opacity-45 disabled:pointer-events-none text-[#090E1A] text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Extract &amp; Validate</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleExtractText} className="space-y-4">
              <div>
                <label htmlFor="pasted-label" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Document Reference Name (optional)
                </label>
                <input
                  id="pasted-label"
                  type="text"
                  value={textLabel}
                  onChange={(e) => setTextLabel(e.target.value)}
                  placeholder="e.g., cascade-packaging-nov-2026"
                  className="w-full px-3.5 py-2 rounded-lg bg-[#090E1A] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-lime-400"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="pasted-invoice-text" className="block text-xs font-medium text-slate-300">
                    Raw Invoice or Receipt Text
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPastedText(SAMPLE_PASTE_TEXT);
                      setTextLabel('cascade-packaging-nov-2026');
                    }}
                    className="text-xs text-lime-400 hover:text-lime-300 font-medium"
                  >
                    Load Example Text
                  </button>
                </div>
                <textarea
                  id="pasted-invoice-text"
                  rows={10}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste email invoice text, OCR output, or receipt breakdown..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090E1A] border border-slate-700 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-lime-400"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isProcessing || pastedText.trim().length < 15}
                  className="px-5 py-2.5 rounded-lg bg-lime-400 hover:bg-lime-300 disabled:opacity-45 disabled:pointer-events-none text-[#090E1A] text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Extract From Text</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Supported Formats & Limits Sidebar */}
        <div className="lg:col-span-4 rounded-xl hud-glass-panel p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Formats &amp; Upload Limits
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Files are validated server-side before OCR processing.
            </p>
          </div>

          <dl className="space-y-3 text-xs border-t border-slate-800 pt-4">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Supported Formats</dt>
              <dd className="font-mono text-slate-100 text-right">PDF, PNG, JPG, JPEG, Text</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Maximum File Size</dt>
              <dd className="font-mono tabular-nums text-slate-100">{health?.maxFileSizeMb ?? 15} MB</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Multi-Page PDFs</dt>
              <dd className="font-mono text-slate-100">Up to {health?.maxPagesRecommended ?? 10} pages</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">OCR Engine Status</dt>
              <dd
                className={`font-medium ${
                  !health
                    ? 'text-slate-400'
                    : health.ocrAvailable
                      ? 'text-lime-400'
                      : 'text-amber-400'
                }`}
              >
                {!health ? 'Checking...' : health.ocrAvailable ? 'Connected' : 'Unavailable'}
              </dd>
            </div>
          </dl>

          {lastRecord && (
            <div className="border-t border-slate-800 pt-4">
              <div className="text-xs text-slate-400 mb-1.5">Last Extracted Record</div>
              <button
                type="button"
                onClick={() => onNavigate('review', lastRecord.id)}
                className="w-full text-left text-xs text-lime-400 hover:text-lime-300 font-medium inline-flex items-center justify-between"
              >
                <span className="truncate">{lastRecord.currentData.vendorName ?? lastRecord.fileName}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Built-in Sample Invoices */}
      <section className="space-y-4 pt-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            Sample Invoices &amp; Ground-Truth Benchmarks
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Process real generated PDF invoices (including Indian GST and multi-page documents) through the live OCR pipeline.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {samples.map((sample) => (
            <div
              key={sample.slug}
              className="rounded-xl hud-glass-panel-interactive p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-sm font-semibold text-white">{sample.title}</h3>
                  <span className="font-mono text-xs text-slate-400 shrink-0">{sample.currency}</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{sample.subtitle}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  {sample.tags.map((tag, i) => (
                    <React.Fragment key={tag}>
                      {i > 0 && <span aria-hidden="true">·</span>}
                      <span>{tag}</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                <a
                  href={`/api/samples/${encodeURIComponent(sample.slug)}/file`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Preview PDF</span>
                </a>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => handleRunSample(sample)}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-lime-400 hover:text-[#090E1A] text-slate-100 text-xs font-medium transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Process Sample</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
