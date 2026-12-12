import {
  BarChart3,
  FileCheck2,
  FileSearch,
  History,
  Home,
  Menu,
  Settings,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useState } from 'react';
import { AmbientParticleCanvas } from './motion/AmbientParticleCanvas';
import { usePrefersReducedMotion } from './motion/usePrefersReducedMotion';

export type AppRoute =
  | 'landing'
  | 'extract'
  | 'review'
  | 'reports'
  | 'history'
  | 'analytics'
  | 'settings';

export const BACKDROP_IMAGE_URL = '/src/assets/images/hero_aetherial_backdrop_1797052396373.jpg';

interface AppShellProps {
  activeRoute: AppRoute;
  title: string;
  subtitle?: string;
  primaryAction?: React.ReactNode;
  onNavigate: (route: AppRoute, invoiceId?: string) => void;
  children: React.ReactNode;
}

export const WORKSPACE_NAV_ITEMS: Array<{
  route: AppRoute;
  label: string;
  shortLabel: string;
  Icon: typeof Upload;
}> = [
  { route: 'extract', label: 'Extract Invoice', shortLabel: 'Extract', Icon: Upload },
  { route: 'review', label: 'Invoice Review', shortLabel: 'Review', Icon: FileSearch },
  { route: 'reports', label: 'Validation Reports', shortLabel: 'Reports', Icon: ShieldAlert },
  { route: 'history', label: 'Invoice History', shortLabel: 'History', Icon: History },
  { route: 'analytics', label: 'Analytics', shortLabel: 'Analytics', Icon: BarChart3 },
  { route: 'settings', label: 'Settings', shortLabel: 'Settings', Icon: Settings },
];

export function AppShell({
  activeRoute,
  title,
  subtitle,
  primaryAction,
  onNavigate,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <div className="min-h-screen bg-[#080A0F] text-slate-100 relative overflow-x-hidden">
      {/* Fixed Atmospheric Backdrop + Live Pointer-Reactive Ambient Particle Network */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <img
          src={BACKDROP_IMAGE_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-28"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080A0F]/84 via-[#080A0F]/90 to-[#080A0F]/97" />
      </div>
      <AmbientParticleCanvas density={38} />

      {/* Floating Techfest-Style Top HUD Header */}
      <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-2 pointer-events-none">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          {/* Left: Geometric Brand Mark */}
          <div className="flex items-center gap-3 pointer-events-auto shrink-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#0D111C]/92 border border-slate-300/15 text-slate-200 hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNav('landing')}
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#0D111C]/90 border border-slate-300/15 hover:border-amber-300/40 transition-colors focus-visible:outline-2 focus-visible:outline-lime-400"
            >
              <span className="w-7 h-7 rounded bg-lime-400 text-[#090B11] flex items-center justify-center shrink-0">
                <FileCheck2 className="w-4 h-4 stroke-[2.3]" aria-hidden="true" />
              </span>
              <span className="font-display text-base font-bold tracking-wider uppercase text-white whitespace-nowrap">
                InvoiceIQ
              </span>
            </button>
          </div>

          {/* Center: Chamfered Trapezoidal HUD Navigation Bar */}
          <nav
            aria-label="Top HUD Navigation"
            className="hidden md:flex items-center justify-center pointer-events-auto"
          >
            <div className="hud-trapezoid bg-[#0D111C]/92 border-b border-slate-300/20 px-9 py-2.5 flex items-center gap-6 lg:gap-8">
              {WORKSPACE_NAV_ITEMS.slice(0, 4).map(({ route, shortLabel }) => {
                const active = activeRoute === route;
                return (
                  <button
                    key={route}
                    type="button"
                    onClick={() => handleNav(route)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative text-[11px] font-display font-semibold tracking-[0.18em] uppercase transition-colors whitespace-nowrap py-0.5 ${
                      active ? 'text-amber-300' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {route === 'extract' && (
                      <span className="block text-[8px] tracking-[0.15em] text-lime-400 leading-none mb-0.5 text-center">
                        LIVE OCR
                      </span>
                    )}
                    <span>{shortLabel}</span>
                    {active && (
                      <motion.span
                        layoutId="hud-top-underline"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute -bottom-1 left-0 right-0 h-[2px] bg-amber-300 rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right: Contextual Primary Action */}
          <div className="pointer-events-auto shrink-0">
            {primaryAction ?? (
              <button
                type="button"
                onClick={() => handleNav('history')}
                className="hud-bevel-btn px-4 py-2 bg-[#131A2B]/95 hover:bg-[#1B253D] border border-slate-300/20 text-[11px] font-display font-semibold tracking-[0.14em] uppercase text-slate-100 transition-colors whitespace-nowrap"
              >
                History Ledger
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Left Floating Vertical Icon-Rail Dock (Techfest signature navigation rail) */}
      <aside
        aria-label="Primary Sidebar"
        className="hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1.5 py-3 px-1.5 rounded-2xl hud-dock-rail w-[72px]"
      >
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="w-full py-2 px-1 rounded-xl flex flex-col items-center gap-1 text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-wide">Home</span>
        </button>

        <div className="w-8 h-px bg-slate-700/60 my-0.5" aria-hidden="true" />

        {WORKSPACE_NAV_ITEMS.map(({ route, label, shortLabel, Icon }) => {
          const active = activeRoute === route;
          return (
            <button
              key={route}
              type="button"
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => handleNav(route)}
              className={`relative w-full py-2 px-1 rounded-xl flex flex-col items-center gap-1 transition-colors ${
                active ? 'text-lime-300' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="hud-rail-active"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-lime-400/15 border border-lime-400/35"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 ${active ? 'text-lime-400' : 'text-slate-300'}`}
                aria-hidden="true"
              />
              <span className="relative z-10 text-[10px] font-medium tracking-wide whitespace-nowrap">
                {shortLabel}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/80"
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0B0F1A] border-r border-slate-300/15 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-base font-bold tracking-wider uppercase text-white">
                InvoiceIQ
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile Sidebar" className="flex-1 px-3 py-4 space-y-1">
              <button
                type="button"
                onClick={() => handleNav('landing')}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800/60"
              >
                <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Overview</span>
              </button>
              {WORKSPACE_NAV_ITEMS.map(({ route, label, Icon }) => {
                const active = activeRoute === route;
                return (
                  <button
                    key={route}
                    type="button"
                    onClick={() => handleNav(route)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                        : 'text-slate-300 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Container (inset cleanly from floating left rail on lg+) */}
      <div className="relative z-10 lg:pl-24 lg:pr-6">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-6 pt-3 pb-12">
          {/* Subtle Contextual Breadcrumb Line */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300/10">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="uppercase tracking-[0.16em] text-amber-300/90 font-display font-medium">
                InvoiceIQ
              </span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-200 font-medium">{title}</span>
              {subtitle && (
                <>
                  <span className="hidden md:inline" aria-hidden="true">·</span>
                  <span className="hidden md:inline text-slate-400">{subtitle}</span>
                </>
              )}
            </div>
          </div>

          <motion.main
            key={activeRoute}
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.main>
        </div>
      </div>
    </div>
  );
}
