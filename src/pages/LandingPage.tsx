import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import {
  BACKDROP_IMAGE_URL,
  WORKSPACE_NAV_ITEMS,
  type AppRoute,
} from '../components/AppShell';
import { HeroThreeScene } from '../components/motion/HeroThreeScene';
import { AnimatedCounter, ScanReticle } from '../components/motion/MotionPrimitives';
import { ScrollStorySection } from '../components/motion/ScrollStorySection';
import { usePrefersReducedMotion } from '../components/motion/usePrefersReducedMotion';
import { extractFromFile, fetchAnalytics, fetchHealth } from '../lib/api';
import type { AnalyticsSummary, SystemHealth } from '../types/invoice';

interface LandingPageProps {
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const heroFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchAnalytics().then(setAnalytics).catch(() => {});
    fetchHealth().then(setHealth).catch(() => {});
  }, []);

  const handleQuickUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (file.size === 0) {
      setUploadError('The selected file is empty (0 bytes).');
      return;
    }
    const maxMb = health?.maxFileSizeMb ?? 15;
    if (file.size > maxMb * 1024 * 1024) {
      setUploadError(`File exceeds the ${maxMb} MB maximum upload limit.`);
      return;
    }

    setUploading(true);
    try {
      const record = await extractFromFile(file);
      onNavigate('review', record.id);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Extraction failed.');
      setUploading(false);
    }
  };

  const handleHeroDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    void handleQuickUpload(file);
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 relative overflow-x-hidden flex flex-col">
      {/* Base Atmospheric Obsidian Horizon + Three.js 3D Interactive Scene */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src={BACKDROP_IMAGE_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07090E]/75 via-[#07090E]/45 to-[#07090E]/96" />
      </div>

      {/* Continuously Moving Interactive 3D Three.js Invoice Scanner Scene */}
      <HeroThreeScene scanBoost={dragActive || uploading} />

      {/* Floating Techfest-Style Top HUD Bar */}
      <header className="sticky top-0 z-40 px-4 sm:px-8 pt-3 pb-2 pointer-events-none">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="pointer-events-auto flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0D111C]/90 border border-slate-300/18 text-sm sm:text-base font-display font-bold tracking-[0.14em] uppercase text-white whitespace-nowrap shrink-0"
          >
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-lime-400 text-[#090B11] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.3]" aria-hidden="true" />
            </span>
            <span>InvoiceIQ</span>
          </a>

          {/* Zone 2: Trapezoidal HUD Navigation */}
          <nav
            aria-label="Landing Navigation"
            className="hidden md:flex items-center justify-center pointer-events-auto"
          >
            <div className="hud-trapezoid bg-[#0D111C]/90 border-b border-slate-300/20 px-10 py-2.5 flex items-center gap-7 text-[11px] font-display font-semibold tracking-[0.18em] uppercase text-slate-200">
              <a href="#story" className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0">
                Pipeline
              </a>
              <a href="#capabilities" className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0">
                Capabilities
              </a>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 uppercase"
              >
                History
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 uppercase"
              >
                Analytics
              </button>
            </div>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="pointer-events-auto shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('extract')}
              className="hud-bevel-btn px-3.5 sm:px-5 py-2 sm:py-2.5 bg-lime-400 hover:bg-lime-300 text-[#090B11] text-[10px] sm:text-[11px] font-display font-bold tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2"
            >
              <span>Launch Extractor</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Left Floating Vertical Dock (Techfest signature navigation rail) */}
      <aside
        aria-label="Quick Workspace Rail"
        className="hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1.5 py-3 px-1.5 rounded-2xl hud-dock-rail w-[72px]"
      >
        {WORKSPACE_NAV_ITEMS.map(({ route, label, shortLabel, Icon }) => (
          <button
            key={route}
            type="button"
            aria-label={label}
            onClick={() => onNavigate(route)}
            className="w-full py-2 px-1 rounded-xl flex flex-col items-center gap-1 text-slate-300 hover:text-amber-300 hover:bg-white/5 transition-colors"
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-[10px] font-medium tracking-wide whitespace-nowrap">
              {shortLabel}
            </span>
          </button>
        ))}
      </aside>

      <main id="top" className="relative z-10 flex-1 lg:pl-16">
        {/* Centered Atmospheric Monumental Hero over Live 3D WebGL Scene */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-8 pt-8 pb-12 lg:pt-12 lg:pb-16 min-h-[calc(100vh-4.5rem)] flex flex-col justify-between items-center text-center">
          <div className="my-auto max-w-4xl mx-auto w-full relative">
            <div
              className="mx-auto max-w-3xl rounded-3xl px-4 py-3 sm:px-8 sm:py-5"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(7, 9, 14, 0.72) 0%, rgba(7, 9, 14, 0.35) 60%, rgba(7, 9, 14, 0) 100%)',
              }}
            >
              <motion.p
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.28em] uppercase text-amber-300 mb-3"
              >
                Intelligent Invoice &amp; Receipt Data Extraction
              </motion.p>

              <motion.h1
                initial={reducedMotion ? false : { opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="font-monument text-5xl sm:text-7xl lg:text-[86px] font-bold tracking-[0.08em] leading-none bg-gradient-to-b from-white via-slate-100 to-amber-200/90 bg-clip-text text-transparent drop-shadow-[0_14px_34px_rgba(0,0,0,0.9)]"
              >
                INVOICEIQ
              </motion.h1>

              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="mt-4 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs sm:text-sm font-display tracking-[0.2em] uppercase text-slate-200"
              >
                <span>Multimodal OCR</span>
                <span className="hidden sm:inline text-amber-300/80" aria-hidden="true">·</span>
                <span>Indian GST &amp; Global Tax</span>
                <span className="hidden sm:inline text-amber-300/80" aria-hidden="true">·</span>
                <span>Financial Audit</span>
              </motion.div>

              <motion.p
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-2xl mx-auto"
              >
                Ingest multi-page PDFs, scanned receipts, and billing text into verified ledger records—with live field confidence, GST symmetry verification, and formula-safe CSV exports.
              </motion.p>

              {/* Primary Actions */}
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="mt-7 flex flex-wrap items-center justify-center gap-4"
              >
                <button
                  type="button"
                  onClick={() => onNavigate('extract')}
                  className="hud-bevel-btn px-7 py-3 bg-lime-400 hover:bg-lime-300 text-[#090B11] font-display font-bold text-xs tracking-[0.14em] uppercase transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Start Extracting</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="hud-bevel-btn px-6 py-3 bg-[#0D111C]/90 hover:bg-[#161D30] border border-slate-300/25 text-slate-100 font-display font-semibold text-xs tracking-[0.14em] uppercase transition-colors whitespace-nowrap"
                >
                  View Validation Reports
                </button>
              </motion.div>
            </div>

            {/* Interactive Hero Quick-Drop Upload Portal + Translucent Data Panel */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="mt-9 grid grid-cols-1 md:grid-cols-12 gap-4 text-left max-w-4xl mx-auto"
            >
              {/* Left: Live Hero Dropzone interacting directly with /api/invoices/extract */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleHeroDrop}
                className={`md:col-span-6 rounded-xl hud-glass-panel p-5 relative overflow-hidden transition-colors ${
                  dragActive ? 'border-lime-400 bg-lime-400/10' : ''
                }`}
              >
                <ScanReticle active={dragActive || uploading || !reducedMotion} tone="lime" />
                <div className="relative z-10 flex flex-col justify-between h-full gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-display tracking-[0.2em] uppercase text-lime-400">
                        Instant OCR Portal
                      </div>
                      <h2 className="font-display text-sm sm:text-base font-semibold text-white mt-0.5">
                        {uploading ? 'Scanning & Validating Document...' : 'Drop PDF or Receipt Image'}
                      </h2>
                    </div>
                    {uploading ? (
                      <Loader2 className="w-5 h-5 text-lime-400 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <FileUp className="w-5 h-5 text-lime-400 shrink-0" aria-hidden="true" />
                    )}
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Drag an invoice PDF, PNG, or JPG here to extract structured fields immediately and inspect in side-by-side review.
                  </p>

                  {uploadError && (
                    <div role="alert" className="text-xs text-rose-300 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{uploadError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-300/10">
                    <label
                      htmlFor="hero-quick-upload"
                      className="cursor-pointer px-3.5 py-1.5 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#090B11] text-[11px] font-display font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
                    >
                      Select Invoice File
                    </label>
                    <input
                      ref={heroFileInputRef}
                      id="hero-quick-upload"
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain"
                      disabled={uploading}
                      className="sr-only"
                      onChange={(e) => {
                        void handleQuickUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onNavigate('extract')}
                      className="text-[11px] font-display font-semibold uppercase tracking-wider text-amber-300 hover:text-amber-200 whitespace-nowrap"
                    >
                      Paste Text or Samples →
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Live Database & Extraction Telemetry Preview */}
              <div className="md:col-span-6 rounded-xl hud-glass-panel p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-300/10">
                  <div>
                    <div className="text-[10px] font-display uppercase tracking-[0.2em] text-amber-300">
                      Live Workspace Ledger
                    </div>
                    <div className="font-display font-semibold text-white mt-0.5">
                      Verified System Activity
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-lime-400">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{health?.ocrAvailable ? 'OCR Active' : 'Ready'}</span>
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">Stored Invoices</div>
                    <div className="font-mono tabular-nums text-lg font-bold text-white mt-0.5">
                      {analytics ? <AnimatedCounter value={analytics.totalInvoices} /> : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Avg Confidence</div>
                    <div className="font-mono tabular-nums text-lg font-bold text-lime-400 mt-0.5">
                      {analytics ? (
                        <AnimatedCounter value={analytics.averageConfidence} decimals={1} suffix="%" />
                      ) : (
                        '—'
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Valid Records</div>
                    <div className="font-mono tabular-nums text-lg font-bold text-amber-300 mt-0.5">
                      {analytics ? <AnimatedCounter value={analytics.statusCounts.valid} /> : '—'}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-300/10 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-slate-300">
                  <span>
                    {health
                      ? `Engine: ${health.ocrModel} · Limit ${health.maxFileSizeMb} MB`
                      : 'SQLite Persistent Storage · ±Tolerance Audit'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('review')}
                    className="text-amber-300 hover:text-amber-200 font-display font-semibold tracking-wider uppercase shrink-0"
                  >
                    Open Review →
                  </button>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Techfest Signature Scroll Cue */}
          <a
            href="#story"
            className="mt-6 flex flex-col items-center gap-2 text-[10px] font-display tracking-[0.28em] uppercase text-slate-300/85 hover:text-white transition-colors"
          >
            <span>Scroll</span>
            <span className="w-px h-7 bg-gradient-to-b from-lime-400/80 to-transparent" aria-hidden="true" />
          </a>
        </section>

        {/* Scroll-Driven Document-to-Ledger Storytelling Stage */}
        <ScrollStorySection onNavigate={onNavigate} />

        {/* Capabilities Bento Architecture */}
        <section id="capabilities" className="border-t border-slate-300/10 bg-[#090B12]/95">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-16 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-[11px] font-display tracking-[0.22em] uppercase text-amber-300 mb-2">
                Core Architecture
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Built for real accounting workflows
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400">
                Every extracted value is cross-checked mathematically and preserved alongside its original OCR baseline so finance teams retain a complete audit trail.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  Icon: ScanLine,
                  tone: 'text-lime-400',
                  title: 'Multimodal OCR Extraction',
                  body: 'Processes single and multi-page PDFs, PNG/JPEG scans, and raw pasted text without fabricating missing fields.',
                  route: 'extract' as AppRoute,
                  cta: 'Open Extractor',
                },
                {
                  Icon: ShieldCheck,
                  tone: 'text-amber-300',
                  title: 'Financial & GST Auditing',
                  body: 'Reconciles quantity × unit price, subtotals, CGST/SGST/IGST, discounts, additional charges, dates, and duplicates.',
                  route: 'reports' as AppRoute,
                  cta: 'View Reports',
                },
                {
                  Icon: FileText,
                  tone: 'text-lime-400',
                  title: 'Side-by-Side Review',
                  body: 'Inspect the original document next to editable fields, track original vs. corrected diffs, add/remove line items, and revalidate live.',
                  route: 'review' as AppRoute,
                  cta: 'Inspect Review',
                },
                {
                  Icon: FileSpreadsheet,
                  tone: 'text-amber-300',
                  title: 'Safe Ledger CSV Exports',
                  body: 'Export individual line-item sheets or bulk histories with 2-decimal precision, ISO dates, and formula injection protection.',
                  route: 'history' as AppRoute,
                  cta: 'Browse History',
                },
              ].map((card, idx) => {
                const CardIcon = card.Icon;
                return (
                  <motion.div
                    key={card.title}
                    initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.4, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-xl hud-glass-panel-interactive p-6 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <CardIcon className={`w-5 h-5 ${card.tone} mb-4`} aria-hidden="true" />
                      <h3 className="font-display text-base font-semibold text-white">{card.title}</h3>
                      <p className="mt-2 text-sm text-slate-400 leading-relaxed">{card.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(card.route)}
                      className="text-left text-xs font-display font-semibold uppercase tracking-wider text-slate-200 hover:text-lime-400 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>{card.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="border-t border-slate-300/10 bg-[#06080E]/96">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-16 lg:py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <p className="text-[11px] font-display tracking-[0.22em] uppercase text-amber-300 mb-2">
                  Pipeline Stages
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  How InvoiceIQ processes a document
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-400">
                  Four transparent stages from ingestion to reconciled ledger export.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('extract')}
                className="hud-bevel-btn px-5 py-2.5 bg-lime-400 hover:bg-lime-300 text-[#090B11] text-xs font-display font-bold tracking-[0.12em] uppercase transition-colors inline-flex items-center gap-2 self-start md:self-auto whitespace-nowrap"
              >
                <span>Try Sample Invoices</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  step: '01. Ingest & Verify',
                  body: 'Files are verified by magic-byte signature and size limits, or raw text is normalized before entering the pipeline.',
                },
                {
                  step: '02. Structured OCR',
                  body: 'Multimodal extraction captures vendor, dates, currency, line items, and GST/tax components with per-field confidence.',
                },
                {
                  step: '03. Financial Validation',
                  body: 'Arithmetic, tax symmetry, date ordering, and duplicate records are evaluated against your configured tolerance.',
                },
                {
                  step: '04. Review & Export',
                  body: 'Resolve flagged fields side-by-side with the original document, persist audit-tracked edits, and export clean CSV.',
                },
              ].map((item, idx) => (
                <motion.div
                  key={item.step}
                  initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.38, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-xl hud-glass-panel-interactive p-6"
                >
                  <h3 className="font-display text-sm font-semibold tracking-wide text-amber-300">
                    {item.step}
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">{item.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-slate-300/10 bg-[#05070C]/98 lg:pl-16">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>InvoiceIQ — Intelligent Invoice &amp; Receipt Data Extraction System</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('extract')} className="hover:text-white">
              Extract
            </button>
            <button type="button" onClick={() => onNavigate('history')} className="hover:text-white">
              History
            </button>
            <button type="button" onClick={() => onNavigate('settings')} className="hover:text-white">
              Settings
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
