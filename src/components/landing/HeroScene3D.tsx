import { useEffect, useMemo, useRef } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import './HeroScene3D.css';

/**
 * Hero scene: a golden suspension bridge rising out of an open book ("جسوركم" = your bridges).
 * Built with CSS 3D transforms + one SVG — no 3D library. Only transform/opacity animate,
 * everything pauses when the hero is off screen, and reduced-motion users get a still scene.
 */

// Geometry in the SVG's 400×240 viewBox.
const DECK_Y = (x: number) => {
  const t = (x - 10) / 380;
  return 205 - 150 * t * (1 - t);
};
const MAIN_CABLE_Y = (x: number) => {
  const t = (x - 120) / 160;
  return 46 + 170 * t * (1 - t);
};
const DECK_PATH = 'M10 205 Q200 130 390 205';
// Books travel the deck right → left, the reading direction of «نعزز ← نرتقي ← نتفوق».
const TRAVEL_PATH = 'M386 196 Q200 121 14 196';

const SUBJECTS = [
  { glyph: '∑', ar: 'رياضيات', en: 'Math', cls: 'h3d-chip--a' },
  { glyph: '⚛', ar: 'فيزياء', en: 'Physics', cls: 'h3d-chip--b' },
  { glyph: '</>', ar: 'برمجة', en: 'Coding', cls: 'h3d-chip--c' },
  { glyph: '⚗', ar: 'كيمياء', en: 'Chemistry', cls: 'h3d-chip--d' },
  { glyph: '%', ar: 'محاسبة', en: 'Accounting', cls: 'h3d-chip--e' },
];

const MAX_TILT_Y = 16;
const MAX_TILT_X = 9;

