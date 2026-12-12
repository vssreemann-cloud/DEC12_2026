import { animate, motion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 0.75,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [display, setDisplay] = useState<number>(value);

  useEffect(() => {
    if (reducedMotion || !Number.isFinite(value)) {
      setDisplay(value);
      return;
    }

    const from = display;
    const controls = animate(from, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reducedMotion, duration]);

  const formatted = Number.isFinite(display)
    ? display.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : '0';

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function ScanReticle({
  active = true,
  tone = 'lime',
}: {
  active?: boolean;
  tone?: 'lime' | 'amber';
}) {
  const strokeColor = tone === 'lime' ? 'border-lime-400/75' : 'border-amber-300/75';
  const beamGradient =
    tone === 'lime'
      ? 'from-transparent via-lime-400/75 to-transparent'
      : 'from-transparent via-amber-300/75 to-transparent';

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
      {/* Tech corners */}
      <span className={`absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 ${strokeColor} rounded-tl-xs`} />
      <span className={`absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 ${strokeColor} rounded-tr-xs`} />
      <span className={`absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 ${strokeColor} rounded-bl-xs`} />
      <span className={`absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 ${strokeColor} rounded-br-xs`} />

      {/* Continuous scanning laser sweep */}
      {active && (
        <div className="absolute inset-x-0 top-0 h-full overflow-hidden">
          <div className="animate-laser-sweep w-full h-10 bg-gradient-to-b from-transparent via-lime-400/12 to-transparent flex items-center">
            <div className={`w-full h-[1.5px] bg-gradient-to-r ${beamGradient}`} />
          </div>
        </div>
      )}
    </div>
  );
}

export function DataFlowBar({
  percent,
  colorClass = 'bg-lime-400',
  heightClass = 'h-2.5',
  delay = 0,
}: {
  percent: number;
  colorClass?: string;
  heightClass?: string;
  delay?: number;
}) {
  const clamped = Math.max(2, Math.min(100, percent));
  return (
    <div className={`${heightClass} w-full rounded bg-[#080B14] overflow-hidden border border-slate-800/80`}>
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
        style={{ width: `${clamped}%`, transformOrigin: 'left center' }}
        className={`h-full ${colorClass} rounded relative overflow-hidden`}
      >
        <span
          aria-hidden="true"
          className="animate-shimmer-x absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
      </motion.div>
    </div>
  );
}

export function RevealBlock({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reducedMotion = usePrefersReducedMotion();
  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
