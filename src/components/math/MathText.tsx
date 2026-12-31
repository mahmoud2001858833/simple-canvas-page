import { memo, useEffect, useMemo, useState } from 'react';
import { parseMathText } from '@/lib/mathText';

type Katex = typeof import('katex').default;

// KaTeX is loaded only when a question really contains an equation.
let katex: Katex | null = null;
let loading: Promise<Katex | null> | null = null;
async function fetchKatex(triesLeft = 3): Promise<Katex | null> {
  try {
    const [m] = await Promise.all([import('katex'), import('katex/dist/katex.min.css')]);
    return (katex = m.default);
  } catch {
    // A dropped connection must not leave equations as raw code for the rest of the exam.
    if (triesLeft <= 1) return null;
    await new Promise((r) => setTimeout(r, 1500));
    return fetchKatex(triesLeft - 1);
  }
}
function loadKatex() {
  loading ??= fetchKatex().then((k) => {
    if (!k) loading = null;
    return k;
  });
  return loading;
}

function render(k: Katex, tex: string, display: boolean): string | null {
  try {
    return k.renderToString(tex, { displayMode: display, throwOnError: true, strict: false, trust: false, maxExpand: 200, maxSize: 20 });
  } catch {
    return null;
  }
}

/** Shows question text with its equations drawn. An equation that cannot be drawn stays as typed. */
export const MathText = memo(({ text, className }: { text?: string | null; className?: string }) => {
  const segments = useMemo(() => parseMathText(text || ''), [text]);
  const needsKatex = segments.some((s) => s.type === 'math');
  const [ready, setReady] = useState(katex !== null);

  useEffect(() => {
    if (!needsKatex || ready) return;
    let alive = true;
    loadKatex().then((k) => alive && k && setReady(true));
    return () => {
      alive = false;
    };
  }, [needsKatex, ready]);

  return (
    <span className={className}>
      {segments.map((s, i) => {
        if (s.type === 'text') return <span key={i}>{s.value}</span>;
        if (s.type === 'ltr') return <bdi key={i} dir="ltr">{s.value}</bdi>;
        const html = ready && katex ? render(katex, s.value, s.display) : null;
        return html ? (
          <span
            key={i}
            dir="ltr"
            className="inline-block max-w-full overflow-x-auto overflow-y-hidden align-middle px-0.5 py-1"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <bdi key={i} dir="ltr">{s.raw}</bdi>
        );
      })}
    </span>
  );
});
MathText.displayName = 'MathText';

/** Live preview under a field; appears only when the text contains an equation. */
export const MathPreview = memo(({ text, isRTL, className = '' }: { text: string; isRTL: boolean; className?: string }) => {
  const show = useMemo(() => parseMathText(text).some((s) => s.type === 'math'), [text]);
  if (!show) return null;
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-lg bg-primary/5 px-3 py-1.5 text-base ${className}`} dir={isRTL ? 'rtl' : 'ltr'}>
      <span className="text-xs text-muted-foreground">{isRTL ? 'يظهر للطالب:' : 'Student sees:'}</span>
      <MathText text={text} className="min-w-0 max-w-full" />
    </div>
  );
});
MathPreview.displayName = 'MathPreview';
