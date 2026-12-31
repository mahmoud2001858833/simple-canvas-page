// Pasting an equation from Word or a web page normally drops it or brings a picture.
// This reads the real equation that travels with it and returns question text with $LaTeX$.

import { plainMathLetters } from './mathText';
import { findOMath, ommlToTex } from './ommlToTex';

const oneLine = (s: string) => plainMathLetters(s).replace(/\s+/g, ' ').trim();

/** Text to insert, or null when the browser's normal paste is already right. */
export function clipboardToMathText(html: string, text: string): string | null {
  if (html && /<m:omath/i.test(html)) {
    const cleaned = html
      .replace(/<!\[if !msEquation\]>[\s\S]*?<!\[endif\]>/gi, '')
      .replace(/<!--\[if gte msEquation[^\]]*\]>([\s\S]*?)<!\[endif\]-->/gi, '$1')
      .replace(/<!--[\s\S]*?-->/g, '')
      // Self-closing tags do not exist in HTML; without this they would swallow what follows.
      .replace(/<(m:[a-z]+)((?:\s[^<>]*?)?)\/>/gi, '<$1$2></$1>');
    const doc = new DOMParser().parseFromString(cleaned, 'text/html');
    doc.querySelectorAll('style,script,title,img').forEach((n) => n.remove());
    for (const eq of findOMath(doc)) eq.replaceWith(` $${ommlToTex(eq)}$ `);
    const out = oneLine(doc.body.textContent || '');
    return out && out !== '$$' ? out : null;
  }
  if (html && /<annotation[^>]*application\/x-tex/i.test(html)) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('style,script').forEach((n) => n.remove());
    doc.querySelectorAll('annotation[encoding="application/x-tex"]').forEach((a) => {
      const tex = (a.textContent || '').trim();
      (a.closest('.katex, mjx-container, .mwe-math-element') ?? a.closest('math') ?? a).replaceWith(` $${tex}$ `);
    });
    return oneLine(doc.body.textContent || '') || null;
  }
  const plain = plainMathLetters(text);
  return plain !== text ? oneLine(plain) : null;
}
