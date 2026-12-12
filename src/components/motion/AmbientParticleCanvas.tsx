import { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  tone: 'lime' | 'amber' | 'slate';
}

export function AmbientParticleCanvas({ density = 44 }: { density?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pointer = { x: width * 0.5, y: height * 0.4, active: false };
    let rafId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const count = width < 768 ? Math.min(24, density) : density;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const tone: Particle['tone'] =
        idx % 5 === 0 ? 'lime' : idx % 4 === 0 ? 'amber' : 'slate';
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.24,
        r: tone === 'slate' ? 1.2 : 1.7,
        tone,
      };
    });

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const drawFrame = (step: boolean) => {
      ctx.clearRect(0, 0, width, height);

      const linkDist = width < 768 ? 110 : 145;
      const pointerDist = 170;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (step) {
          if (pointer.active) {
            const dx = pointer.x - p.x;
            const dy = pointer.y - p.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < pointerDist * pointerDist && distSq > 4) {
              const force = (1 - Math.sqrt(distSq) / pointerDist) * 0.014;
              p.vx += dx * force * 0.04;
              p.vy += dy * force * 0.04;
            }
          }

          p.vx *= 0.992;
          p.vy *= 0.992;
          const speed = Math.hypot(p.vx, p.vy);
          if (speed < 0.08) {
            p.vx += (Math.random() - 0.5) * 0.03;
            p.vy += (Math.random() - 0.5) * 0.03;
          } else if (speed > 0.75) {
            p.vx = (p.vx / speed) * 0.75;
            p.vy = (p.vy / speed) * 0.75;
          }

          p.x += p.vx;
          p.y += p.vy;

          if (p.x < -20) p.x = width + 20;
          else if (p.x > width + 20) p.x = -20;
          if (p.y < -20) p.y = height + 20;
          else if (p.y > height + 20) p.y = -20;
        }

        // Draw subtle connections
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < linkDist * linkDist) {
            const alpha = (1 - Math.sqrt(dSq) / linkDist) * 0.16;
            ctx.strokeStyle =
              p.tone === 'lime' || q.tone === 'lime'
                ? `rgba(163, 230, 53, ${alpha})`
                : p.tone === 'amber' || q.tone === 'amber'
                  ? `rgba(251, 191, 36, ${alpha * 0.85})`
                  : `rgba(148, 163, 184, ${alpha * 0.75})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        // Link to cursor subtly when near
        if (pointer.active) {
          const cdx = pointer.x - p.x;
          const cdy = pointer.y - p.y;
          const cd = Math.hypot(cdx, cdy);
          if (cd < pointerDist) {
            const cAlpha = (1 - cd / pointerDist) * 0.24;
            ctx.strokeStyle = `rgba(163, 230, 53, ${cAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      for (const p of particles) {
        ctx.fillStyle =
          p.tone === 'lime'
            ? 'rgba(163, 230, 53, 0.55)'
            : p.tone === 'amber'
              ? 'rgba(251, 191, 36, 0.45)'
              : 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reducedMotion) {
      drawFrame(false);
      window.addEventListener('resize', () => {
        resize();
        drawFrame(false);
      });
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    let lastTs = 0;
    const loop = (ts: number) => {
      if (!document.hidden && ts - lastTs >= 30) {
        lastTs = ts;
        drawFrame(true);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [density, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="ambient-particle-canvas"
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none opacity-80"
    />
  );
}
