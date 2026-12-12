import { Download, Upload } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { AppShell, type AppRoute } from './components/AppShell';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ExtractPage } from './pages/ExtractPage';
import { HistoryPage } from './pages/HistoryPage';
import { LandingPage } from './pages/LandingPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReviewPage } from './pages/ReviewPage';
import { SettingsPage } from './pages/SettingsPage';

function parseLocationRoute(): { route: AppRoute; invoiceId: string | null } {
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    return { route: 'extract', invoiceId: null };
  }

  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/extract') return { route: 'extract', invoiceId: null };
  if (path.startsWith('/review')) {
    const parts = path.split('/').filter(Boolean);
    return { route: 'review', invoiceId: parts[1] ?? null };
  }
  if (path === '/reports') return { route: 'reports', invoiceId: null };
  if (path === '/history') return { route: 'history', invoiceId: null };
  if (path === '/analytics') return { route: 'analytics', invoiceId: null };
  if (path === '/settings') return { route: 'settings', invoiceId: null };
  return { route: 'landing', invoiceId: null };
}

const ROUTE_META: Record<Exclude<AppRoute, 'landing'>, { title: string; subtitle: string }> = {
  extract: {
    title: 'Extract Invoice',
    subtitle: 'Ingest PDF, PNG/JPG scans, pasted text, or benchmark samples',
  },
  review: {
    title: 'Invoice Review',
    subtitle: 'Inspect original document alongside editable fields and audit checks',
  },
  reports: {
    title: 'Validation Reports',
    subtitle: 'Audit discrepancies, missing fields, date conflicts, and duplicate alerts',
  },
  history: {
    title: 'Invoice History',
    subtitle: 'Search, filter, sort, and export processed invoice records',
  },
  analytics: {
    title: 'Analytics Dashboard',
    subtitle: 'Database-backed processing trends, accuracy, and validation insights',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Tolerance rules, OCR availability, upload limits, and ground-truth checks',
  },
};

export default function App() {
  const initial = parseLocationRoute();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(initial.invoiceId);

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocationRoute();
      setRoute(next.route);
      setActiveInvoiceId(next.invoiceId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute, invoiceId?: string) => {
    const resolvedId = invoiceId ?? (nextRoute === 'review' ? activeInvoiceId : null);
    setRoute(nextRoute);
    if (invoiceId !== undefined) {
      setActiveInvoiceId(invoiceId);
    }

    let url = '/';
    if (nextRoute === 'extract') url = '/extract';
    else if (nextRoute === 'review') url = resolvedId ? `/review/${encodeURIComponent(resolvedId)}` : '/review';
    else if (nextRoute === 'reports') url = '/reports';
    else if (nextRoute === 'history') url = '/history';
    else if (nextRoute === 'analytics') url = '/analytics';
    else if (nextRoute === 'settings') url = '/settings';

    window.history.pushState({}, '', url);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (route === 'landing') {
    return (
      <MotionConfig reducedMotion="user">
        <LandingPage onNavigate={navigate} />
      </MotionConfig>
    );
  }

  const meta = ROUTE_META[route];
  const primaryAction =
    route === 'history' ? (
      <a
        href="/api/invoices/export/bulk"
        className="hud-bevel-btn px-4 py-2 bg-lime-400 hover:bg-lime-300 text-[#090B11] text-[11px] font-display font-bold tracking-[0.12em] uppercase inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Export All CSV</span>
      </a>
    ) : route !== 'extract' ? (
      <button
        type="button"
        onClick={() => navigate('extract')}
        className="hud-bevel-btn px-4 py-2 bg-lime-400 hover:bg-lime-300 text-[#090B11] text-[11px] font-display font-bold tracking-[0.12em] uppercase inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Upload Invoice</span>
      </button>
    ) : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <AppShell
        activeRoute={route}
        title={meta.title}
        subtitle={meta.subtitle}
        primaryAction={primaryAction}
        onNavigate={navigate}
      >
        {route === 'extract' && <ExtractPage onNavigate={navigate} />}
        {route === 'review' && (
          <ReviewPage
            invoiceId={activeInvoiceId}
            onSelectInvoice={(id) => {
              setActiveInvoiceId(id);
              window.history.replaceState({}, '', `/review/${encodeURIComponent(id)}`);
            }}
            onNavigate={navigate}
          />
        )}
        {route === 'reports' && <ReportsPage onNavigate={navigate} />}
        {route === 'history' && <HistoryPage onNavigate={navigate} />}
        {route === 'analytics' && <AnalyticsPage />}
        {route === 'settings' && <SettingsPage />}
      </AppShell>
    </MotionConfig>
  );
}
