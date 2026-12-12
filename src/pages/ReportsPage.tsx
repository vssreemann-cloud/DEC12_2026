import { AlertTriangle, ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import type { AppRoute } from '../components/AppShell';
import { AnimatedCounter } from '../components/motion/MotionPrimitives';
import {
  formatConfidencePct,
  formatMoney,
  StatusIndicator,
} from '../components/StatusText';
import { fetchValidationReports, type ValidationReportRow } from '../lib/api';
import type { ValidationCategory } from '../types/invoice';

interface ReportsPageProps {
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
}

const CATEGORY_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All Findings' },
  { value: 'missing_field', label: 'Missing Fields' },
  { value: 'math', label: 'Calculation Mismatches' },
  { value: 'date_inconsistency', label: 'Date Inconsistencies' },
  { value: 'duplicate_invoice', label: 'Duplicate Warnings' },
  { value: 'low_confidence', label: 'Low Confidence Fields' },
];

function matchesCategoryFilter(cat: ValidationCategory, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'math') {
    return (
      cat === 'line_item_math' ||
      cat === 'subtotal_mismatch' ||
      cat === 'tax_mismatch' ||
      cat === 'grand_total_mismatch'
    );
  }
  return cat === filter;
}

export function ReportsPage({ onNavigate }: ReportsPageProps) {
  const [reports, setReports] = useState<ValidationReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('issues_only');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  useEffect(() => {
    setLoading(true);
    fetchValidationReports()
      .then((data) => {
        setReports(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load validation reports.'))
      .finally(() => setLoading(false));
  }, []);

  const summary = useMemo(() => {
    let missing = 0;
    let math = 0;
    let dates = 0;
    let duplicates = 0;
    let lowConf = 0;

    for (const r of reports) {
      for (const issue of r.validation.issues) {
        if (issue.category === 'missing_field') missing += 1;
        else if (
          issue.category === 'line_item_math' ||
          issue.category === 'subtotal_mismatch' ||
          issue.category === 'tax_mismatch' ||
          issue.category === 'grand_total_mismatch'
        ) {
          math += 1;
        } else if (issue.category === 'date_inconsistency') dates += 1;
        else if (issue.category === 'duplicate_invoice') duplicates += 1;
        else if (issue.category === 'low_confidence') lowConf += 1;
      }
    }
    return { missing, math, dates, duplicates, lowConf };
  }, [reports]);

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter === 'issues_only' && r.validation.issues.length === 0) return false;
      if (statusFilter !== 'all' && statusFilter !== 'issues_only' && r.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all') {
        return r.validation.issues.some((i) => matchesCategoryFilter(i.category, categoryFilter));
      }
      return true;
    });
  }, [reports, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Validation Reports
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Audit missing fields, arithmetic mismatches, date errors, duplicate invoices, and low-confidence OCR extractions.
          </p>
        </div>
      </div>

      {/* Category Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: 'Missing Fields', count: summary.missing },
          { label: 'Math Mismatches', count: summary.math },
          { label: 'Date Errors', count: summary.dates },
          { label: 'Duplicate Alerts', count: summary.duplicates },
          { label: 'Low Confidence', count: summary.lowConf },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl hud-glass-panel-interactive p-4">
            <div className="text-xs text-slate-400">{stat.label}</div>
            <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-white">
              <AnimatedCounter value={stat.count} />
            </div>
          </div>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl hud-glass-panel p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: 'issues_only', label: 'Flagged Only' },
            { value: 'all', label: 'All Invoices' },
            { value: 'invalid', label: 'Invalid' },
            { value: 'needs_review', label: 'Needs Review' },
            { value: 'incomplete', label: 'Incomplete' },
            { value: 'valid', label: 'Valid' },
          ].map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'text-[#090E1A] font-semibold' : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="reports-status-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-lime-400"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="report-category-filter" className="text-xs text-slate-400">
            Finding Type
          </label>
          <select
            id="report-category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#090E1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-lime-400"
          >
            {CATEGORY_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-slate-800/40 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl hud-glass-panel p-10 text-center">
          <ShieldAlert className="w-8 h-8 text-slate-500 mx-auto mb-3" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-white">No Matching Validation Reports</h2>
          <p className="mt-1 text-xs text-slate-400">
            Adjust your status or finding-type filter, or extract a new invoice to run validation checks.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((report) => (
            <article
              key={report.id}
              className="rounded-xl hud-glass-panel-interactive p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="font-display text-base font-semibold text-white">
                      {report.vendorName || report.fileName}
                    </h2>
                    <StatusIndicator status={report.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{report.invoiceNumber || 'No Invoice #'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{report.invoiceDate || 'No Date'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Total: {formatMoney(report.grandTotal, report.currency)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Confidence: {formatConfidencePct(report.overallConfidence)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('review', report.id)}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-lime-400 hover:text-[#090E1A] text-xs font-medium text-slate-100 transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
                >
                  <span>Review &amp; Resolve</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {report.validation.issues.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-lime-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    All {report.validation.totalChecks} validation checks passed within ±
                    {report.validation.toleranceUsed.toFixed(2)} tolerance.
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {report.validation.issues
                    .filter((i) => matchesCategoryFilter(i.category, categoryFilter))
                    .map((issue, idx) => (
                      <div
                        key={`${report.id}-${issue.code}-${idx}`}
                        className="rounded-lg bg-[#0B1120] border border-slate-800/90 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-medium">
                            <AlertTriangle
                              className={`w-3.5 h-3.5 shrink-0 ${
                                issue.severity === 'error' ? 'text-rose-400' : 'text-amber-400'
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={
                                issue.severity === 'error' ? 'text-rose-300' : 'text-amber-300'
                              }
                            >
                              {issue.message}
                            </span>
                          </div>
                          {issue.field && (
                            <span className="font-mono text-[11px] text-slate-400">
                              Field: {issue.field}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-slate-300 leading-relaxed pl-5">
                          {issue.explanation}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
