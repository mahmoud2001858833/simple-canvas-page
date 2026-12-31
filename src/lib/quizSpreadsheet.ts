// Turns an Excel/CSV sheet of multiple-choice questions into quiz drafts.
//
// Expected sheet (first row = headers, Arabic or English, any order):
//   السؤال | الخيار 1 | الخيار 2 | الخيار 3 | الخيار 4 | الإجابة الصحيحة
// Optional columns: "السؤال بالإنجليزي" (or Question EN) for a second language.
// The correct answer can be the option number (2), its letter (B / ب), or its exact text.
// An option starting with "*" is also taken as the correct one.
// Without a header row: column A is the question, the last column the answer, the rest options.

import type { SheetMath } from './xlsxMath';

export interface ImportedOption { text: string; text_ar: string; is_correct: boolean }
export interface ImportedQuestion { question: string; question_ar: string; options: ImportedOption[] }
export interface ImportProblem { row: number; message: string }
export interface ImportResult { questions: ImportedQuestion[]; problems: ImportProblem[] }

type Cell = string | number | boolean | Date | null | undefined;

const MAX_OPTIONS = 6;
const MAX_QUESTIONS = 300;
const ARABIC = /[؀-ۿ]/;
const AR_LETTER_ALIASES: Record<string, number> = { 'ا': 0, 'أ': 0, 'إ': 0, 'آ': 0, 'ب': 1, 'ج': 2, 'د': 3, 'ه': 4, 'هـ': 4, 'و': 5 };

const norm = (v: Cell) => String(v ?? '').replace(/\s+/g, ' ').trim();
const key = (v: Cell) =>
  norm(v).toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\u0640/g, '').replace(/[\s_\-:.()]/g, '');

const QUESTION_KEYS = ['question', 'questionar', 'questionarabic', 'q', 'السوال', 'سوال', 'السوالبالعربي', 'نصالسوال'];
const QUESTION_EN_KEYS = ['questionen', 'questionenglish', 'السوالبالانجليزي', 'السوالبالانكليزي', 'السوالانجليزي'];
const ANSWER_KEYS = ['answer', 'correct', 'correctanswer', 'key', 'الاجابه', 'الاجابهالصحيحه', 'الصحيح', 'الجواب', 'الجوابالصحيح', 'رمزالاجابه'];

/** Index (0-based) of an option header like "الخيار 2", "Option B", "C", "ج". */
function optionHeaderIndex(raw: Cell): number | null {
  const k = key(raw);
  const m = k.match(/^(?:option|choice|answer|الخيار|خيار|اختيار|الاختيار|البديل)?([1-6]|[a-f]|[اابجدهو])$/);
  if (!m) return null;
  const t = m[1];
  if (/^[1-6]$/.test(t)) return Number(t) - 1;
  if (/^[a-f]$/.test(t)) return t.charCodeAt(0) - 97;
  return AR_LETTER_ALIASES[t] ?? null;
}

/** Which option an answer cell points to, given the options of that row. */
export function resolveAnswer(answer: Cell, options: string[]): number | null {
  const a = norm(answer);
  if (!a) return null;
  if (/^[1-6]$/.test(a)) {
    const i = Number(a) - 1;
    return i < options.length ? i : null;
  }
  const letter = a.replace(/[)\].]/g, '').trim();
  if (/^[a-f]$/i.test(letter)) {
    const i = letter.toLowerCase().charCodeAt(0) - 97;
    return i < options.length ? i : null;
  }
  if (letter in AR_LETTER_ALIASES) {
    const i = AR_LETTER_ALIASES[letter];
    return i < options.length ? i : null;
  }
  // Exact match first: the loose one ignores signs, so "-1" would otherwise match "1".
  const exact = options.findIndex((o) => norm(o) === a);
  if (exact >= 0) return exact;
  const loose = /[\d$\\^=+−-]/.test(a)
    ? (v: string) => norm(v).toLowerCase().replace(/\s/g, '').replace(/−/g, '-')
    : key;
  const byText = options.findIndex((o) => loose(o) === loose(a));
  return byText >= 0 ? byText : null;
}

function splitLang(text: string): { en: string; ar: string } {
  return ARABIC.test(text) ? { en: '', ar: text } : { en: text, ar: '' };
}

