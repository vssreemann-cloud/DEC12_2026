import { CheckCircle2, Play, Save, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import { AnimatedCounter, DataFlowBar } from '../components/motion/MotionPrimitives';
import {
  fetchHealth,
  fetchSamples,
  fetchSettings,
  processSampleInvoice,
  saveSettings,
  type SampleWithTruth,
} from '../lib/api';
import { evaluateAgainstGroundTruth } from '../lib/extraction';
import type {
  AppSettings,
  GroundTruthAccuracyReport,
  SystemHealth,
} from '../types/invoice';

export function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [samples, setSamples] = useState<SampleWithTruth[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkReport, setBenchmarkReport] = useState<GroundTruthAccuracyReport | null>(null);

  useEffect(() => {
    Promise.all([fetchSettings(), fetchHealth(), fetchSamples()])
      .then(([s, h, smp]) => {
        setSettings(s);
        setHealth(h);
        setSamples(smp);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load settings.'));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await saveSettings(settings);
      setSettings(updated);
      setNotice('Validation and extraction settings saved to database.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunGroundTruthCheck = async () => {
    const target = samples[0];
    if (!target) return;
    setBenchmarkRunning(true);
    setError(null);
    try {
      const extractedRecord = await processSampleInvoice(target.slug);
      const report = evaluateAgainstGroundTruth(
        target.slug,
        target.groundTruth,
        extractedRecord.originalData
      );
      setBenchmarkReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ground-truth benchmark failed.');
    } finally {
      setBenchmarkRunning(false);
    }
  };

  if (!settings || !health) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-48 bg-slate-800/60 rounded animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-800/40 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          System Settings
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure financial validation thresholds, inspect supported file limits, and verify OCR service status.
        </p>
      </div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="alert"
          className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 text-sm text-rose-200"
        >
          {error}
        </motion.div>
      )}
      {notice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="rounded-xl bg-lime-950/35 border border-lime-500/40 p-4 text-sm text-lime-200"
        >
          {notice}
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Validation Settings */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-xl hud-glass-panel p-6 space-y-5"
        >
          <div className="pb-3 border-b border-slate-800">
            <h2 className="font-display text-base font-semibold text-white">
              Validation &amp; Processing Configuration
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes apply immediately to subsequent extractions and revalidations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="setting-tolerance" className="block text-xs font-medium text-slate-300 mb-1.5">
                Rounding Tolerance (± Currency Units)
              </label>
              <input
                id="setting-tolerance"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={settings.validationTolerance}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    validationTolerance: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2 rounded-lg bg-[#090E1A] border border-slate-700 font-mono tabular-nums text-sm text-white focus:outline-none focus:border-lime-400"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Maximum allowed rounding difference for line items, subtotal, tax, and grand total.
              </p>
            </div>

            <div>
              <label htmlFor="setting-confidence" className="block text-xs font-medium text-slate-300 mb-1.5">
                Review Confidence Threshold (0.10 – 0.99)
              </label>
              <input
                id="setting-confidence"
                type="number"
                step="0.01"
                min="0.1"
                max="0.99"
                value={settings.confidenceThreshold}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    confidenceThreshold: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2 rounded-lg bg-[#090E1A] border border-slate-700 font-mono tabular-nums text-sm text-white focus:outline-none focus:border-lime-400"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Fields scoring below this threshold are flagged for manual review.
              </p>
            </div>

            <div>
              <label htmlFor="setting-max-size" className="block text-xs font-medium text-slate-300 mb-1.5">
                Max Upload Size (MB)
              </label>
              <input
                id="setting-max-size"
                type="number"
                min="1"
                max="50"
                value={settings.maxFileSizeMb}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    maxFileSizeMb: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2 rounded-lg bg-[#090E1A] border border-slate-700 font-mono tabular-nums text-sm text-white focus:outline-none focus:border-lime-400"
              />
            </div>

            <div>
              <label htmlFor="setting-currency" className="block text-xs font-medium text-slate-300 mb-1.5">
                Default Display Currency
              </label>
              <input
                id="setting-currency"
                type="text"
                maxLength={3}
                value={settings.defaultCurrency}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    defaultCurrency: e.target.value.toUpperCase(),
                  })
                }
                className="w-full px-3.5 py-2 rounded-lg bg-[#090E1A] border border-slate-700 font-mono uppercase text-sm text-white focus:outline-none focus:border-lime-400"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <input
              id="setting-dup-check"
              type="checkbox"
              checked={settings.duplicateCheckEnabled}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  duplicateCheckEnabled: e.target.checked,
                })
              }
              className="w-4 h-4 accent-lime-400 rounded"
            />
            <label htmlFor="setting-dup-check" className="text-xs text-slate-200">
              Enable automatic duplicate invoice detection (vendor + invoice number &amp; file SHA-256 hash)
            </label>
          </div>

          <div className="pt-3 border-t border-slate-800 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-[#090E1A] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>

        {/* System Status & Application Info */}
        <div className="lg:col-span-5 rounded-xl hud-glass-panel p-6 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h2 className="font-display text-base font-semibold text-white">
              System Status &amp; Capabilities
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live backend diagnostics and upload constraints.
            </p>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Application</dt>
              <dd className="text-slate-100 font-medium">InvoiceIQ Extraction System</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Database Engine</dt>
              <dd className="text-lime-400 font-medium capitalize">{health.database}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">OCR Pipeline</dt>
              <dd className={health.ocrAvailable ? 'text-lime-400 font-medium' : 'text-rose-400 font-medium'}>
                {health.ocrAvailable ? `Available (${health.ocrModel})` : 'Unavailable'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Supported Formats</dt>
              <dd className="font-mono text-slate-100 text-right">{health.supportedFormats.join(', ')}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Upload Size Limit</dt>
              <dd className="font-mono tabular-nums text-slate-100">{health.maxFileSizeMb} MB</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Multi-Page Recommendation</dt>
              <dd className="font-mono tabular-nums text-slate-100">Up to {health.maxPagesRecommended} pages</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Live Ground-Truth Extraction Accuracy Verification */}
      <section className="rounded-xl hud-glass-panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Ground-Truth Extraction Accuracy Check
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Runs the live OCR engine against reference sample PDFs and compares extracted values to ground_truth.json.
            </p>
          </div>
          <button
            type="button"
            disabled={benchmarkRunning || samples.length === 0}
            onClick={handleRunGroundTruthCheck}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-lime-400 hover:text-[#090E1A] text-xs font-medium text-white transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{benchmarkRunning ? 'Evaluating...' : 'Run Ground-Truth Check'}</span>
          </button>
        </div>

        {benchmarkReport && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="pt-3 border-t border-slate-800 space-y-3"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                Sample: <strong className="font-mono text-white">{benchmarkReport.slug}</strong>
              </span>
              <span className="font-mono tabular-nums text-lime-400 font-semibold">
                {benchmarkReport.matchedFields}/{benchmarkReport.totalFields} fields matched (
                <AnimatedCounter value={benchmarkReport.accuracyPercent} suffix="%" />)
              </span>
            </div>
            <DataFlowBar percent={benchmarkReport.accuracyPercent} colorClass="bg-lime-400" heightClass="h-1.5" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {benchmarkReport.fieldResults.map((fr) => (
                <div
                  key={fr.field}
                  className="rounded-lg bg-[#090E1A] border border-slate-800 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-slate-300 truncate">{fr.field}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Exp: {String(fr.expected ?? 'null')} · Got: {String(fr.extracted ?? 'null')}
                    </div>
                  </div>
                  {fr.matched ? (
                    <CheckCircle2 className="w-4 h-4 text-lime-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </section>
    </div>
  );
}
