import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { clipboardToMathText } from './mathClipboard';
import { findOMath, ommlToTex } from './ommlToTex';
import { mergeSheetMath, resolveAnswer, rowsToQuestions } from './quizSpreadsheet';
import { runPool } from './runPool';

const NS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const r = (t: string) => `<m:r><m:t>${t}</m:t></m:r>`;
const tex = (inner: string) => {
  const doc = new DOMParser().parseFromString(`<m:oMath ${NS}>${inner}</m:oMath>`, 'application/xml');
  const out = ommlToTex(findOMath(doc)[0]);
  expect(() => katex.renderToString(out, { throwOnError: true, strict: false }), out).not.toThrow();
  return out;
};

describe('Office equations', () => {
  it('converts the common structures', () => {
    expect(tex(`<m:f><m:num>${r('1')}</m:num><m:den>${r('2')}</m:den></m:f>`)).toBe('\\frac{1}{2}');
    expect(tex(`<m:sSup><m:e>${r('𝑥')}</m:e><m:sup>${r('2')}</m:sup></m:sSup>`)).toBe('{x}^{2}');
    expect(tex(`<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${r('5')}</m:e></m:rad>`)).toBe('\\sqrt{5}');
    expect(tex(`<m:rad><m:deg>${r('3')}</m:deg><m:e>${r('8')}</m:e></m:rad>`)).toBe('\\sqrt[3]{8}');
    expect(tex(`<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${r('i=1')}</m:sub><m:sup>${r('n')}</m:sup><m:e>${r('i')}</m:e></m:nary>`)).toBe('\\sum_{i=1}^{n} {i}');
    expect(tex(`<m:d><m:e><m:m><m:mr><m:e>${r('1')}</m:e><m:e>${r('2')}</m:e></m:mr><m:mr><m:e>${r('3')}</m:e><m:e>${r('4')}</m:e></m:mr></m:m></m:e></m:d>`)).toContain('1 & 2 \\\\ 3 & 4');
    expect(tex(`<m:func><m:fName><m:limLow><m:e>${r('lim')}</m:e><m:lim>${r('x→0')}</m:lim></m:limLow></m:fName><m:e>${r('x')}</m:e></m:func>`)).toBe('\\lim_{x→0}{x}');
    expect(tex(`<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr><m:e><m:eqArr><m:e>${r('x=1')}</m:e><m:e>${r('y=2')}</m:e></m:eqArr></m:e></m:d>`)).toContain('\\left\\{');
    expect(tex(r('50%'))).toBe('50\\%');
  });
});

describe('paste', () => {
  it('takes the equation Word sends, not its picture', () => {
    const html = `<html xmlns:m="x"><head><style>p{}</style></head><body><p>احسب <!--[if gte msEquation 12]><m:oMath><m:sSup><m:sSupPr><span style='x'><m:ctrlPr></m:ctrlPr></span></m:sSupPr><m:e><i><span><m:r>x</m:r></span></i></m:e><m:sup><i><span><m:r>2</m:r></span></i></m:sup></m:sSup></m:oMath><![endif]--><![if !msEquation]><span><img src="file:///eq.png"></span><![endif]> الآن</p></body></html>`;
    expect(clipboardToMathText(html, 'x')).toBe('احسب ${x}^{2}$ الآن');
  });
  it('is not confused by self-closing tags', () => {
    const html = '<m:oMath><m:nary><m:naryPr><m:chr m:val="∑"/><m:limLoc m:val="undOvr"/></m:naryPr><m:sub><m:r>1</m:r></m:sub><m:sup><m:r>n</m:r></m:sup><m:e><m:r>k</m:r></m:e></m:nary></m:oMath>';
    expect(clipboardToMathText(html, '')).toBe('$\\sum_{1}^{n} {k}$');
  });
  it('takes the source of equations copied from web pages', () => {
    const html = '<span>حل <span class="katex"><math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">x^2</annotation></semantics></math><span>x2</span></span></span>';
    expect(clipboardToMathText(html, 'x2')).toBe('حل $x^2$');
  });
  it('leaves normal text to the browser', () => {
    expect(clipboardToMathText('<b>مرحبا</b>', 'مرحبا')).toBeNull();
  });
});

describe('sheet import with math', () => {
  it('puts equations in their cells and reports pictures and date-fractions', () => {
    const { rows, problems } = mergeSheetMath(
      [['السؤال', 'أ', 'ب', 'الإجابة'], ['احسب', new Date(Date.UTC(2026, 0, 2)), '3', 'أ']],
      { equations: [{ row: 1, col: 0, tex: 'x^2' }, { row: 2, col: 1, tex: 'y' }], pictureRows: [1] }
    );
    expect(rows[1][0]).toBe('احسب $x^2$');
    expect(rows[1][1]).toBe('1/2');
    expect(rows[2][1]).toBe('$y$');
    expect(problems.map((p) => p.row)).toEqual([2, 2]);
    expect(rowsToQuestions(rows).questions[0].question_ar).toBe('احسب $x^2$');
  });
  it('does not confuse an answer with its negative', () => {
    expect(resolveAnswer('-1', ['1', '-1'])).toBe(1);
    expect(resolveAnswer('30m', ['20 m', '30 m'])).toBe(1);
  });
});

describe('runPool', () => {
  it('runs everything within the limit and throws the first failure', async () => {
    let now = 0, max = 0, done = 0;
    const task = async () => { max = Math.max(max, ++now); await new Promise((f) => setTimeout(f, 1)); now--; done++; };
    await runPool(Array.from({ length: 30 }, () => task), 5);
    expect([done, max]).toEqual([30, 5]);
    await expect(runPool([async () => { throw new Error('x'); }, task])).rejects.toThrow('x');
  });
});
