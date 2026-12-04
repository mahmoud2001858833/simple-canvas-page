import { describe, expect, it } from 'vitest';
import { parseCsv, resolveAnswer, rowsToQuestions } from './quizSpreadsheet';

describe('rowsToQuestions', () => {
  it('reads an Arabic header sheet with numeric, letter and text answers', () => {
    const r = rowsToQuestions([
      ['السؤال', 'الخيار 1', 'الخيار 2', 'الخيار 3', 'الخيار 4', 'الإجابة الصحيحة'],
      ['ما هو العدد الذري للكربون؟', 4, 6, 8, 12, 2],
      ['أي من التالي غاز نبيل؟', 'الأكسجين', 'النيتروجين', 'الأرغون', 'الهيدروجين', 'ج'],
      ['عاصمة الأردن؟', 'إربد', 'عمّان', '', '', 'عمّان'],
    ]);
    expect(r.problems).toEqual([]);
    expect(r.questions).toHaveLength(3);
    expect(r.questions[0].question_ar).toBe('ما هو العدد الذري للكربون؟');
    expect(r.questions[0].options.map((o) => o.is_correct)).toEqual([false, true, false, false]);
    expect(r.questions[1].options[2]).toEqual({ text: '', text_ar: 'الأرغون', is_correct: true });
    expect(r.questions[2].options).toHaveLength(2);
    expect(r.questions[2].options[1].is_correct).toBe(true);
  });

  it('reads English headers, letters and a second-language column', () => {
    const r = rowsToQuestions([
      ['Question EN', 'Question', 'A', 'B', 'C', 'Answer'],
      ['Symbol of sodium?', 'رمز الصوديوم؟', 'S', 'Na', 'So', 'b'],
    ]);
    expect(r.questions[0].question).toBe('Symbol of sodium?');
    expect(r.questions[0].question_ar).toBe('رمز الصوديوم؟');
    expect(r.questions[0].options[1]).toEqual({ text: 'Na', text_ar: '', is_correct: true });
  });

  it('accepts a star on the correct option and sheets without headers', () => {
    const starred = rowsToQuestions([['2+2؟', '3', '*4', '5']]);
    expect(starred.questions[0].options.map((o) => o.is_correct)).toEqual([false, true, false]);
    const noHeader = rowsToQuestions([['5×3؟', '8', '15', '53', '2']]);
    expect(noHeader.questions[0].options).toHaveLength(3);
    expect(noHeader.questions[0].options[1].is_correct).toBe(true);
  });

  it('reports rows that need attention instead of guessing silently', () => {
    const r = rowsToQuestions([
      ['السؤال', 'الخيار 1', 'الخيار 2', 'الإجابة'],
      ['بدون إجابة', 'أ', 'ب', ''],
      ['خيار واحد', 'فقط', '', '1'],
      ['', 'يتيم', 'خيار', '1'],
      ['إجابة خاطئة', 'نعم', 'لا', 'ربما'],
    ]);
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0].options[0].is_correct).toBe(true);
    expect(r.problems.map((p) => p.row)).toEqual([2, 3, 4, 5]);
  });

  it('handles empty input', () => {
    expect(rowsToQuestions([]).questions).toEqual([]);
    expect(rowsToQuestions([[null, '']]).problems[0].message).toBe('الملف فارغ');
  });
});

describe('resolveAnswer', () => {
  it('maps numbers, Latin and Arabic letters, and text', () => {
    const opts = ['x', 'y', 'z'];
    expect(resolveAnswer('3', opts)).toBe(2);
    expect(resolveAnswer('C)', opts)).toBe(2);
    expect(resolveAnswer('ب', opts)).toBe(1);
    expect(resolveAnswer('أ', opts)).toBe(0);
    expect(resolveAnswer(' Y ', opts)).toBe(1);
    expect(resolveAnswer('4', opts)).toBeNull();
  });
});

describe('parseCsv', () => {
  it('parses quotes, BOM, CRLF and semicolons', () => {
    expect(parseCsv('﻿a,"b, c","d ""q"""\r\n1,2,3')).toEqual([['a', 'b, c', 'd "q"'], ['1', '2', '3']]);
    expect(parseCsv('a;b;c\n1;2;3\n')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
});
