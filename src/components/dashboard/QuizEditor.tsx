import { useRef, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Trash2, Loader2, Save, FileSpreadsheet, Download, AlertTriangle } from 'lucide-react';
import { readQuizFile, rowsToQuestions, quizTemplateCsv, type ImportProblem } from '@/lib/quizSpreadsheet';
import { toast } from 'sonner';

interface QuizEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chapterId: string;
  courseId: string;
  onSuccess: () => void;
  initialMode?: 'manual' | 'excel';
}

interface QuestionDraft {
  question: string;
  question_ar: string;
  options: { text: string; text_ar: string; is_correct: boolean }[];
}

export const QuizEditor = ({ open, onOpenChange, chapterId, courseId, onSuccess, initialMode = 'manual' }: QuizEditorProps) => {
  const { language } = useLanguage();
  const isRTL = language === 'ar';
  const [entryMode, setEntryMode] = useState<'manual' | 'excel'>(initialMode);
  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProblems, setImportProblems] = useState<ImportProblem[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { question: '', question_ar: '', options: [
      { text: '', text_ar: '', is_correct: true },
      { text: '', text_ar: '', is_correct: false },
    ]},
  ]);

  const t = isRTL ? {
    title: 'إنشاء كويز إلكتروني',
    quizTitleEn: 'عنوان الكويز (إنجليزي)',
    quizTitleAr: 'عنوان الكويز (عربي)',
    questionEn: 'السؤال (إنجليزي)',
    questionAr: 'السؤال (عربي)',
    optionEn: 'الخيار (إنجليزي)',
    optionAr: 'الخيار (عربي)',
    correct: 'صحيح',
    addOption: 'إضافة خيار',
    addQuestion: 'إضافة سؤال',
    save: 'حفظ الكويز',
    cancel: 'إلغاء',
    saving: 'جاري الحفظ...',
    success: 'تم إنشاء الكويز بنجاح',
    error: 'حدث خطأ',
    questionNum: 'السؤال',
  } : {
    title: 'Create Interactive Quiz',
    quizTitleEn: 'Quiz Title (English)',
    quizTitleAr: 'Quiz Title (Arabic)',
    questionEn: 'Question (English)',
    questionAr: 'Question (Arabic)',
    optionEn: 'Option (English)',
    optionAr: 'Option (Arabic)',
    correct: 'Correct',
    addOption: 'Add Option',
    addQuestion: 'Add Question',
    save: 'Save Quiz',
    cancel: 'Cancel',
    saving: 'Saving...',
    success: 'Quiz created successfully',
    error: 'Error creating quiz',
    questionNum: 'Question',
  };

  const addQuestion = () => {
    setQuestions([...questions, {
      question: '', question_ar: '',
      options: [
        { text: '', text_ar: '', is_correct: true },
        { text: '', text_ar: '', is_correct: false },
      ],
    }]);
  };

  const removeQuestion = (qi: number) => {
    if (questions.length <= 1) return;
    setQuestions(questions.filter((_, i) => i !== qi));
  };

  const updateQuestion = (qi: number, field: string, value: string) => {
    const updated = [...questions];
    (updated[qi] as any)[field] = value;
    setQuestions(updated);
  };

  const addOption = (qi: number) => {
    const updated = [...questions];
    updated[qi].options.push({ text: '', text_ar: '', is_correct: false });
    setQuestions(updated);
  };

  const removeOption = (qi: number, oi: number) => {
    if (questions[qi].options.length <= 2) return;
    const updated = [...questions];
    updated[qi].options = updated[qi].options.filter((_, i) => i !== oi);
    setQuestions(updated);
  };

  const updateOption = (qi: number, oi: number, field: string, value: any) => {
    const updated = [...questions];
    if (field === 'is_correct' && value === true) {
      // Uncheck others
      updated[qi].options.forEach((o, i) => { o.is_correct = i === oi; });
    } else {
      (updated[qi].options[oi] as any)[field] = value;
    }
    setQuestions(updated);
  };

  const isBlank = (q: QuestionDraft) =>
    !q.question.trim() && !q.question_ar.trim() && q.options.every((o) => !o.text.trim() && !o.text_ar.trim());

  const handleImport = async (file?: File | null) => {
    if (!file) return;
    setImporting(true);
    try {
      const rows = await readQuizFile(file);
      const { questions: imported, problems } = rowsToQuestions(rows);
      setImportProblems(problems);
      if (!imported.length) {
        toast.error(isRTL ? 'لم نجد أسئلة في الملف. حمّل النموذج وتأكد من ترتيب الأعمدة.' : 'No questions found. Download the template and check the columns.');
        return;
      }
      setQuestions((prev) => [...prev.filter((q) => !isBlank(q)), ...imported]);
      const base = file.name.replace(/\.[^.]+$/, '');
      if (!title.trim() && !titleAr.trim()) {
        if (/[\u0600-\u06FF]/.test(base)) setTitleAr(base); else setTitle(base);
      }
      toast.success(isRTL
        ? `تم تحويل ${imported.length} سؤال إلى أسئلة إلكترونية${problems.length ? ` (${problems.length} ملاحظة للمراجعة)` : ''}. راجعها ثم احفظ.`
        : `Imported ${imported.length} questions${problems.length ? ` (${problems.length} to review)` : ''}. Review, then save.`);
    } catch (e) {
      toast.error((e as Error).message || (isRTL ? 'تعذّر قراءة الملف' : 'Could not read the file'));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(quizTemplateCsv());
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quiz-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Create quiz
      const { data: quiz, error: quizErr } = await supabase.from('quizzes' as any).insert({
        chapter_id: chapterId,
        course_id: courseId,
        title: title.trim() || titleAr.trim() || 'Exam',
        title_ar: titleAr.trim() || title.trim() || 'امتحان إلكتروني',
        quiz_type: 'interactive',
        sort_order: 0,
      }).select().single();
      if (quizErr) throw quizErr;

      // Create all questions in one request, then all their options in one request.
      const filled = questions.filter((q) => !isBlank(q));
      if (!filled.length) throw new Error(isRTL ? 'أضف سؤالاً واحداً على الأقل' : 'Add at least one question');
      const { data: qRows, error: qErr } = await supabase.from('quiz_questions' as any).insert(
        filled.map((q, qi) => ({
          quiz_id: (quiz as any).id,
          question: q.question.trim(),
          question_ar: q.question_ar.trim(),
          sort_order: qi,
        })),
      ).select('id, sort_order');
      if (qErr) throw qErr;
      const idByOrder = new Map(((qRows as any[]) || []).map((r) => [r.sort_order, r.id]));
      const optionsToInsert = filled.flatMap((q, qi) =>
        q.options
          .filter((o) => o.text.trim() || o.text_ar.trim())
          .map((opt, oi) => ({
            question_id: idByOrder.get(qi),
            option_text: opt.text.trim(),
            option_text_ar: opt.text_ar.trim(),
            is_correct: opt.is_correct,
            sort_order: oi,
          })),
      );
      for (let i = 0; i < optionsToInsert.length; i += 500) {
        const { error: optErr } = await supabase.from('quiz_options' as any).insert(optionsToInsert.slice(i, i + 500));
        if (optErr) throw optErr;
      }

      toast.success(t.success);
      onOpenChange(false);
      onSuccess();
      // Reset
      setTitle('');
      setTitleAr('');
      setImportProblems([]);
      setQuestions([{ question: '', question_ar: '', options: [
        { text: '', text_ar: '', is_correct: true },
        { text: '', text_ar: '', is_correct: false },
      ]}]);
    } catch (err) {
      console.error(err);
      toast.error((err as Error)?.message ? `${t.error}: ${(err as Error).message}` : t.error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          {/* Clear Entry Method Toggle: Manual vs Excel */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted">
            <Button
              type="button"
              variant={entryMode === 'manual' ? 'default' : 'ghost'}
              size="sm"
              className="gap-2 font-bold"
              onClick={() => setEntryMode('manual')}
            >
              <Plus className="w-4 h-4" />
              {isRTL ? 'إضافة يدوية' : 'Manual Entry'}
            </Button>
            <Button
              type="button"
              variant={entryMode === 'excel' ? 'default' : 'ghost'}
              size="sm"
              className="gap-2 font-bold"
              onClick={() => setEntryMode('excel')}
            >
              <FileSpreadsheet className="w-4 h-4" />
              {isRTL ? 'استيراد من ملف Excel' : 'Import from Excel'}
            </Button>
          </div>

          {/* Import from Excel */}
          <div className={`rounded-lg border border-dashed p-4 transition-all ${entryMode === 'excel' ? 'border-primary bg-primary/10 ring-2 ring-primary/20' : 'border-primary/40 bg-primary/5'}`}>
            <div className="flex flex-wrap items-center gap-3">
              <FileSpreadsheet className="h-8 w-8 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{isRTL ? 'استيراد الأسئلة من ملف Excel' : 'Import questions from Excel'}</p>
                <p className="text-xs text-muted-foreground">
                  {isRTL
                    ? 'الأعمدة: السؤال، الخيار 1، الخيار 2، ... ، الإجابة الصحيحة (رقم الخيار أو حرفه أو نصه).'
                    : 'Columns: Question, Option 1, Option 2, ..., Correct answer (number, letter or text).'}
                </p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="hidden"
                onChange={(e) => handleImport(e.target.files?.[0])}
              />
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={downloadTemplate}>
                  <Download className="me-1.5 h-4 w-4" />
                  {isRTL ? 'نموذج جاهز' : 'Template'}
                </Button>
                <Button type="button" size="sm" disabled={importing} onClick={() => fileRef.current?.click()}>
                  {importing ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="me-1.5 h-4 w-4" />}
                  {isRTL ? 'رفع ملف Excel' : 'Upload Excel'}
                </Button>
              </div>
            </div>
            {importProblems.length > 0 && (
              <div className="mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <p className="mb-1 flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  {isRTL ? 'راجع هذه الصفوف من الملف:' : 'Review these rows:'}
                </p>
                <ul className="max-h-28 space-y-0.5 overflow-y-auto">
                  {importProblems.map((p, i) => (
                    <li key={i}>{p.row ? (isRTL ? `صف ${p.row}: ` : `Row ${p.row}: `) : ''}{p.message}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Quiz Title */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t.quizTitleEn}</Label>
              <Input value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t.quizTitleAr}</Label>
              <Input value={titleAr} onChange={e => setTitleAr(e.target.value)} dir="rtl" />
            </div>
          </div>

          {/* Questions */}
          {questions.length > 1 && (
            <p className="text-sm text-muted-foreground">
              {isRTL ? `عدد الأسئلة: ${questions.length}` : `${questions.length} questions`}
            </p>
          )}
          {questions.map((q, qi) => (
            <div key={qi} className="border rounded-lg p-4 space-y-3 bg-muted/30">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">{t.questionNum} {qi + 1}</h4>
                {questions.length > 1 && (
                  <Button variant="ghost" size="icon" className="text-destructive" onClick={() => removeQuestion(qi)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">{t.questionEn}</Label>
                  <Input value={q.question} onChange={e => updateQuestion(qi, 'question', e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t.questionAr}</Label>
                  <Input value={q.question_ar} onChange={e => updateQuestion(qi, 'question_ar', e.target.value)} dir="rtl" />
                </div>
              </div>

              {/* Options */}
              <div className="space-y-2 ms-4">
                {q.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <Checkbox
                      checked={opt.is_correct}
                      onCheckedChange={(checked) => updateOption(qi, oi, 'is_correct', checked)}
                    />
                    <Input
                      className="flex-1 h-8 text-sm"
                      placeholder={isRTL ? t.optionAr : t.optionEn}
                      value={isRTL ? opt.text_ar : opt.text}
                      onChange={e => updateOption(qi, oi, isRTL ? 'text_ar' : 'text', e.target.value)}
                    />
                    <Input
                      className="flex-1 h-8 text-sm"
                      placeholder={isRTL ? t.optionEn : t.optionAr}
                      value={isRTL ? opt.text : opt.text_ar}
                      onChange={e => updateOption(qi, oi, isRTL ? 'text' : 'text_ar', e.target.value)}
                      dir={isRTL ? 'ltr' : 'rtl'}
                    />
                    {q.options.length > 2 && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => removeOption(qi, oi)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                ))}
                {q.options.length < 6 && (
                  <Button variant="ghost" size="sm" onClick={() => addOption(qi)}>
                    <Plus className="w-3 h-3 me-1" />{t.addOption}
                  </Button>
                )}
              </div>
            </div>
          ))}

          <Button variant="outline" onClick={addQuestion} className="w-full">
            <Plus className="w-4 h-4 me-2" />{t.addQuestion}
          </Button>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>{t.cancel}</Button>
            <Button onClick={handleSave} disabled={saving} className="btn-gold">
              {saving ? <><Loader2 className="w-4 h-4 me-2 animate-spin" />{t.saving}</> : <><Save className="w-4 h-4 me-2" />{t.save}</>}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
