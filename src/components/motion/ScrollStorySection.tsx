import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppRoute } from '../AppShell';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface StoryStage {
  id: number;
  title: string;
  label: string;
  summary: string;
  docRegion: string;
  confidence: string;
  fields: Array<{
    key: string;
    value: string;
    check: string;
    status: 'verified' | 'flagged';
  }>;
}

const STORY_STAGES: StoryStage[] = [
  {
    id: 0,
    title: '01. Laser OCR Acquisition',
    label: 'Bounding Boxes & Text Capture',
    summary:
      'Multi-page PDFs and receipt images pass through magic-byte verification and multimodal OCR to lock bounding zones across vendor headers, GSTINs, dates, and tables.',
    docRegion: 'Vendor & Header Block',
    confidence: '98.2%',
    fields: [
      { key: 'Vendor', value: 'Bharat Precision Components Pvt. Ltd.', check: 'Header anchor locked', status: 'verified' },
      { key: 'GSTIN / Tax ID', value: '29AABCB4129M1Z5', check: '15-char GST pattern', status: 'verified' },
      { key: 'Invoice #', value: 'BPC/26-27/0894', check: 'Duplicate check clear', status: 'verified' },
      { key: 'Dates', value: '2026-11-18 -> Due 2026-12-18', check: 'ISO chronology valid', status: 'verified' },
    ],
  },
  {
    id: 1,
    title: '02. Line-Item & Subtotal Reconciliation',
    label: 'Quantity × Unit Price Audit',
    summary:
      'Every line row is parsed with HSN/SAC codes and audited mathematically: Quantity × Unit Price is checked against row totals and aggregated into a computed subtotal.',
    docRegion: 'Line-Item Table',
    confidence: '97.4%',
    fields: [
      { key: 'Row 1 · CNC Bearings', value: '24 × 1,100.00 = 26,400.00', check: 'Exact product match', status: 'verified' },
      { key: 'Row 2 · Ceramic Seals', value: '16 × 1,100.00 = 17,600.00', check: 'Exact product match', status: 'verified' },
      { key: 'Computed Subtotal', value: 'INR 44,000.00', check: 'Matches document subtotal', status: 'verified' },
      { key: 'Low-Confidence Watch', value: 'HSN 84829900 (81%)', check: 'Highlight for quick review', status: 'flagged' },
    ],
  },
  {
    id: 2,
    title: '03. Indian GST & Tolerance Verification',
    label: 'CGST · SGST · IGST & Grand Total',
    summary:
      'Regional tax splits (CGST/SGST symmetry or IGST), discounts, and freight charges are reconciled against your configured rounding tolerance before finalizing ledger status.',
    docRegion: 'Tax & Grand Total',
    confidence: '97.9%',
    fields: [
      { key: 'CGST (9%) + SGST (9%)', value: '3,960.00 + 3,960.00 = 7,920.00', check: 'Symmetry verified', status: 'verified' },
      { key: 'Freight & Discount', value: '+850.00 freight · -1,000.00 disc', check: 'Adjustments balanced', status: 'verified' },
      { key: 'Grand Total', value: 'INR 51,770.00', check: 'Within ±0.05 tolerance', status: 'verified' },
      { key: 'Export Readiness', value: 'Formula-safe CSV & Audit Log', check: 'Original vs Edited diff', status: 'verified' },
    ],
  },
];

