import { BarChart3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnimatedCounter, DataFlowBar } from '../components/motion/MotionPrimitives';
import { formatMoney } from '../components/StatusText';
import { fetchAnalytics } from '../lib/api';
import type { AnalyticsSummary } from '../types/invoice';

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchAnalytics()
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load analytics.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-56 bg-slate-800/60 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-800/40 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-5 text-sm text-rose-200">
        {error || 'Analytics data unavailable.'}
      </div>
    );
  }

  const maxDailyCount = Math.max(1, ...data.dailyTrends.map((d) => d.count));
  const maxErrCount = Math.max(1, ...data.topErrorCategories.map((e) => e.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Processing Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Live metrics computed strictly from stored invoices in the InvoiceIQ database.
        </p>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard label="Total Processed" numericValue={data.totalInvoices} />
        <KpiCard
          label="Valid Invoices"
          numericValue={data.statusCounts.valid}
          accent="text-lime-400"
        />
        <KpiCard
          label="Needs Review"
          numericValue={data.statusCounts.needs_review}
          accent="text-amber-400"
        />
        <KpiCard
          label="Invalid / Incomplete"
          numericValue={data.statusCounts.invalid + data.statusCounts.incomplete}
          accent="text-rose-400"
        />
        <KpiCard
          label="Avg OCR Confidence"
          numericValue={data.averageConfidence}
          decimals={1}
          suffix="%"
          sub={`Avg ${data.averageProcessingMs} ms · ${data.correctedCount} corrected`}
        />
      </div>

      {data.totalInvoices === 0 ? (
        <div className="rounded-xl hud-glass-panel p-10 text-center">
          <BarChart3 className="w-8 h-8 text-slate-500 mx-auto mb-3" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-white">No Stored Data Yet</h2>
          <p className="mt-1 text-xs text-slate-400">
            Process invoices in the Extract tab to populate real analytics charts.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Historical Daily Volume & Validity Trend */}
          <div className="lg:col-span-7 rounded-xl hud-glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Historical Processing Trends
              </h2>
              <span className="text-xs text-slate-400">
                {data.dailyTrends.length} active day{data.dailyTrends.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="space-y-3 pt-2">
              {data.dailyTrends.map((day, idx) => {
                const totalWidth = Math.round((day.count / maxDailyCount) * 100);
                const validWidth = day.count > 0 ? Math.round((day.validCount / day.count) * 100) : 0;
                return (
                  <div key={day.date} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums text-slate-300">{day.date}</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {day.count} total · {day.validCount} valid · {day.avgConfidence.toFixed(0)}% conf
                      </span>
                    </div>
                    <div className="space-y-1">
                      <DataFlowBar
                        percent={Math.max(8, totalWidth)}
                        colorClass="bg-slate-600"
                        heightClass="h-1.5"
                        delay={idx * 0.05}
                      />
                      <DataFlowBar
                        percent={Math.max(4, Math.round((totalWidth * validWidth) / 100))}
                        colorClass="bg-lime-400"
                        heightClass="h-2"
                        delay={idx * 0.05 + 0.08}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Common Validation Errors */}
          <div className="lg:col-span-5 rounded-xl hud-glass-panel p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Common Validation Findings
            </h2>

            {data.topErrorCategories.length === 0 ? (
              <p className="text-xs text-slate-400 py-6">
                No validation discrepancies recorded across processed invoices.
              </p>
            ) : (
              <div className="space-y-3 pt-1">
                {data.topErrorCategories.map((errCat, idx) => {
                  const pct = Math.round((errCat.count / maxErrCount) * 100);
                  return (
                    <div key={errCat.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-200">{errCat.label}</span>
                        <span className="font-mono tabular-nums text-slate-400">
                          <AnimatedCounter value={errCat.count} />
                        </span>
                      </div>
                      <DataFlowBar
                        percent={Math.max(6, pct)}
                        colorClass="bg-amber-400"
                        heightClass="h-2.5"
                        delay={idx * 0.06}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Currency & Volume Table */}
          <div className="lg:col-span-12 rounded-xl hud-glass-panel p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Currency Processing Breakdown
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-left">
                    <th className="py-2.5 px-3 font-medium">Currency</th>
                    <th className="py-2.5 px-3 font-medium text-right">Invoice Count</th>
                    <th className="py-2.5 px-3 font-medium text-right">Cumulative Gross Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {data.currencyBreakdown.map((row) => (
                    <tr key={row.currency}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-white">{row.currency}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-300">
                        {row.count}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-lime-300 font-medium">
                        {formatMoney(row.totalAmount, row.currency === 'UNKNOWN' ? '' : row.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  numericValue,
  decimals = 0,
  suffix = '',
  sub,
  accent,
}: {
  label: string;
  numericValue: number;
  decimals?: number;
  suffix?: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl hud-glass-panel-interactive p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`mt-1.5 font-mono tabular-nums text-2xl font-bold ${accent ?? 'text-white'}`}>
        <AnimatedCounter value={numericValue} decimals={decimals} suffix={suffix} />
      </div>
      {sub && <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-400">{sub}</div>}
    </div>
  );
}