/** Converts sheet rows (first row may be headers) to questions plus a list of rows that need attention. */
export function rowsToQuestions(rows: Cell[][]): ImportResult {
  const problems: ImportProblem[] = [];
  const questions: ImportedQuestion[] = [];
  const nonEmpty = rows.filter((r) => r && r.some((c) => norm(c)));
  if (!nonEmpty.length) return { questions, problems: [{ row: 0, message: 'الملف فارغ' }] };

  // Detect headers
  const header = nonEmpty[0];
  let qCol = -1;
  let qEnCol = -1;
  let aCol = -1;
  const optCols: { col: number; idx: number }[] = [];
  header.forEach((h, col) => {
    const k = key(h);
    if (QUESTION_EN_KEYS.includes(k)) qEnCol = col;
    else if (QUESTION_KEYS.includes(k)) qCol = col;
    else if (ANSWER_KEYS.includes(k)) aCol = col;
    else {
      const idx = optionHeaderIndex(h);
      if (idx !== null) optCols.push({ col, idx });
    }
  });
  const hasHeader = (qCol >= 0 || qEnCol >= 0) && optCols.length >= 2;

  let body = nonEmpty;
  let firstRowNumber = rows.indexOf(nonEmpty[0]) + 1;
  if (hasHeader) {
    body = nonEmpty.slice(1);
    firstRowNumber += 1;
    optCols.sort((a, b) => a.idx - b.idx);
    if (qCol < 0) {
      qCol = qEnCol;
      qEnCol = -1;
    }
  }

  body.forEach((row, i) => {
    const rowNumber = rows.indexOf(row) + 1 || firstRowNumber + i;
    if (questions.length >= MAX_QUESTIONS) {
      if (questions.length === MAX_QUESTIONS && i === MAX_QUESTIONS) problems.push({ row: rowNumber, message: `الحد الأقصى ${MAX_QUESTIONS} سؤال؛ تم تجاهل الباقي` });
      return;
    }
    let qText: string;
    let qEn = '';
    let opts: string[];
    let answerCell: Cell = null;

    if (hasHeader) {
      qText = norm(row[qCol]);
      if (qEnCol >= 0) qEn = norm(row[qEnCol]);
      opts = optCols.map(({ col }) => norm(row[col]));
      if (aCol >= 0) answerCell = row[aCol];
    } else {
      const cells = row.map(norm);
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      qText = cells[0] || '';
      const rest = cells.slice(1);
      // The last cell is the answer when it looks like one (number/letter) or repeats an option.
      const last = rest[rest.length - 1];
      if (rest.length >= 3 && last !== undefined && resolveAnswer(last, rest.slice(0, -1)) !== null) {
        answerCell = last;
        opts = rest.slice(0, -1);
      } else {
        opts = rest;
      }
    }

    if (!qText && !qEn) {
      if (opts.some(Boolean)) problems.push({ row: rowNumber, message: 'صف بدون نص سؤال' });
      return;
    }

    // "*" marks the correct option inline
    let starred = -1;
    const cleaned: string[] = [];
    opts.forEach((o) => {
      if (!o) return;
      if (o.startsWith('*')) {
        starred = cleaned.length;
        cleaned.push(o.slice(1).trim());
      } else {
        cleaned.push(o);
      }
    });
    const options = cleaned.slice(0, MAX_OPTIONS);
    if (cleaned.length > MAX_OPTIONS) problems.push({ row: rowNumber, message: `أكثر من ${MAX_OPTIONS} خيارات؛ أخذنا أول ${MAX_OPTIONS}` });
    if (options.length < 2) {
      problems.push({ row: rowNumber, message: 'السؤال يحتاج خيارين على الأقل' });
      return;
    }

    let correct = answerCell !== null && norm(answerCell) ? resolveAnswer(answerCell, options) : null;
    // Answer given as text of the original (non-compacted) option list
    if (correct === null && answerCell !== null && norm(answerCell)) {
      problems.push({ row: rowNumber, message: `الإجابة "${norm(answerCell)}" لا تطابق أي خيار؛ اخترنا الأول، راجعه` });
    }
    if (correct === null && starred >= 0 && starred < options.length) correct = starred;
    if (correct === null) {
      if (!(answerCell !== null && norm(answerCell))) problems.push({ row: rowNumber, message: 'لا توجد إجابة صحيحة؛ اخترنا الخيار الأول، راجعه' });
      correct = 0;
    }

    const q = splitLang(qText);
    questions.push({
      question: qEn || q.en,
      question_ar: q.ar,
      options: options.map((o, oi) => {
        const l = splitLang(o);
        return { text: l.en, text_ar: l.ar, is_correct: oi === correct };
      }),
    });
  });

  if (!questions.length && !problems.length) problems.push({ row: 0, message: 'لم نجد أسئلة في الملف' });
  return { questions, problems };
}

