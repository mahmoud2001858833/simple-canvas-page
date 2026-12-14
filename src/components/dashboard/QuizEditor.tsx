import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Plus,
  Trash2,
  Loader2,
  Save,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  Check,
  Languages,
  Wand2,
} from 'lucide-react';
import { readQuizFile, rowsToQuestions, quizTemplateCsv, type ImportProblem } from '@/lib/quizSpreadsheet';
import { toast } from 'sonner';

interface QuizEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chapterId: string;
  courseId: string;
  onSuccess: () => void;
  initialMode?: 'manual' | 'excel';
  /** When provided, opens the editor in Edit mode for this existing exam */
  quizId?: string | null;
}

interface OptionDraft {
  id?: string;
  text: string;
  text_ar: string;
  is_correct: boolean;
}

interface QuestionDraft {
  id?: string;
  question: string;
  question_ar: string;
  options: OptionDraft[];
}

const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const ENGLISH_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function createDefaultQuestion(): QuestionDraft {
  return {
    question: '',
    question_ar: '',
    options: [
      { text: '', text_ar: '', is_correct: true },
      { text: '', text_ar: '', is_correct: false },
      { text: '', text_ar: '', is_correct: false },
      { text: '', text_ar: '', is_correct: false },
    ],
  };
}

export const QuizEditor = ({
  open,
  onOpenChange,
  chapterId,
  courseId,
  onSuccess,
  initialMode = 'manual',
  quizId = null,
}: QuizEditorProps) => {
  const { language, dir } = useLanguage();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  const letters = isRTL ? ARABIC_LETTERS : ENGLISH_LETTERS;

  const isEditMode = Boolean(quizId);

  const [entryMode, setEntryMode] = useState<'manual' | 'excel'>(initialMode);
  const [bilingualMode, setBilingualMode] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProblems, setImportProblems] = useState<ImportProblem[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const [questions, setQuestions] = useState<QuestionDraft[]>([createDefaultQuestion()]);
  const [originalQuestionIds, setOriginalQuestionIds] = useState<string[]>([]);
  const [originalOptionIdsByQuestion, setOriginalOptionIdsByQuestion] = useState<Record<string, string[]>>({});

  // Load existing exam when opening in edit mode, or reset cleanly for new exam
  useEffect(() => {
    if (!open) return;
    setEntryMode(initialMode);
    setImportProblems([]);

    if (!quizId) {
      setTitle('');
      setTitleAr('');
      setBilingualMode(false);
      setQuestions([createDefaultQuestion()]);
      setOriginalQuestionIds([]);
      setOriginalOptionIdsByQuestion({});
      return;
    }

    let cancelled = false;
    const loadExisting = async () => {
      setLoadingExisting(true);
      try {
        const [{ data: quizRow, error: quizErr }, { data: qRows, error: qErr }] = await Promise.all([
          supabase.from('quizzes' as any).select('*').eq('id', quizId).single(),
          supabase
            .from('quiz_questions' as any)
            .select('id, question, question_ar, sort_order, quiz_options(id, option_text, option_text_ar, is_correct, sort_order)')
            .eq('quiz_id', quizId)
            .order('sort_order', { ascending: true }),
        ]);

        if (quizErr) throw quizErr;
        if (qErr) throw qErr;
        if (cancelled) return;

        const qObj = quizRow as any;
        setTitle(qObj?.title || '');
        setTitleAr(qObj?.title_ar || '');

        const loadedQuestions: QuestionDraft[] = ((qRows as any[]) || []).map((q) => {
          const sortedOpts = [...(q.quiz_options || [])]
            .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
            .map((o: any) => ({
              id: o.id,
              text: o.option_text || '',
              text_ar: o.option_text_ar || '',
              is_correct: Boolean(o.is_correct),
            }));
          return {
            id: q.id,
            question: q.question || '',
            question_ar: q.question_ar || '',
            options: sortedOpts.length >= 2 ? sortedOpts : createDefaultQuestion().options,
          };
        });

        // Detect if existing quiz used distinct Arabic & English values in any option/question
        const hasDistinctBilingual = loadedQuestions.some(
          (q) =>
            (q.question.trim() && q.question_ar.trim() && q.question.trim() !== q.question_ar.trim()) ||
            q.options.some(
              (o) => o.text.trim() && o.text_ar.trim() && o.text.trim() !== o.text_ar.trim()
            )
        );
        setBilingualMode(hasDistinctBilingual);

        const origQIds = loadedQuestions.map((q) => q.id).filter(Boolean) as string[];
        const origOptMap: Record<string, string[]> = {};
        loadedQuestions.forEach((q) => {
          if (q.id) {
            origOptMap[q.id] = q.options.map((o) => o.id).filter(Boolean) as string[];
          }
        });

        setOriginalQuestionIds(origQIds);
        setOriginalOptionIdsByQuestion(origOptMap);
        setQuestions(loadedQuestions.length > 0 ? loadedQuestions : [createDefaultQuestion()]);
      } catch (err) {
        console.error('Error loading quiz for edit:', err);
        toast.error(isRTL ? 'تعذر تحميل بيانات الامتحان للتعديل' : 'Could not load exam for editing');
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    };

    loadExisting();
    return () => {
      cancelled = true;
    };
  }, [open, quizId, initialMode, isRTL]);

  const t = isRTL
    ? {
        title: isEditMode ? 'تعديل الامتحان والأسئلة' : 'إنشاء امتحان إلكتروني',
        quizTitle: 'عنوان الامتحان',
        quizTitleEn: 'عنوان الامتحان (إنجليزي)',
        quizTitleAr: 'عنوان الامتحان (عربي)',
        question: 'نص السؤال',
        questionEn: 'السؤال (إنجليزي)',
        questionAr: 'السؤال (عربي)',
        option: 'نص الخيار',
        optionEn: 'الخيار (إنجليزي)',
        optionAr: 'الخيار (عربي)',
        correct: 'إجابة صحيحة',
        markCorrect: 'تحديد كإجابة صحيحة',
        addOption: 'إضافة خيار جديد',
        addQuestion: 'إضافة سؤال جديد',
        save: isEditMode ? 'حفظ التعديلات' : 'حفظ الامتحان',
        cancel: 'إلغاء',
        saving: 'جاري الحفظ...',
        success: isEditMode ? 'تم حفظ تعديلات الامتحان بنجاح' : 'تم إنشاء الامتحان بنجاح',
        error: 'حدث خطأ',
        questionNum: 'السؤال',
      }
    : {
        title: isEditMode ? 'Edit Exam & Questions' : 'Create Electronic Exam',
        quizTitle: 'Exam Title',
        quizTitleEn: 'Exam Title (English)',
        quizTitleAr: 'Exam Title (Arabic)',
        question: 'Question Text',
        questionEn: 'Question (English)',
        questionAr: 'Question (Arabic)',
        option: 'Option text',
        optionEn: 'Option (English)',
        optionAr: 'Option (Arabic)',
        correct: 'Correct',
        markCorrect: 'Mark as correct',
        addOption: 'Add Option',
        addQuestion: 'Add Question',
        save: isEditMode ? 'Save Changes' : 'Save Exam',
        cancel: 'Cancel',
        saving: 'Saving...',
        success: isEditMode ? 'Exam updated successfully' : 'Exam created successfully',
        error: 'Error saving exam',
        questionNum: 'Question',
      };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, createDefaultQuestion()]);
  };

  const removeQuestion = (qi: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== qi));
  };

  const updateQuestion = (qi: number, field: 'question' | 'question_ar' | 'single', value: string) => {
    setQuestions((prev) => {
      const updated = [...prev];
      const target = { ...updated[qi] };
      if (field === 'single') {
        target.question = value;
        target.question_ar = value;
      } else {
        target[field] = value;
      }
      updated[qi] = target;
      return updated;
    });
  };

  const addOption = (qi: number) => {
    setQuestions((prev) => {
      const updated = [...prev];
      const target = { ...updated[qi], options: [...updated[qi].options] };
      target.options.push({ text: '', text_ar: '', is_correct: false });
      updated[qi] = target;
      return updated;
    });
  };

  const removeOption = (qi: number, oi: number) => {
    setQuestions((prev) => {
      if (prev[qi].options.length <= 2) return prev;
      const updated = [...prev];
      const nextOpts = updated[qi].options.filter((_, i) => i !== oi);
      // Ensure at least one option stays marked correct
      if (!nextOpts.some((o) => o.is_correct) && nextOpts.length > 0) {
        nextOpts[0] = { ...nextOpts[0], is_correct: true };
      }
      updated[qi] = { ...updated[qi], options: nextOpts };
      return updated;
    });
  };

  const updateOption = (qi: number, oi: number, field: 'text' | 'text_ar' | 'single' | 'is_correct', value: any) => {
    setQuestions((prev) => {
      const updated = [...prev];
      const nextOpts = updated[qi].options.map((o) => ({ ...o }));
      if (field === 'is_correct' && value === true) {
        nextOpts.forEach((o, i) => {
          o.is_correct = i === oi;
        });
      } else if (field === 'single') {
        nextOpts[oi].text = value;
        nextOpts[oi].text_ar = value;
      } else {
        (nextOpts[oi] as any)[field] = value;
      }
      updated[qi] = { ...updated[qi], options: nextOpts };
      return updated;
    });
  };

  // One-click helper: if a question accidentally had 2 options written into the Arabic & English fields of 1 row, split them into separate options!
  const splitBilingualOptionsIntoSeparate = (qi: number) => {
    setQuestions((prev) => {
      const updated = [...prev];
      const q = updated[qi];
      const expanded: OptionDraft[] = [];
      for (const opt of q.options) {
        const arText = opt.text_ar.trim();
        const enText = opt.text.trim();
        if (arText && enText && arText !== enText) {
          expanded.push({ id: opt.id, text: arText, text_ar: arText, is_correct: opt.is_correct });
          expanded.push({ text: enText, text_ar: enText, is_correct: false });
        } else {
          const single = arText || enText;
          expanded.push({ id: opt.id, text: single, text_ar: single, is_correct: opt.is_correct });
        }
      }
      updated[qi] = { ...q, options: expanded.slice(0, 6) };
      return updated;
    });
    setBilingualMode(false);
    toast.success(isRTL ? 'تم فصل الخيارات بنجاح! راجع الإجابة الصحيحة ثم اضغط حفظ التعديلات.' : 'Options split! Verify the correct answer and save.');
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
        toast.error(
          isRTL
            ? 'لم نجد أسئلة في الملف. حمّل النموذج وتأكد من ترتيب الأعمدة.'
            : 'No questions found. Download the template and check the columns.'
        );
        return;
      }
      setQuestions((prev) => [...prev.filter((q) => !isBlank(q)), ...imported]);
      const base = file.name.replace(/\.[^.]+$/, '');
      if (!title.trim() && !titleAr.trim()) {
        setTitle(base);
        setTitleAr(base);
      }
      toast.success(
        isRTL
          ? `تم تحويل ${imported.length} سؤال إلى أسئلة إلكترونية${problems.length ? ` (${problems.length} ملاحظة للمراجعة)` : ''}. راجعها ثم احفظ.`
          : `Imported ${imported.length} questions${problems.length ? ` (${problems.length} to review)` : ''}. Review, then save.`
      );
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
    const filled = questions.filter((q) => !isBlank(q));
    if (!filled.length) {
      toast.error(isRTL ? 'أضف سؤالاً واحداً على الأقل' : 'Add at least one question');
      return;
    }

    for (let i = 0; i < filled.length; i++) {
      const validOpts = filled[i].options.filter((o) => o.text.trim() || o.text_ar.trim());
      if (validOpts.length < 2) {
        toast.error(
          isRTL
            ? `السؤال رقم ${i + 1} يجب أن يحتوي على خيارين على الأقل`
            : `Question #${i + 1} needs at least 2 options`
        );
        return;
      }
    }

    setSaving(true);
    try {
      const resolvedTitle = title.trim() || titleAr.trim() || 'Exam';
      const resolvedTitleAr = titleAr.trim() || title.trim() || 'امتحان إلكتروني';

      if (isEditMode && quizId) {
        // 1. Update quiz metadata
        const { error: quizErr } = await supabase
          .from('quizzes' as any)
          .update({
            title: resolvedTitle,
            title_ar: resolvedTitleAr,
          })
          .eq('id', quizId);
        if (quizErr) throw quizErr;

        // 2. Delete removed questions (works for Admin RLS; non-fatal if instructor lacks DELETE)
        const keptQuestionIds = new Set(filled.map((q) => q.id).filter(Boolean) as string[]);
        const removedQuestionIds = originalQuestionIds.filter((id) => !keptQuestionIds.has(id));
        if (removedQuestionIds.length > 0) {
          await supabase.from('quiz_questions' as any).delete().in('id', removedQuestionIds);
        }

        // 3. Upsert (update existing / insert new) each question and its options cleanly
        for (let qi = 0; qi < filled.length; qi++) {
          const q = filled[qi];
          const qEn = q.question.trim() || q.question_ar.trim();
          const qAr = q.question_ar.trim() || q.question.trim();

          let targetQuestionId = q.id;
          if (targetQuestionId) {
            const { error: uErr } = await supabase
              .from('quiz_questions' as any)
              .update({
                question: qEn,
                question_ar: qAr,
                sort_order: qi,
              })
              .eq('id', targetQuestionId);
            if (uErr) throw uErr;
          } else {
            const { data: insertedQ, error: iErr } = await supabase
              .from('quiz_questions' as any)
              .insert({
                quiz_id: quizId,
                question: qEn,
                question_ar: qAr,
                sort_order: qi,
              })
              .select('id')
              .single();
            if (iErr) throw iErr;
            targetQuestionId = (insertedQ as any).id;
          }

          const validOpts = q.options.filter((o) => o.text.trim() || o.text_ar.trim());
          // Guarantee at least one option is correct
          const hasCorrect = validOpts.some((o) => o.is_correct);
          const normalizedOpts = validOpts.map((o, oi) => ({
            ...o,
            is_correct: hasCorrect ? o.is_correct : oi === 0,
          }));

          // Remove deleted options for this question
          const origOptIds = q.id ? originalOptionIdsByQuestion[q.id] || [] : [];
          const keptOptIds = new Set(normalizedOpts.map((o) => o.id).filter(Boolean) as string[]);
          const removedOptIds = origOptIds.filter((id) => !keptOptIds.has(id));
          if (removedOptIds.length > 0) {
            await supabase.from('quiz_options' as any).delete().in('id', removedOptIds);
          }

          // Update existing options & batch-insert new options
          const newOptsToInsert: any[] = [];
          for (let oi = 0; oi < normalizedOpts.length; oi++) {
            const opt = normalizedOpts[oi];
            const optEn = opt.text.trim() || opt.text_ar.trim();
            const optAr = opt.text_ar.trim() || opt.text.trim();

            if (opt.id) {
              const { error: uOptErr } = await supabase
                .from('quiz_options' as any)
                .update({
                  option_text: optEn,
                  option_text_ar: optAr,
                  is_correct: opt.is_correct,
                  sort_order: oi,
                })
                .eq('id', opt.id);
              if (uOptErr) throw uOptErr;
            } else {
              newOptsToInsert.push({
                question_id: targetQuestionId,
                option_text: optEn,
                option_text_ar: optAr,
                is_correct: opt.is_correct,
                sort_order: oi,
              });
            }
          }

          if (newOptsToInsert.length > 0) {
            const { error: insOptErr } = await supabase
              .from('quiz_options' as any)
              .insert(newOptsToInsert);
            if (insOptErr) throw insOptErr;
          }
        }

        // Invalidate student & editor queries so updated options show up immediately!
        queryClient.invalidateQueries({ queryKey: ['quiz', quizId] });
        queryClient.invalidateQueries({ queryKey: ['quiz-questions', quizId] });
        queryClient.invalidateQueries({ queryKey: ['course-quiz-question-counts', courseId] });
      } else {
        // Create brand-new exam
        const { data: quiz, error: quizErr } = await supabase
          .from('quizzes' as any)
          .insert({
            chapter_id: chapterId,
            course_id: courseId,
            title: resolvedTitle,
            title_ar: resolvedTitleAr,
            quiz_type: 'interactive',
            sort_order: 0,
          })
          .select()
          .single();
        if (quizErr) throw quizErr;

        const { data: qRows, error: qErr } = await supabase
          .from('quiz_questions' as any)
          .insert(
            filled.map((q, qi) => ({
              quiz_id: (quiz as any).id,
              question: q.question.trim() || q.question_ar.trim(),
              question_ar: q.question_ar.trim() || q.question.trim(),
              sort_order: qi,
            }))
          )
          .select('id, sort_order');
        if (qErr) throw qErr;

        const idByOrder = new Map(((qRows as any[]) || []).map((r) => [r.sort_order, r.id]));
        const optionsToInsert = filled.flatMap((q, qi) => {
          const validOpts = q.options.filter((o) => o.text.trim() || o.text_ar.trim());
          const hasCorrect = validOpts.some((o) => o.is_correct);
          return validOpts.map((opt, oi) => ({
            question_id: idByOrder.get(qi),
            option_text: opt.text.trim() || opt.text_ar.trim(),
            option_text_ar: opt.text_ar.trim() || opt.text.trim(),
            is_correct: hasCorrect ? opt.is_correct : oi === 0,
            sort_order: oi,
          }));
        });

        for (let i = 0; i < optionsToInsert.length; i += 500) {
          const { error: optErr } = await supabase
            .from('quiz_options' as any)
            .insert(optionsToInsert.slice(i, i + 500));
          if (optErr) throw optErr;
        }
      }

      toast.success(t.success);
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      console.error(err);
      toast.error((err as Error)?.message ? `${t.error}: ${(err as Error).message}` : t.error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto" dir={dir}>
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pe-6">
            <DialogTitle className="text-xl font-black">{t.title}</DialogTitle>
            <div className="flex items-center gap-2 text-xs">
              <Languages className="w-4 h-4 text-muted-foreground" />
              <Label htmlFor="quiz-bilingual-toggle" className="text-xs cursor-pointer text-muted-foreground">
                {isRTL ? 'إدخال بلغتين (عربي + إنجليزي منفصل)' : 'Separate Arabic & English fields'}
              </Label>
              <Switch
                id="quiz-bilingual-toggle"
                checked={bilingualMode}
                onCheckedChange={setBilingualMode}
              />
            </div>
          </div>
        </DialogHeader>

        {loadingExisting ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <span className="text-sm font-medium">
              {isRTL ? 'جاري تحميل أسئلة الامتحان...' : 'Loading exam questions...'}
            </span>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Entry Method Toggle: Manual vs Excel */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted">
              <Button
                type="button"
                variant={entryMode === 'manual' ? 'default' : 'ghost'}
                size="sm"
                className="gap-2 font-bold"
                onClick={() => setEntryMode('manual')}
              >
                <Plus className="w-4 h-4" />
                {isEditMode
                  ? isRTL
                    ? 'تعديل الأسئلة يدوياً'
                    : 'Edit Manually'
                  : isRTL
                    ? 'إضافة يدوية'
                    : 'Manual Entry'}
              </Button>
              <Button
                type="button"
                variant={entryMode === 'excel' ? 'default' : 'ghost'}
                size="sm"
                className="gap-2 font-bold"
                onClick={() => setEntryMode('excel')}
              >
                <FileSpreadsheet className="w-4 h-4" />
                {isEditMode
                  ? isRTL
                    ? 'إضافة أسئلة من Excel'
                    : 'Append from Excel'
                  : isRTL
                    ? 'استيراد من ملف Excel'
                    : 'Import from Excel'}
              </Button>
            </div>

            {/* Import from Excel */}
            <div
              className={`rounded-xl border border-dashed p-4 transition-all ${
                entryMode === 'excel'
                  ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                  : 'border-primary/40 bg-primary/5'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <FileSpreadsheet className="h-8 w-8 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {isRTL ? 'استيراد الأسئلة من ملف Excel' : 'Import questions from Excel'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isRTL
                      ? 'الأعمدة: السؤال، الخيار 1، الخيار 2، الخيار 3، الخيار 4، الإجابة الصحيحة (رقم الخيار أو حرفه أو نصه).'
                      : 'Columns: Question, Option 1, Option 2, Option 3, Option 4, Correct answer (number, letter or text).'}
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
                    {importing ? (
                      <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="me-1.5 h-4 w-4" />
                    )}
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
                      <li key={i}>
                        {p.row ? (isRTL ? `صف ${p.row}: ` : `Row ${p.row}: `) : ''}
                        {p.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Exam Title */}
            {bilingualMode ? (
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>{t.quizTitleAr}</Label>
                  <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} dir="rtl" />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.quizTitleEn}</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} dir="ltr" />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="font-bold">{t.quizTitle}</Label>
                <Input
                  value={isRTL ? titleAr || title : title || titleAr}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleAr(e.target.value);
                  }}
                  placeholder={isRTL ? 'مثال: امتحان القسم الأول' : 'e.g. Section 1 Exam'}
                  className="h-11 text-base"
                />
              </div>
            )}

            {/* Questions List */}
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-muted-foreground">
                {isRTL ? `الأسئلة (${questions.length})` : `Questions (${questions.length})`}
              </p>
              <span className="text-xs text-muted-foreground">
                {isRTL ? 'اضغط على دائرة الخيار لتحديد الإجابة الصحيحة' : 'Click an option badge to mark the correct answer'}
              </span>
            </div>

            <div className="space-y-4">
              {questions.map((q, qi) => {
                // Detect if a previously saved question has 2 distinct texts inside the same option row
                const hasSplitCandidate =
                  q.options.length <= 3 &&
                  q.options.some(
                    (o) => o.text.trim() && o.text_ar.trim() && o.text.trim() !== o.text_ar.trim()
                  );

                return (
                  <div key={q.id || qi} className="border-2 rounded-2xl p-4 sm:p-5 space-y-4 bg-muted/25">
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="bg-primary/15 text-primary hover:bg-primary/20 font-bold text-xs px-3 py-1">
                        {t.questionNum} {qi + 1}
                      </Badge>
                      {questions.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-destructive h-8 w-8"
                          onClick={() => removeQuestion(qi)}
                          title={isRTL ? 'حذف السؤال' : 'Delete Question'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>

                    {/* Question Text */}
                    {bilingualMode ? (
                      <div className="grid md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">{t.questionAr}</Label>
                          <Input
                            value={q.question_ar}
                            onChange={(e) => updateQuestion(qi, 'question_ar', e.target.value)}
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">{t.questionEn}</Label>
                          <Input
                            value={q.question}
                            onChange={(e) => updateQuestion(qi, 'question', e.target.value)}
                            dir="ltr"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold">{t.question}</Label>
                        <Input
                          value={isRTL ? q.question_ar || q.question : q.question || q.question_ar}
                          onChange={(e) => updateQuestion(qi, 'single', e.target.value)}
                          placeholder={isRTL ? 'اكتب نص السؤال هنا...' : 'Enter the question here...'}
                          className="h-11 text-base font-medium bg-background"
                        />
                      </div>
                    )}

                    {/* Helpful 1-click split helper if an older saved question put 2 options into Arabic+English boxes */}
                    {hasSplitCandidate && (
                      <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-amber-800 dark:text-amber-300 font-semibold">
                          {isRTL
                            ? 'يبدو أنك كتبت خيارات مختلفة في خانتي العربي والإنجليزي! اضغط لفصلها إلى خيارات مستقلة فوراً:'
                            : 'Different values found in Arabic & English boxes for the same option. Split them into separate options?'}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => splitBilingualOptionsIntoSeparate(qi)}
                          className="bg-amber-500 hover:bg-amber-600 text-white font-bold gap-1.5 h-8"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          {isRTL ? 'فصلها إلى 4 خيارات مستقلة' : 'Split into separate options'}
                        </Button>
                      </div>
                    )}

                    {/* Options (4 clear labeled rows by default!) */}
                    <div className="space-y-2.5">
                      <Label className="text-xs font-bold text-muted-foreground">
                        {isRTL ? `الخيارات (${q.options.length}) — اختر الإجابة الصحيحة:` : `Options (${q.options.length}) — pick the correct one:`}
                      </Label>

                      {q.options.map((opt, oi) => (
                        <div
                          key={opt.id || oi}
                          className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all ${
                            opt.is_correct
                              ? 'border-emerald-500/60 bg-emerald-500/10'
                              : 'border-border bg-background'
                          }`}
                        >
                          {/* Correct Answer Radio-style Button with Letter */}
                          <button
                            type="button"
                            onClick={() => updateOption(qi, oi, 'is_correct', true)}
                            title={opt.is_correct ? t.correct : t.markCorrect}
                            className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 transition-all border ${
                              opt.is_correct
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                : 'bg-muted text-muted-foreground border-border hover:border-emerald-500 hover:text-emerald-600'
                            }`}
                          >
                            {opt.is_correct ? <Check className="w-4 h-4 stroke-[3]" /> : letters[oi] || oi + 1}
                          </button>

                          {bilingualMode ? (
                            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <Input
                                className="h-9 text-sm"
                                placeholder={`${t.optionAr} (${letters[oi] || oi + 1})`}
                                value={opt.text_ar}
                                onChange={(e) => updateOption(qi, oi, 'text_ar', e.target.value)}
                                dir="rtl"
                              />
                              <Input
                                className="h-9 text-sm"
                                placeholder={`${t.optionEn} (${ENGLISH_LETTERS[oi] || oi + 1})`}
                                value={opt.text}
                                onChange={(e) => updateOption(qi, oi, 'text', e.target.value)}
                                dir="ltr"
                              />
                            </div>
                          ) : (
                            <Input
                              className="flex-1 h-10 text-sm sm:text-base border-0 bg-transparent focus-visible:ring-0 px-1"
                              placeholder={
                                isRTL
                                  ? `اكتب الخيار ${letters[oi] || oi + 1}...`
                                  : `Enter option ${letters[oi] || oi + 1}...`
                              }
                              value={isRTL ? opt.text_ar || opt.text : opt.text || opt.text_ar}
                              onChange={(e) => updateOption(qi, oi, 'single', e.target.value)}
                            />
                          )}

                          {opt.is_correct && (
                            <Badge className="bg-emerald-600 text-white text-[10px] shrink-0 hidden sm:inline-flex">
                              {t.correct}
                            </Badge>
                          )}

                          {q.options.length > 2 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive shrink-0"
                              onClick={() => removeOption(qi, oi)}
                              title={isRTL ? 'حذف الخيار' : 'Remove option'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      ))}

                      {q.options.length < 6 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => addOption(qi)}
                          className="text-xs gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {t.addOption}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <Button type="button" variant="outline" onClick={addQuestion} className="w-full h-11 font-bold gap-2">
              <Plus className="w-4 h-4" />
              {t.addQuestion}
            </Button>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t.cancel}
              </Button>
              <Button type="button" onClick={handleSave} disabled={saving} className="btn-gold font-bold px-6">
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 me-2 animate-spin" />
                    {t.saving}
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 me-2" />
                    {t.save}
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
