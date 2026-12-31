import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { parseMathText, toTex, hasMath, visibleLength } from './mathText';
import { TEMPLATES, SYMBOL_GROUPS, buildTemplate } from '@/components/math/symbols';

const kinds = (t: string) => parseMathText(t).map((s) => s.type);
const joined = (t: string) => parseMathText(t).map((s) => (s.type === 'math' ? s.raw : s.value)).join('');
const ok = (tex: string) => katex.renderToString(tex, { throwOnError: true, strict: false });

describe('parseMathText', () => {
  it('finds delimited equations inside Arabic', () => {
    const s = parseMathText('ما قيمة $\\frac{1}{2}$ ؟');
    expect(s.map((x) => x.type)).toEqual(['text', 'math', 'text']);
    expect(s[1].value).toBe('\\frac{1}{2}');
  });
  it('accepts the other delimiters', () => {
    expect(kinds('\\(x+1\\)')).toEqual(['math']);
    expect(parseMathText('$$x^2$$')[0]).toMatchObject({ type: 'math', display: true });
  });
  it('leaves money and ordinary text alone', () => {
    for (const t of ['السعر 50$ أو 60$', 'From $50 and $60 total', 'ما عاصمة الأردن؟', 'What is Na?', 'من 5 - 10 أيام', 'file_name', 'C++']) {
      expect(hasMath(t), t).toBe(false);
      expect(joined(t)).toBe(t);
    }
  });
  it('finds bare LaTeX and powers without swallowing words', () => {
    expect(parseMathText('احسب \\frac{1}{2} + 3 الآن')[1]).toMatchObject({ type: 'math', raw: '\\frac{1}{2} + 3' });
    expect(parseMathText('Find x^2 + 3 now')[1]).toMatchObject({ type: 'math', raw: 'x^2 + 3' });
    expect(parseMathText('قيمة\\sqrt{9}؟')[1]).toMatchObject({ type: 'math', raw: '\\sqrt{9}' });
  });
  it('keeps plain equations left to right, but not Arabic-variable ones', () => {
    expect(parseMathText('ناتج 3 + 5 = ؟')[1]).toEqual({ type: 'ltr', value: '3 + 5 = ؟' });
    expect(kinds('س + 3 = 5')).toEqual(['text']);
  });
  it('never loses characters and stays fast on long input', () => {
    const long = 'احسب x^2 + \\frac{a}{b} ثم 3 × 4 = 12 '.repeat(2000);
    const start = performance.now();
    expect(joined(long)).toBe(long);
    expect(performance.now() - start).toBeLessThan(1000);
  });
  it('measures what is seen, not the code', () => {
    expect(visibleLength('$\\frac{1}{2}$')).toBeLessThan(5);
  });
});

describe('toTex', () => {
  it('fixes loose typing', () => {
    expect(toTex('x^10')).toBe('x^{10}');
    expect(toTex('2^(n+1)')).toBe('2^{n+1}');
    expect(toTex('√5 + ∛(x+1)')).toBe('\\sqrt{5} + \\sqrt[3]{x+1}');
    expect(toTex('50%')).toBe('50\\%');
    expect(toTex('المسافة')).toBe('\\text{المسافة}');
    expect(toTex('𝑥')).toBe('x');
  });
});

describe('symbol palette', () => {
  it('every template renders, empty or filled', () => {
    for (const t of TEMPLATES) {
      expect(() => ok(t.sample), t.id).not.toThrow();
      for (const v of ['', 'x^2', 'المسافة', '√5', '50%', 'sin x']) {
        const text = buildTemplate(t, t.slots.map(() => v));
        const seg = parseMathText(text);
        expect(seg, `${t.id} ${v}`).toHaveLength(1);
        expect(() => ok(seg[0].value), `${t.id} ${v}: ${text}`).not.toThrow();
      }
    }
  });
  it('every symbol survives inside an equation and has no duplicates in its group', () => {
    for (const g of SYMBOL_GROUPS) {
      expect(new Set(g.symbols).size, g.en).toBe(g.symbols.length);
      for (const s of g.symbols) if (!/^[{}[\]()]$/.test(s)) expect(() => ok(toTex(`{${s}}`)), s).not.toThrow();
    }
  });
});
