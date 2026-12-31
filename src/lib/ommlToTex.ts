// Converts Office equations (OMML, used by Word and Excel) to LaTeX.
// Works on both real XML and the lower-cased markup Word puts on the clipboard.

import { plainMathLetters } from './mathText';

const name = (el: Element) => el.nodeName.toLowerCase();
const isMath = (el: Element) => name(el).startsWith('m:');

/** Math children of an element, looking through the span/i wrappers Word adds. */
function kids(el: Element): Element[] {
  return Array.from(el.children).flatMap((c) => (isMath(c) ? [c] : kids(c)));
}

const child = (el: Element, tag: string) => kids(el).find((c) => name(c) === `m:${tag}`);

function prop(el: Element, props: string, tag: string): string | null {
  const pr = child(el, props);
  if (!pr) return null;
  const found = Array.from(pr.getElementsByTagName('*')).find((c) => name(c) === `m:${tag}`);
  if (!found) return null;
  return found.getAttribute('m:val') ?? found.getAttribute('val') ?? '';
}

const isOn = (v: string | null) => v !== null && !/^(0|off|false)$/i.test(v);

const SPECIAL: Record<string, string> = {
  '\\': '\\backslash ', '{': '\\{', '}': '\\}', '%': '\\%', '#': '\\#', '&': '\\&', $: '\\$', '~': '\\sim ', _: '\\_', '^': '\\hat{}',
};
const NARY: Record<string, string> = {
  '∑': '\\sum', '∏': '\\prod', '∐': '\\coprod', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap',
};
const ACCENT: Record<string, string> = {
  '\u0302': '\\hat', '\u0303': '\\tilde', '\u0304': '\\bar', '\u0305': '\\overline', '\u0307': '\\dot', '\u0308': '\\ddot', '\u20D7': '\\vec', '\u2192': '\\vec',
};
const FENCE: Record<string, string> = { '{': '\\{', '}': '\\}', '‖': '\\|', '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ', '〈': '\\langle ', '〉': '\\rangle ', '⟨': '\\langle ', '⟩': '\\rangle ' };
const FUNCTION = /^(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|log|ln|lim|max|min|det|exp|gcd)$/;

function text(raw: string): string {
  const s = plainMathLetters(raw).replace(/\u2061|\u200B/g, '').replace(/\u00A0/g, ' ');
  if (/[\u0600-\u06FF]/.test(s)) return `\\text{${s.replace(/[\\{}$]/g, '')}}`;
  if (FUNCTION.test(s.trim())) return `\\${s.trim()} `;
  return s.replace(/[\\{}%#&$~_^]/g, (c) => SPECIAL[c]);
}

const all = (el: Element | undefined): string => (el ? kids(el).map(convert).join('') : '');
const group = (el: Element | undefined) => `{${all(el)}}`;
const script = (mark: string, el: Element | undefined) => (all(el).trim() ? `${mark}${group(el)}` : '');

function convert(el: Element): string {
  const tag = name(el).slice(2);
  switch (tag) {
    case 'r': {
      const t = kids(el).filter((c) => name(c) === 'm:t');
      // On the clipboard the letters sit directly in the run, without m:t.
      const raw = t.length ? t.map((c) => c.textContent || '').join('') : (el.textContent || '').replace(/\s+/g, ' ');
      return text(raw);
    }
    case 'f': {
      const kind = prop(el, 'fpr', 'type');
      if (kind === 'lin') return `${group(child(el, 'num'))}/${group(child(el, 'den'))}`;
      if (kind === 'noBar') return `{${all(child(el, 'num'))} \\atop ${all(child(el, 'den'))}}`;
      return `\\frac${group(child(el, 'num'))}${group(child(el, 'den'))}`;
    }
    case 'ssup': return `${group(child(el, 'e'))}^${group(child(el, 'sup'))}`;
    case 'ssub': return `${group(child(el, 'e'))}_${group(child(el, 'sub'))}`;
    case 'ssubsup': return `${group(child(el, 'e'))}_${group(child(el, 'sub'))}^${group(child(el, 'sup'))}`;
    case 'spre': return `{}_${group(child(el, 'sub'))}^${group(child(el, 'sup'))}${group(child(el, 'e'))}`;
    case 'rad': {
      const deg = all(child(el, 'deg')).trim();
      return deg && !isOn(prop(el, 'radpr', 'deghide')) ? `\\sqrt[${deg}]${group(child(el, 'e'))}` : `\\sqrt${group(child(el, 'e'))}`;
    }
    case 'nary': {
      const chr = prop(el, 'narypr', 'chr') || '∫';
      return `${NARY[chr] ?? chr}${script('_', child(el, 'sub'))}${script('^', child(el, 'sup'))} ${group(child(el, 'e'))}`;
    }
    case 'd': {
      const open = prop(el, 'dpr', 'begchr') ?? '(';
      const close = prop(el, 'dpr', 'endchr') ?? ')';
      const sep = prop(el, 'dpr', 'sepchr') ?? '|';
      const body = kids(el).filter((c) => name(c) === 'm:e').map(all).join(sep);
      return `\\left${open ? FENCE[open] ?? open : '.'}${body}\\right${close ? FENCE[close] ?? close : '.'}`;
    }
    case 'm':
      return `\\begin{matrix}${kids(el).filter((c) => name(c) === 'm:mr')
        .map((r) => kids(r).filter((c) => name(c) === 'm:e').map(all).join(' & ')).join(' \\\\ ')}\\end{matrix}`;
    case 'eqarr':
      return `\\begin{array}{l}${kids(el).filter((c) => name(c) === 'm:e').map((e) => all(e).replace(/\\&/g, '')).join(' \\\\ ')}\\end{array}`;
    case 'func': return `${all(child(el, 'fname'))}${group(child(el, 'e'))}`;
    case 'limlow': return `\\underset${group(child(el, 'lim'))}${group(child(el, 'e'))}`.replace(/^\\underset(\{[^]*\})\{\\lim \}$/, '\\lim_$1');
    case 'limupp': return `\\overset${group(child(el, 'lim'))}${group(child(el, 'e'))}`;
    case 'acc': return `${ACCENT[prop(el, 'accpr', 'chr') || '\u0302'] ?? '\\hat'}${group(child(el, 'e'))}`;
    case 'bar': return `${prop(el, 'barpr', 'pos') === 'top' ? '\\overline' : '\\underline'}${group(child(el, 'e'))}`;
    case 'borderbox': return `\\boxed${group(child(el, 'e'))}`;
    case 'groupchr': return `\\underbrace${group(child(el, 'e'))}`;
    default:
      return tag.endsWith('pr') ? '' : all(el);
  }
}

/** LaTeX for one m:oMath element. */
export function ommlToTex(oMath: Element): string {
  return all(oMath).replace(/\s+/g, ' ').trim();
}

/** Every m:oMath under a node, in reading order. */
export function findOMath(root: Element | Document): Element[] {
  return Array.from(root.getElementsByTagName('*')).filter((e) => name(e) === 'm:omath');
}
