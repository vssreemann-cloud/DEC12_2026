import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileSearch,
  Search,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { AppRoute } from '../components/AppShell';
import { AnimatedCounter } from '../components/motion/MotionPrimitives';
import {
  formatConfidencePct,
  formatMoney,
  StatusIndicator,
} from '../components/StatusText';
import { deleteInvoice, fetchInvoices } from '../lib/api';
import type { InvoiceRecord } from '../types/invoice';

interface HistoryPageProps {
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
}

export function HistoryPage({ onNavigate }: HistoryPageProps) {
  const [items, setItems] = useState<InvoiceRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [currency, setCurrency] = useState('');
  const [correctedOnly, setCorrectedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchInvoices({
        search: search || undefined,
        status: status || undefined,
        currency: currency || undefined,
        correctedOnly,
        sortBy,
        sortDir,
        page,
        pageSize: 8,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoice history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [page, search, status, currency, correctedOnly, sortBy, sortDir]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteInvoice(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete invoice.');
    } finally {
      setDeletingId(null);
    }
  };

  const bulkCsvParams = new URLSearchParams();
  if (search) bulkCsvParams.set('search', search);
  if (status) bulkCsvParams.set('status', status);
  if (currency) bulkCsvParams.set('currency', currency);
  if (correctedOnly) bulkCsvParams.set('correctedOnly', 'true');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Invoice History
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Search, filter, sort, inspect original files, or export processed invoice records.
          </p>
        </div>

        <a
          href={`/api/invoices/export/bulk?${bulkCsvParams.toString()}`}
          className="px-4 py-2.5 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#090E1A] text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>
            Bulk Export CSV (<AnimatedCounter value={total} />)
          </span>
        </a>
      </div>

      {/* Filters Bar */}
      <div className="rounded-xl hud-glass-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="history-search" className="sr-only">
            Search vendor, invoice number, or file name
          </label>
          <input
            id="history-search"
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search vendor, invoice #, or file..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#090E1A] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-lime-400"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="history-status" className="sr-only">Filter by validation status</label>
          <select
            id="history-status"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="w-full px-3 py-2 rounded-lg bg-[#090E1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-lime-400"
          >
            <option value="">All Statuses</option>
            <option value="valid">Valid</option>
            <option value="needs_review">Needs Review</option>
            <option value="invalid">Invalid</option>
            <option value="incomplete">Incomplete</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="history-currency" className="sr-only">Filter by currency</label>
          <select
            id="history-currency"
            value={currency}
            onChange={(e) => {
              setPage(1);
              setCurrency(e.target.value);
            }}
            className="w-full px-3 py-2 rounded-lg bg-[#090E1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-lime-400"
          >
            <option value="">All Currencies</option>
            <option value="USD">USD</option>
            <option value="INR">INR</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="history-sort" className="sr-only">Sort invoices</label>
          <select
            id="history-sort"
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [col, dir] = e.target.value.split(':');
              setSortBy(col);
              setSortDir(dir === 'asc' ? 'asc' : 'desc');
            }}
            className="w-full px-3 py-2 rounded-lg bg-[#090E1A] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-lime-400"
          >
            <option value="created_at:desc">Newest Processed</option>
            <option value="created_at:asc">Oldest Processed</option>
            <option value="grand_total:desc">Highest Total</option>
            <option value="grand_total:asc">Lowest Total</option>
            <option value="overall_confidence:desc">Highest Confidence</option>
            <option value="overall_confidence:asc">Lowest Confidence</option>
            <option value="vendor_name:asc">Vendor A–Z</option>
          </select>
        </div>

        <div className="lg:col-span-2 flex items-center gap-2">
          <input
            id="history-corrected-only"
            type="checkbox"
            checked={correctedOnly}
            onChange={(e) => {
              setPage(1);
              setCorrectedOnly(e.target.checked);
            }}
            className="w-4 h-4 accent-lime-400 rounded"
          />
          <label htmlFor="history-corrected-only" className="text-xs text-slate-300 select-none">
            Corrected Only
          </label>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl hud-glass-panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-800/50 rounded animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <FileSearch className="w-8 h-8 text-slate-500 mx-auto mb-3" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-white">No Invoices Found</h2>
            <p className="mt-1 text-xs text-slate-400">
              Try clearing active search filters or upload a new invoice document.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0D1424] text-slate-400 text-left">
                  <th className="py-3 px-4 font-medium">Vendor / File</th>
                  <th className="py-3 px-3 font-medium">Invoice #</th>
                  <th className="py-3 px-3 font-medium">Invoice Date</th>
                  <th className="py-3 px-3 font-medium text-right">Grand Total</th>
                  <th className="py-3 px-3 font-medium text-right">Confidence</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {items.map((inv, idx) => (
                  <motion.tr
                    key={inv.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                    className="hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">
                        {inv.currentData.vendorName || inv.fileName}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {inv.fileName}
                        {inv.isCorrected ? ' · Corrected' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-200">
                      {inv.currentData.invoiceNumber || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                      {inv.currentData.invoiceDate || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-100 font-medium">
                      {formatMoney(inv.currentData.grandTotal, inv.currentData.currency)}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-300">
                      {formatConfidencePct(inv.overallConfidence)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusIndicator status={inv.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('review', inv.id)}
                          className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-lime-400 hover:text-[#090E1A] text-slate-200 font-medium transition-colors whitespace-nowrap"
                        >
                          Review
                        </button>
                        <a
                          href={`/api/invoices/${encodeURIComponent(inv.id)}/file`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open original file for ${inv.fileName}`}
                          title="Open original file"
                          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                        <a
                          href={`/api/invoices/${encodeURIComponent(inv.id)}/export`}
                          aria-label={`Download CSV for ${inv.currentData.invoiceNumber || inv.fileName}`}
                          title="Download CSV"
                          className="p-1.5 rounded-md text-slate-400 hover:text-lime-300 hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          disabled={deletingId === inv.id}
                          onClick={() => handleDelete(inv.id)}
                          aria-label={`Delete invoice ${inv.currentData.invoiceNumber || inv.fileName}`}
                          title="Delete record"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono tabular-nums">
            Showing page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 rounded-md border border-slate-700 hover:border-slate-500 disabled:opacity-40 inline-flex items-center gap-1 text-slate-200"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1.5 rounded-md border border-slate-700 hover:border-slate-500 disabled:opacity-40 inline-flex items-center gap-1 text-slate-200"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
