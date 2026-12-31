import { memo } from 'react';
import { Check, Plus, Trash2, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MathPreview } from '@/components/math/MathText';
import { mathField } from '@/components/math/MathPalette';

export interface OptionDraft {
  id?: string;
  text: string;
  text_ar: string;
  is_correct: boolean;
}

export interface QuestionDraft {
  id?: string;
  /** Stable React key, so deleting a question never mixes up the ones after it */
  uid: string;
  question: string;
  question_ar: string;
  options: OptionDraft[];
}

export interface QuestionActions {
  removeQuestion: (qi: number) => void;
  updateQuestion: (qi: number, field: 'question' | 'question_ar' | 'single', value: string) => void;
  addOption: (qi: number) => void;
  removeOption: (qi: number, oi: number) => void;
  updateOption: (qi: number, oi: number, field: 'text' | 'text_ar' | 'single' | 'is_correct', value: string | boolean) => void;
  splitBilingualOptionsIntoSeparate: (qi: number) => void;
}

const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const ENGLISH_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const TEXT = {
  ar: { questionNum: 'السؤال', question: 'نص السؤال', questionEn: 'السؤال (إنجليزي)', questionAr: 'السؤال (عربي)', optionEn: 'الخيار (إنجليزي)', optionAr: 'الخيار (عربي)', correct: 'إجابة صحيحة', markCorrect: 'تحديد كإجابة صحيحة', addOption: 'إضافة خيار جديد' },
  en: { questionNum: 'Question', question: 'Question Text', questionEn: 'Question (English)', questionAr: 'Question (Arabic)', optionEn: 'Option (English)', optionAr: 'Option (Arabic)', correct: 'Correct', markCorrect: 'Mark as correct', addOption: 'Add Option' },
};

interface Props {
  q: QuestionDraft;
  qi: number;
  canRemove: boolean;
  bilingualMode: boolean;
  isRTL: boolean;
  /** Must keep the same identity between renders, or every card redraws on each key press */
  actions: QuestionActions;
}

export const QuizQuestionCard = memo(({ q, qi, canRemove, bilingualMode, isRTL, actions }: Props) => {
    const letters = isRTL ? ARABIC_LETTERS : ENGLISH_LETTERS;
    const t = isRTL ? TEXT.ar : TEXT.en;
    // Detect if a previously saved question has 2 distinct texts inside the same option row
    const hasSplitCandidate =
      q.options.length <= 3 &&
      q.options.some(
        (o) => o.text.trim() && o.text_ar.trim() && o.text.trim() !== o.text_ar.trim()
      );

    const shownQuestion = isRTL ? q.question_ar || q.question : q.question || q.question_ar;

    return (
      <div
        className="border-2 rounded-2xl p-4 sm:p-5 space-y-4 bg-muted/25"
        // Long exams: the browser skips drawing cards that are off screen.
        style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 420px' }}
      >
        <div className="flex items-center justify-between gap-2">
          <Badge className="bg-primary/15 text-primary hover:bg-primary/20 font-bold text-xs px-3 py-1">
            {t.questionNum} {qi + 1}
          </Badge>
          {canRemove && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-destructive h-8 w-8"
              onClick={() => actions.removeQuestion(qi)}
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
                {...mathField}
                value={q.question_ar}
                onChange={(e) => actions.updateQuestion(qi, 'question_ar', e.target.value)}
                dir="rtl"
              />
              <MathPreview text={q.question_ar} isRTL={isRTL} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t.questionEn}</Label>
              <Input
                {...mathField}
                value={q.question}
                onChange={(e) => actions.updateQuestion(qi, 'question', e.target.value)}
                dir="ltr"
              />
              <MathPreview text={q.question} isRTL={isRTL} />
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">{t.question}</Label>
            <Input
              {...mathField}
              value={shownQuestion}
              onChange={(e) => actions.updateQuestion(qi, 'single', e.target.value)}
              placeholder={isRTL ? 'اكتب نص السؤال هنا...' : 'Enter the question here...'}
              className={`h-11 text-base font-medium bg-background ${isRTL ? 'text-right' : ''}`}
              dir={shownQuestion ? 'auto' : undefined}
            />
            <MathPreview text={shownQuestion} isRTL={isRTL} />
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
              onClick={() => actions.splitBilingualOptionsIntoSeparate(qi)}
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

          {q.options.map((opt, oi) => {
            const shownOption = isRTL ? opt.text_ar || opt.text : opt.text || opt.text_ar;
            return (
            <div
              key={opt.id || oi}
              className={`flex flex-wrap items-center gap-2.5 p-2 rounded-xl border transition-all ${
                opt.is_correct
                  ? 'border-emerald-500/60 bg-emerald-500/10'
                  : 'border-border bg-background'
              }`}
            >
              {/* Correct Answer Radio-style Button with Letter */}
              <button
                type="button"
                onClick={() => actions.updateOption(qi, oi, 'is_correct', true)}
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
                    {...mathField}
                    className="h-9 text-sm"
                    placeholder={`${t.optionAr} (${letters[oi] || oi + 1})`}
                    value={opt.text_ar}
                    onChange={(e) => actions.updateOption(qi, oi, 'text_ar', e.target.value)}
                    dir="rtl"
                  />
                  <Input
                    {...mathField}
                    className="h-9 text-sm"
                    placeholder={`${t.optionEn} (${ENGLISH_LETTERS[oi] || oi + 1})`}
                    value={opt.text}
                    onChange={(e) => actions.updateOption(qi, oi, 'text', e.target.value)}
                    dir="ltr"
                  />
                </div>
              ) : (
                <Input
                  {...mathField}
                  className={`min-w-0 flex-1 basis-32 h-10 text-sm sm:text-base border-0 bg-transparent focus-visible:ring-0 px-1 ${isRTL ? 'text-right' : ''}`}
                  placeholder={
                    isRTL
                      ? `اكتب الخيار ${letters[oi] || oi + 1}...`
                      : `Enter option ${letters[oi] || oi + 1}...`
                  }
                  value={shownOption}
                  dir={shownOption ? 'auto' : undefined}
                  onChange={(e) => actions.updateOption(qi, oi, 'single', e.target.value)}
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
                  onClick={() => actions.removeOption(qi, oi)}
                  title={isRTL ? 'حذف الخيار' : 'Remove option'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              )}

              {bilingualMode ? (
                <>
                  <MathPreview text={opt.text_ar} isRTL={isRTL} className="w-full" />
                  {opt.text !== opt.text_ar && <MathPreview text={opt.text} isRTL={isRTL} className="w-full" />}
                </>
              ) : (
                <MathPreview text={shownOption} isRTL={isRTL} className="w-full" />
              )}
            </div>
            );
          })}

          {q.options.length < 6 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => actions.addOption(qi)}
              className="text-xs gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addOption}
            </Button>
          )}
        </div>
      </div>
    );
});
QuizQuestionCard.displayName = 'QuizQuestionCard';