export function ScrollStorySection({
  onNavigate,
}: {
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const circuitSvgRef = useRef<SVGSVGElement | null>(null);
  const [activeStage, setActiveStage] = useState(0);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || reducedMotion) return;

    const ctx = gsap.context(() => {
      // Animate SVG neural paths continuously with ScrollTrigger scrub
      const paths = circuitSvgRef.current?.querySelectorAll('.story-circuit-path');
      if (paths && paths.length > 0) {
        paths.forEach((p, idx) => {
          const len = (p as SVGPathElement).getTotalLength?.() || 240;
          gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
          gsap.to(p, {
            strokeDashoffset: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: section,
              start: 'top 72%',
              end: 'bottom 45%',
              scrub: 0.6,
            },
            delay: idx * 0.05,
          });
        });
      }

      // Scrub progress beam and advance active storytelling stage smoothly
      ScrollTrigger.create({
        trigger: section,
        start: 'top 65%',
        end: 'bottom 35%',
        scrub: true,
        onUpdate: (self) => {
          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${Math.max(0.08, self.progress)})`;
          }
          const nextIdx = self.progress < 0.34 ? 0 : self.progress < 0.68 ? 1 : 2;
          setActiveStage((prev) => (prev === nextIdx ? prev : nextIdx));
        },
      });

      // Parallax depth drift on left document & right ledger columns
      gsap.fromTo(
        '.story-parallax-left',
        { y: 24 },
        {
          y: -18,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.5,
          },
        }
      );

      gsap.fromTo(
        '.story-parallax-right',
        { y: 38 },
        {
          y: -26,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.5,
          },
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const current = STORY_STAGES[activeStage];

  return (
    <section
      ref={sectionRef}
      id="story"
      className="relative z-10 border-t border-slate-300/12 bg-[#070A12]/92 overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-8 py-16 lg:py-24">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-[11px] font-display tracking-[0.24em] uppercase text-amber-300 mb-2">
              Scroll-Driven Intelligence Pipeline
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
              Watch raw documents transform into audited ledger records
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-300/90">
              Scroll through the pipeline or select any verification phase below to inspect how InvoiceIQ scans, cross-checks, and verifies every number.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {STORY_STAGES.map((stage) => {
              const isActive = stage.id === activeStage;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveStage(stage.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-display font-semibold tracking-wider uppercase transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-lime-400 text-[#090B11]'
                      : 'bg-[#0F1526] border border-slate-700/70 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  Phase 0{stage.id + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Continuous Scroll Scrub Progress Beam */}
        <div className="h-1 w-full bg-slate-800/80 rounded-full overflow-hidden mb-8">
          <div
            ref={progressBarRef}
            style={{ transform: `scaleX(${(activeStage + 1) / 3})`, transformOrigin: 'left center' }}
            className="h-full bg-gradient-to-r from-lime-400 via-amber-300 to-lime-400 transition-transform duration-300"
          />
        </div>

        {/* 3-Column Interactive Transformation Visual */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Document Scan Surface with Highlighted Regions */}
          <div className="lg:col-span-5 story-parallax-left rounded-xl hud-glass-panel p-5 relative overflow-hidden">
            {/* Active Laser Beam Sweeping over Document */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden z-20"
            >
              <div className="animate-laser-sweep w-full h-12 bg-gradient-to-b from-transparent via-lime-400/15 to-transparent flex items-center">
                <div className="w-full h-[2px] bg-gradient-to-r from-transparent via-lime-400 to-transparent" />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-3 border-b border-slate-800">
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <ScanLine className="w-3.5 h-3.5 text-lime-400" aria-hidden="true" />
                SOURCE DOCUMENT · PDF
              </span>
              <span className="text-amber-300">{current.docRegion}</span>
            </div>

            <div className="mt-4 space-y-3 text-xs font-mono">
              {/* Block 0: Vendor & Header */}
              <div
                className={`rounded-lg p-3 border transition-all duration-300 ${
                  activeStage === 0
                    ? 'border-lime-400 bg-lime-400/10 text-white'
                    : 'border-slate-800 bg-[#0A0F1D]/80 text-slate-400'
                }`}
              >
                <div className="flex justify-between">
                  <span className="font-semibold">BHARAT PRECISION COMPONENTS</span>
                  <span className="text-lime-400">OCR 98%</span>
                </div>
                <div className="text-[11px] mt-1">GSTIN: 29AABCB4129M1Z5 · #BPC/26-27/0894</div>
              </div>

              {/* Block 1: Line Items */}
              <div
                className={`rounded-lg p-3 border transition-all duration-300 ${
                  activeStage === 1
                    ? 'border-lime-400 bg-lime-400/10 text-white'
                    : 'border-slate-800 bg-[#0A0F1D]/80 text-slate-400'
                }`}
              >
                <div className="flex justify-between">
                  <span>01. CNC Precision Bearing (24 × 1,100)</span>
                  <span>26,400.00</span>
                </div>
                <div className="flex justify-between mt-1">
                  <span>02. Ceramic Industrial Seal (16 × 1,100)</span>
                  <span>17,600.00</span>
                </div>
                <div className="flex justify-between mt-1.5 pt-1.5 border-t border-slate-700/60 text-[11px]">
                  <span>Subtotal</span>
                  <span className="text-lime-300">44,000.00</span>
                </div>
              </div>

              {/* Block 2: Tax & Total */}
              <div
                className={`rounded-lg p-3 border transition-all duration-300 ${
                  activeStage === 2
                    ? 'border-amber-300 bg-amber-300/10 text-white'
                    : 'border-slate-800 bg-[#0A0F1D]/80 text-slate-400'
                }`}
              >
                <div className="flex justify-between">
                  <span>CGST 9% + SGST 9%</span>
                  <span>7,920.00</span>
                </div>
                <div className="flex justify-between mt-1 font-semibold">
                  <span>GRAND TOTAL (INR)</span>
                  <span className="text-lime-400">51,770.00</span>
                </div>
              </div>
            </div>
          </div>

          {/* Center: Animated SVG Neural Circuit Bridges */}
          <div className="hidden lg:flex lg:col-span-2 flex-col items-center justify-center">
            <svg
              ref={circuitSvgRef}
              viewBox="0 0 180 260"
              className="w-full h-56 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="circuitGradLime" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#a3e635" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <path
                id="story-path-0"
                d="M 10 48 C 70 48, 110 70, 170 54"
                fill="none"
                stroke="rgba(163,230,53,0.28)"
                strokeWidth="2"
              />
              <path
                className="story-circuit-path"
                d="M 10 48 C 70 48, 110 70, 170 54"
                fill="none"
                stroke="url(#circuitGradLime)"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                id="story-path-1"
                d="M 10 130 C 75 130, 105 130, 170 130"
                fill="none"
                stroke="rgba(163,230,53,0.28)"
                strokeWidth="2"
              />
              <path
                className="story-circuit-path"
                d="M 10 130 C 75 130, 105 130, 170 130"
                fill="none"
                stroke="#a3e635"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                id="story-path-2"
                d="M 10 212 C 70 212, 105 190, 170 206"
                fill="none"
                stroke="rgba(251,191,36,0.28)"
                strokeWidth="2"
              />
              <path
                className="story-circuit-path"
                d="M 10 212 C 70 212, 105 190, 170 206"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="2.8"
                strokeLinecap="round"
              />

              {!reducedMotion && (
                <>
                  <circle r="4" fill="#a3e635">
                    <animateMotion dur="2.6s" repeatCount="indefinite" path="M 10 48 C 70 48, 110 70, 170 54" />
                  </circle>
                  <circle r="4.5" fill="#a3e635">
                    <animateMotion dur="2.1s" repeatCount="indefinite" path="M 10 130 C 75 130, 105 130, 170 130" />
                  </circle>
                  <circle r="4" fill="#fbbf24">
                    <animateMotion dur="2.8s" repeatCount="indefinite" path="M 10 212 C 70 212, 105 190, 170 206" />
                  </circle>
                </>
              )}

              {/* Central Processing Node */}
              <circle cx="90" cy="130" r="19" fill="#0d1322" stroke="#a3e635" strokeWidth="2" />
            </svg>
            <div className="-mt-32 mb-24 w-9 h-9 rounded-full bg-[#0D1322] border border-lime-400/60 flex items-center justify-center text-lime-400 shadow-lg">
              <Cpu className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="text-[10px] font-mono tracking-widest uppercase text-slate-400 text-center">
              {current.confidence} Conf
            </div>
          </div>

          {/* Right: Structured Data & Validation Illumination */}
          <div className="lg:col-span-5 story-parallax-right rounded-xl hud-glass-panel p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <div className="text-[11px] font-display uppercase tracking-[0.16em] text-lime-400">
                  {current.title}
                </div>
                <h3 className="font-display text-base font-semibold text-white mt-0.5">
                  {current.label}
                </h3>
              </div>
              <ShieldCheck className="w-5 h-5 text-lime-400 shrink-0" aria-hidden="true" />
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{current.summary}</p>

            <div className="space-y-2">
              {current.fields.map((field) => (
                <div
                  key={field.key}
                  className={`rounded-lg px-3.5 py-2.5 border flex items-center justify-between gap-3 text-xs ${
                    field.status === 'flagged'
                      ? 'bg-amber-950/25 border-amber-400/40'
                      : 'bg-[#0B101F] border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400">{field.key}</div>
                    <div className="font-mono text-slate-100 truncate mt-0.5">{field.value}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      field.status === 'flagged' ? 'text-amber-300' : 'text-lime-400'
                    }`}
                  >
                    {field.status === 'flagged' ? (
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{field.check}</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => onNavigate('extract')}
                className="text-xs font-display font-semibold uppercase tracking-wider text-lime-400 hover:text-lime-300 inline-flex items-center gap-1.5"
              >
                <span>Test Live Extraction</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('review')}
                className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Inspect Review Split</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