export default function HeroScene3D() {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const hangers = useMemo(() => {
    const lines: { x: number; y1: number; y2: number }[] = [];
    for (let x = 136; x <= 264; x += 16) lines.push({ x, y1: MAIN_CABLE_Y(x), y2: DECK_Y(x) });
    for (const [x0, x1] of [[24, 112], [288, 376]] as const) {
      for (let x = x0; x <= x1; x += 16) {
        // Side cables run straight from the tower top (120|280, 46) to the anchors (14|386, 200).
        const fromLeft = x < 200;
        const t = fromLeft ? (x - 14) / (120 - 14) : (386 - x) / (386 - 280);
        lines.push({ x, y1: 200 - t * 154, y2: DECK_Y(x) });
      }
    }
    return lines;
  }, []);

  // Pointer / finger tilt, smoothed with one rAF loop that only runs while moving.
  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const tick = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      stage.style.setProperty('--tilt-y', `${cx.toFixed(2)}deg`);
      stage.style.setProperty('--tilt-x', `${cy.toFixed(2)}deg`);
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.02 ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const onMove = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      tx = Math.max(-1, Math.min(1, nx * 2)) * MAX_TILT_Y;
      ty = Math.max(-1, Math.min(1, -ny * 2)) * MAX_TILT_X;
      kick();
    };
    const onLeave = () => { tx = 0; ty = 0; kick(); };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointerup', onLeave);
    root.addEventListener('pointercancel', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerup', onLeave);
      root.removeEventListener('pointercancel', onLeave);
    };
  }, []);

  // Pause every animation (CSS + SVG) while the hero is off screen or for reduced motion.
  useEffect(() => {
    const root = rootRef.current;
    const svg = svgRef.current;
    if (!root || !svg) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      svg.pauseAnimations?.();
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      const on = entry.isIntersecting;
      root.dataset.paused = on ? 'false' : 'true';
      if (on) svg.unpauseAnimations?.(); else svg.pauseAnimations?.();
    });
    io.observe(root);
    return () => io.disconnect();
  }, []);

  const label = isAr
    ? 'جسر ذهبي يخرج من كتاب مفتوح وتعبره الكتب: نعزز، نرتقي، نتفوق'
    : 'A golden bridge rising from an open book, with books crossing it';

  return (
    <div ref={rootRef} className="h3d" role="img" aria-label={label} data-paused="false">
      <div className="h3d-glow" aria-hidden />
      <div ref={stageRef} className="h3d-stage" aria-hidden>
        <div className="h3d-sway">
          {/* Open book lying on the ground plane */}
          <div className="h3d-book">
            <div className="h3d-cover" />
            <div className="h3d-page h3d-page--right">
              <span /><span /><span /><span className="short" /><span /><span className="short" />
            </div>
            <div className="h3d-page h3d-page--left">
              <span /><span className="short" /><span /><span /><span className="short" /><span />
            </div>
            <div className="h3d-spine" />
          </div>

          {/* The bridge, standing up out of the book */}
          <svg ref={svgRef} className="h3d-bridge" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="h3d-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fbe7a1" />
                <stop offset="0.45" stopColor="#e8b931" />
                <stop offset="1" stopColor="#b07d12" />
              </linearGradient>
              <linearGradient id="h3d-deck" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#0f766e" />
                <stop offset="0.5" stopColor="#14b8a6" />
                <stop offset="1" stopColor="#0f766e" />
              </linearGradient>
              <radialGradient id="h3d-book-glow">
                <stop offset="0" stopColor="#fff7d6" />
                <stop offset="1" stopColor="#e8b931" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Towers */}
            {[120, 280].map((x) => (
              <g key={x} className="h3d-tower">
                <rect x={x - 5} y={34} width={10} height={DECK_Y(x) - 34 + 14} rx={3} fill="url(#h3d-gold)" />
                <rect x={x - 9} y={30} width={18} height={7} rx={2} fill="#fbe7a1" />
                <rect x={x - 8} y={92} width={16} height={4} rx={1.5} fill="#b07d12" opacity={0.8} />
              </g>
            ))}

            {/* Cables draw in once, then stay */}
            <g className="h3d-cables" fill="none" stroke="url(#h3d-gold)" strokeLinecap="round">
              <path pathLength={1} d="M14 200 L120 46" strokeWidth={2.4} />
              <path pathLength={1} d="M120 46 Q200 131 280 46" strokeWidth={2.4} />
              <path pathLength={1} d="M280 46 L386 200" strokeWidth={2.4} />
            </g>
            <g className="h3d-hangers" stroke="#e8b931" strokeWidth={1} opacity={0.75}>
              {hangers.map((h) => (
                <line key={h.x} x1={h.x} y1={h.y1} x2={h.x} y2={h.y2} />
              ))}
            </g>

            {/* Deck */}
            <path d={DECK_PATH} fill="none" stroke="url(#h3d-deck)" strokeWidth={9} strokeLinecap="round" />
            <path d={DECK_PATH} fill="none" stroke="#fbe7a1" strokeWidth={1.2} strokeDasharray="6 7" opacity={0.7} transform="translate(0 -0.5)" />

            {/* Slogan plaques along the bridge, right to left */}
            <g className="h3d-words" fontWeight={700} textAnchor="middle">
              <text x={356} y={234} fontSize={15}>{isAr ? 'نعزز' : 'Boost'}</text>
              <text x={200} y={22} fontSize={17}>{isAr ? 'نرتقي' : 'Rise'}</text>
              <text x={44} y={234} fontSize={15}>{isAr ? 'نتفوق' : 'Excel'}</text>
            </g>

            {/* Books crossing the bridge */}
            {[0, 1.6, 3.2].map((begin) => (
              <g key={begin} className="h3d-traveller">
                <circle r={9} fill="url(#h3d-book-glow)" opacity={0.7} />
                <rect x={-6} y={-11} width={12} height={9} rx={1.5} fill="#fff7d6" stroke="#b07d12" strokeWidth={1} />
                <line x1={0} y1={-11} x2={0} y2={-2} stroke="#b07d12" strokeWidth={1} />
                <animateMotion dur="4.8s" begin={`${begin}s`} repeatCount="indefinite" path={TRAVEL_PATH} />
              </g>
            ))}
          </svg>

          {/* Subjects floating at different depths */}
          {SUBJECTS.map((s) => (
            <div key={s.en} className={`h3d-chip ${s.cls}`}>
              <div className="h3d-chip-inner">
                <span className="h3d-chip-glyph" dir="ltr">{s.glyph}</span>
                <span>{isAr ? s.ar : s.en}</span>
              </div>
            </div>
          ))}

          {/* A few sparks rising from the pages */}
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} className="h3d-spark" style={{ '--i': i } as React.CSSProperties} />
          ))}
        </div>
      </div>
    </div>
  );
}
