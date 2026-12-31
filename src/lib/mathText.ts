// Splits question text into plain text and math so exams can show real equations.
//
// Stored text stays a normal string. Math inside it is LaTeX between $...$ (what the symbol
// palette inserts); \( \), \[ \] and $$ $$ are accepted too, and so are bare snippets such as
// \frac{1}{2} or x^2 that people type or paste without delimiters.

export type MathSegment =
  | { type: 'text'; value: string }
  /** Plain-character equation (3 + 5 = 8) that must keep left-to-right order inside Arabic. */
  | { type: 'ltr'; value: string }
  | { type: 'math'; value: string; raw: string; display: boolean };

const ARABIC = /[\u0600-\u06FF]/;
const DELIMITED =
  /\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^\s$](?:[^$\n]*[^\s$])?)\$(?!\d)/g;
const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'lim', 'max', 'min', 'det', 'exp']);
const OPERATOR = /[=+×÷√∛±≤≥≠≈<>∑∫∏^]/;

/** Word and some sites use styled letters (𝑥, 𝟐); turn them into normal ones. */
export function plainMathLetters(text: string): string {
  return text.replace(/[\u{1D400}-\u{1D7FF}]/gu, (c) => c.normalize('NFKC')).replace(/\u210E/g, 'h');
}

/** Makes loosely typed math valid LaTeX: Arabic words, x^10, x^(n+1), sin x, 50%. */
export function toTex(input: string): string {
  let s = plainMathLetters(input).replace(/\$/g, '').trim();
  // A typed root sign must cover its number: √5 and √(x+1).
  s = s.replace(/([√∛∜])\s*(?:\(([^()]*)\)|([A-Za-z0-9.]+))/g, (_m, sign, group, word) =>
    `\\sqrt${{ '√': '', '∛': '[3]', '∜': '[4]' }[sign as string]}{${group ?? word}}`
  );
  s = s.replace(/\^\(([^()]*)\)/g, '^{$1}').replace(/_\(([^()]*)\)/g, '_{$1}');
  s = s.replace(/([\^_])(-?\d{2,}|-\d)/g, '$1{$2}');
  s = s.replace(/\\?[%#]/g, (m) => (m.length > 1 ? m : `\\${m}`));
  s = s.replace(/\\?[A-Za-z]+/g, (w) => (FUNCTIONS.has(w) ? `\\${w} ` : w));
  return wrapArabic(s);
}

/** KaTeX needs Arabic words inside \text{}; leaves the ones that already are. */
function wrapArabic(tex: string): string {
  if (!ARABIC.test(tex)) return tex;
  return tex
    .split(/(\\text\{[^{}]*\})/)
    .map((part) =>
      part.startsWith('\\text{')
        ? part
        : part.replace(/[\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)*/g, (w) => `\\text{${w}}`)
    )
    .join('');
}

/** "$50 and 10$" is money, "$x+1$" is math. */
function isDollarMath(body: string): boolean {
  if (/\\[a-zA-Z]/.test(body)) return true;
  if (ARABIC.test(body)) return false;
  return /[\^_=+×÷√≤≥≠±<>/*|-]/.test(body) || /^[A-Za-z]\w{0,2}$/.test(body) || /^-?\d+(?:\.\d+)?$/.test(body);
}

interface Token { text: string; space: boolean; arabic: boolean }

/** Splits on spaces and on Arabic/Latin changes, never inside { }. */
function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let cur = '';
  let kind = '';
  let depth = 0;
  const flush = () => {
    if (cur) tokens.push({ text: cur, space: kind === 'space', arabic: kind === 'arabic' });
    cur = '';
  };
  for (const ch of text) {
    const k = depth > 0 ? kind : /\s/.test(ch) ? 'space' : ARABIC.test(ch) ? 'arabic' : 'other';
    if (k !== kind) flush();
    kind = k;
    cur += ch;
    if (k === 'other') {
      if (ch === '{') depth++;
      else if (ch === '}' && depth > 0) depth--;
    }
  }
  flush();
  return tokens;
}

/** True for tokens that can be part of an equation, false for ordinary words. */
function isMathToken(t: Token): boolean {
  if (t.space || t.arabic) return false;
  const bare = t.text.replace(/\{[^]*\}/g, '').replace(/\\[a-zA-Z]+/g, '');
  if (/^[A-Za-z]{2,}[.,:;?!]*$/.test(bare)) return FUNCTIONS.has(bare);
  return (bare.match(/[A-Za-z]{3,}/g) || []).every((w) => FUNCTIONS.has(w));
}

/** Finds undelimited math in plain text. Linear in the length of the text. */
function splitBare(text: string): MathSegment[] {
  if (!OPERATOR.test(text) && !/\\[a-zA-Z]/.test(text)) return [{ type: 'text', value: text }];
  const tokens = tokenize(text);
  const out: MathSegment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (last?.type === 'text') last.value += value;
    else out.push({ type: 'text', value });
  };

  let i = 0;
  while (i < tokens.length) {
    if (!isMathToken(tokens[i])) {
      pushText(tokens[i].text);
      i++;
      continue;
    }
    let end = i;
    let j = i;
    while (j < tokens.length && (tokens[j].space || isMathToken(tokens[j]))) {
      if (!tokens[j].space) end = j;
      j++;
    }
    let run = tokens.slice(i, end + 1).map((t) => t.text).join('');
    let next = end + 1;
    const tail = /[.,:;?!]+$/.exec(run)?.[0] ?? '';
    const body = tail ? run.slice(0, -tail.length) : run;

    if (/\\[a-zA-Z]/.test(body) || /[A-Za-z0-9)]\^[({A-Za-z0-9+-]/.test(body)) {
      out.push({ type: 'math', value: toTex(body), raw: body, display: false });
      pushText(tail);
    } else {
      // "3 + 5 = ؟" keeps its question mark on the correct side.
      const rest = tokens.slice(next);
      const markAt = rest.findIndex((t) => !t.space);
      if (/=\s*$/.test(run) && markAt >= 0 && rest[markAt].text === '؟') {
        run += rest.slice(0, markAt + 1).map((t) => t.text).join('');
        next += markAt + 1;
      }
      const complete = /^[\w(√∛∑∫∏±-]/.test(run) && /[\w)²³¹⁰-⁹π∞°؟?]$/.test(run.replace(/[.,:;!]+$/, ''));
      if (OPERATOR.test(run) && /[A-Za-z0-9]/.test(run) && complete) out.push({ type: 'ltr', value: run });
      else pushText(run);
    }
    i = next;
  }
  return out;
}

export function parseMathText(text: string): MathSegment[] {
  if (!text) return [];
  const out: MathSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(DELIMITED)) {
    const at = m.index ?? 0;
    const inline = m[3] ?? m[4];
    if (m[4] !== undefined && !isDollarMath(m[4])) continue;
    if (at > last) out.push(...splitBare(text.slice(last, at)));
    const body = m[1] ?? m[2] ?? inline ?? '';
    out.push({ type: 'math', value: wrapArabic(plainMathLetters(body).trim()), raw: m[0], display: inline === undefined });
    last = at + m[0].length;
  }
  if (last < text.length) out.push(...splitBare(text.slice(last)));
  return out;
}

export function hasMath(text: string): boolean {
  return parseMathText(text).some((s) => s.type === 'math');
}

/** Rough on-screen length, so a short fraction is not treated as a long sentence. */
export function visibleLength(text: string): number {
  return parseMathText(text).reduce(
    (n, s) => n + (s.type === 'math' ? s.value.replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}^_\s]/g, '').length : s.value.length),
    0
  );
}