/** Minimal CSV parser (quotes, commas or semicolons, CRLF). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Puts equations into their cells and turns fractions Excel stored as dates back into text. */
export function mergeSheetMath(rows: Cell[][], math: SheetMath): { rows: Cell[][]; problems: ImportProblem[] } {
  const problems: ImportProblem[] = [];
  const out = rows.map((row, i) =>
    (row || []).map((c) => {
      if (!(c instanceof Date)) return c;
      const text = `${c.getUTCMonth() + 1}/${c.getUTCDate()}`;
      problems.push({ row: i + 1, message: `Excel حوّل كسراً إلى تاريخ؛ كتبناه ${text}، راجعه (اجعل تنسيق الخلية "نص")` });
      return text;
    })
  );
  for (const { row, col, tex } of math.equations) {
    while (out.length <= row) out.push([]);
    while (out[row].length <= col) out[row].push(null);
    out[row][col] = `${norm(out[row][col])} $${tex}$`.trim();
  }
  for (const row of math.pictureRows) {
    problems.push({ row: row + 1, message: 'في هذا الصف صورة ولا يمكن استيرادها؛ اكتب المعادلة من أزرار الرموز' });
  }
  return { rows: out, problems };
}

/** Reads an .xlsx or .csv file (first sheet) into rows, plus rows that need attention. */
export async function readQuizFile(file: File): Promise<{ rows: Cell[][]; problems: ImportProblem[] }> {
  const name = file.name.toLowerCase();
  if (file.size > 5 * 1024 * 1024) throw new Error('حجم الملف أكبر من 5 ميغابايت');
  if (name.endsWith('.csv')) return { rows: parseCsv(await file.text()), problems: [] };
  if (name.endsWith('.xls')) throw new Error('صيغة .xls القديمة غير مدعومة؛ احفظ الملف بصيغة .xlsx من Excel');
  if (!name.endsWith('.xlsx')) throw new Error('ارفع ملف Excel بصيغة .xlsx أو ملف .csv');
  const [{ readSheet }, { readSheetMath }] = await Promise.all([import('read-excel-file/browser'), import('./xlsxMath')]);
  const [rows, math] = await Promise.all([
    readSheet(file) as Promise<Cell[][]>,
    // The questions still import without their equations if the drawing cannot be read.
    readSheetMath(file).catch((e): SheetMath => {
      console.warn('Could not read equations from the sheet', e);
      return { equations: [], pictureRows: [] };
    }),
  ]);
  return mergeSheetMath(rows, math);
}

/** A ready-to-fill CSV template (opens in Excel with Arabic intact thanks to the BOM). */
export function quizTemplateCsv(): Blob {
  const rows = [
    ['السؤال', 'الخيار 1', 'الخيار 2', 'الخيار 3', 'الخيار 4', 'الإجابة الصحيحة'],
    ['ما هو العدد الذري للكربون؟', '4', '6', '8', '12', '2'],
    ['أي من التالي غاز نبيل؟', 'الأكسجين', 'النيتروجين', 'الأرغون', 'الهيدروجين', 'ج'],
    ['What is the chemical symbol of sodium?', 'S', 'Na', 'So', 'N', 'B'],
    ['ما ناتج $\\frac{1}{2}+\\frac{1}{4}$ ؟', '$\\frac{3}{4}$', '$\\frac{2}{6}$', '$\\frac{1}{8}$', '1', 'أ'],
  ];
  const csv = rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
  return new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
}

