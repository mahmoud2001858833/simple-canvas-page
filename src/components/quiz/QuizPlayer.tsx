import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  CheckCircle,
  XCircle,
  ArrowLeft,
  ArrowRight,
  Trophy,
  Loader2,
  Play,
  ClipboardList,
  Sparkles,
  RotateCcw,
  Check,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { MathText } from '@/components/math/MathText';
import { visibleLength } from '@/lib/mathText';
import { trackXapi } from '@/lib/xapi';
import {
  recordExamReview,
  type ExamQuestionItem,
  type ExamReviewItem,
} from '@/lib/studentMistakesService';

export interface QuizPlayerProps {
  quizId?: string;
  courseId?: string;
  customQuestions?: ExamQuestionItem[];
  customTitle?: string;
  mode?: 'quiz' | 'random' | 'mistakes';
  requireStartClick?: boolean;
  onBack: () => void;
  onComplete?: (summary: { score: number; total: number; addedMistakes: number; masteredMistakes: number }) => void;
}

const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const ENGLISH_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const QuizPlayer = ({
  quizId,
  courseId: courseIdProp,
  customQuestions,
  customTitle,
  mode = 'quiz',
  requireStartClick = true,
  onBack,
  onComplete,
}: QuizPlayerProps) => {
  const { language, dir } = useLanguage();
  const { user } = useAuth();
  const isRTL = language === 'ar';
  const letters = isRTL ? ARABIC_LETTERS : ENGLISH_LETTERS;

  const isCustomMode = Array.isArray(customQuestions) && customQuestions.length > 0;

  const [started, setStarted] = useState(!requireStartClick);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    score: number;
    total: number;
    review: ExamReviewItem[];
  } | null>(null);
  const [mistakesSummary, setMistakesSummary] = useState<{ added: number; mastered: number } | null>(null);

  const t = isRTL
    ? {
        quiz: 'الامتحان الإلكتروني',
        enterExam: 'ادخل الامتحان الآن',
        question: 'السؤال',
        submit: 'إنهاء وتسليم الامتحان',
        back: 'رجوع',
        prev: 'السؤال السابق',
        next: 'السؤال التالي',
        score: 'النتيجة',
        correct: 'إجابة صحيحة',
        wrong: 'خطأ',
        retake: 'إعادة الامتحان',
        loading: 'جاري تجهيز الامتحان...',
        noQuestions: 'لا توجد أسئلة في هذا الامتحان بعد',
        of: 'من',
        congratulations: 'ممتاز! نتيجة رائعة 🎉',
        tryAgain: 'استمر في المحاولة — يمكنك مراجعة أغلاطك!',
        submitting: 'جاري التصحيح...',
        submitError: 'حدث خطأ أثناء تسليم الامتحان',
        answered: 'تمت الإجابة على',
        unansweredWarning: 'تبقّى أسئلة لم تُجب عليها بعد',
        savedToMistakes: 'تم حفظ الأسئلة الخاطئة تلقائياً في قسم «أغلاطي» لتتمكن من إعادتها أو دراستها كبطاقات تعليمية.',
      }
    : {
        quiz: 'Electronic Exam',
        enterExam: 'Enter Exam Now',
        question: 'Question',
        submit: 'Finish & Submit Exam',
        back: 'Back',
        prev: 'Previous',
        next: 'Next Question',
        score: 'Score',
        correct: 'Correct',
        wrong: 'Wrong',
        retake: 'Retake Exam',
        loading: 'Preparing exam...',
        noQuestions: 'No questions available yet',
        of: 'of',
        congratulations: 'Excellent work! 🎉',
        tryAgain: 'Keep going — review your mistakes!',
        submitting: 'Grading...',
        submitError: 'Error submitting exam',
        answered: 'Answered',
        unansweredWarning: 'Some questions are still unanswered',
        savedToMistakes: 'Incorrect questions were automatically saved to "My Mistakes" for retakes & flashcards.',
      };

  const { data: quiz, isLoading: quizLoading } = useQuery({
    queryKey: ['quiz', quizId],
    enabled: !!quizId && !isCustomMode,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('quizzes' as any)
        .select('*, chapters:chapter_id(title, title_ar)')
        .eq('id', quizId!)
        .single();
      if (error) throw error;
      return data as any;
    },
  });

  // Fetch questions via security-definer RPC that never exposes is_correct
  const { data: fetchedQuestions = [], isLoading: questionsLoading } = useQuery({
    queryKey: ['quiz-questions', quizId],
    enabled: !!quizId && !isCustomMode,
    queryFn: async (): Promise<ExamQuestionItem[]> => {
      const { data, error } = await supabase.rpc('get_quiz_questions_for_student', { _quiz_id: quizId! });
      if (error) throw error;

      const map = new Map<string, ExamQuestionItem>();
      for (const row of (data || []) as any[]) {
        if (!map.has(row.question_id)) {
          map.set(row.question_id, {
            id: row.question_id,
            quiz_id: quizId,
            question: row.question,
            question_ar: row.question_ar,
            sort_order: row.question_sort_order,
            quiz_options: [],
          });
        }
        if (row.option_id) {
          map.get(row.question_id)!.quiz_options.push({
            id: row.option_id,
            option_text: row.option_text,
            option_text_ar: row.option_text_ar,
            sort_order: row.option_sort_order,
          });
        }
      }
      return Array.from(map.values()).sort((a, b) => a.sort_order - b.sort_order);
    },
  });

  const questions: ExamQuestionItem[] = isCustomMode ? customQuestions! : fetchedQuestions;
  const resolvedCourseId = courseIdProp || (quiz as any)?.course_id || undefined;
  const resolvedChapterTitle =
    (quiz as any)?.chapters
      ? isRTL
        ? (quiz as any).chapters.title_ar || (quiz as any).chapters.title
        : (quiz as any).chapters.title || (quiz as any).chapters.title_ar
      : undefined;
  const examTitle =
    customTitle ||
    (quiz ? (isRTL ? quiz.title_ar || quiz.title : quiz.title || quiz.title_ar) : t.quiz);

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const allAnswered = questions.length > 0 && answeredCount >= questions.length;

  const selectOption = useCallback((questionId: string, optionId: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  }, []);

  // Keyboard navigation (1-6 to choose option, Left/Right arrows to move between questions)
  useEffect(() => {
    if (!started || submitted || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const sortedOpts = [...(currentQuestion.quiz_options || [])].sort((a, b) => a.sort_order - b.sort_order);
      const digit = Number(e.key);
      if (digit >= 1 && digit <= sortedOpts.length) {
        selectOption(currentQuestion.id, sortedOpts[digit - 1].id);
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => (isRTL ? Math.max(0, i - 1) : Math.min(questions.length - 1, i + 1)));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => (isRTL ? Math.min(questions.length - 1, i + 1) : Math.max(0, i - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started, submitted, currentQuestion, questions.length, isRTL, selectOption]);

  const handleSubmit = async () => {
    if (!user) {
      toast.error(isRTL ? 'يرجى تسجيل الدخول لتسليم الامتحان' : 'Please log in to submit');
      return;
    }
    setSubmitting(true);
    try {
      let finalReview: ExamReviewItem[] = [];
      let score = 0;
      const total = questions.length;

      if (!isCustomMode && quizId) {
        // Single quiz server-side grading
        const { data, error } = await supabase.functions.invoke('submit-quiz', {
          body: { quizId, answers },
        });
        if (error) throw error;
        score = data?.score ?? 0;
        finalReview = Array.isArray(data?.review) ? data.review : [];

        trackXapi({
          verb: 'attempted',
          quizId,
          courseId: resolvedCourseId,
          objectName: examTitle,
          score: { raw: score, min: 0, max: total || 1, scaled: total ? score / total : 0 },
          success: total ? score / total >= 0.5 : false,
          completion: true,
        });
      } else {
        // Custom multi-section Random Exam or Retake Mistakes Exam:
        // Group chosen questions by their parent quiz_id and grade securely server-side!
        const byQuiz = new Map<string, ExamQuestionItem[]>();
        for (const q of questions) {
          const qid = q.quiz_id || quizId || '';
          if (!qid) continue;
          const arr = byQuiz.get(qid) || [];
          arr.push(q);
          byQuiz.set(qid, arr);
        }

        const chosenIdSet = new Set(questions.map((q) => q.id));
        const reviewByQuestionId = new Map<string, ExamReviewItem>();

        const responses = await Promise.all(
          Array.from(byQuiz.entries()).map(async ([parentQuizId, qs]) => {
            const subAnswers: Record<string, string> = {};
            for (const q of qs) {
              if (answers[q.id]) subAnswers[q.id] = answers[q.id];
            }
            const { data, error } = await supabase.functions.invoke('submit-quiz', {
              body: { quizId: parentQuizId, answers: subAnswers },
            });
            if (error) throw error;
            return data;
          })
        );

        for (const res of responses) {
          const revList: ExamReviewItem[] = Array.isArray(res?.review) ? res.review : [];
          for (const item of revList) {
            if (chosenIdSet.has(item.questionId)) {
              reviewByQuestionId.set(item.questionId, item);
            }
          }
        }

        finalReview = questions.map((q) => {
          const rev = reviewByQuestionId.get(q.id);
          if (rev) return rev;
          return {
            questionId: q.id,
            isCorrect: false,
            correctOptionId: null,
            selectedOptionId: answers[q.id] || null,
          };
        });
        score = finalReview.filter((r) => r.isCorrect).length;
      }

      setResult({ score, total, review: finalReview });
      setSubmitted(true);

      // Automatically sync mistakes ("أغلاطي") for this course!
      const syncStats = recordExamReview({
        userId: user.id,
        courseId: resolvedCourseId,
        defaultQuizId: quizId,
        defaultChapterId: (quiz as any)?.chapter_id || null,
        defaultSectionTitle: resolvedChapterTitle,
        questions,
        review: finalReview,
      });
      setMistakesSummary({ added: syncStats.added, mastered: syncStats.mastered });

      onComplete?.({
        score,
        total,
        addedMistakes: syncStats.added,
        masteredMistakes: syncStats.mastered,
      });
    } catch (err) {
      console.error('Quiz submission error:', err);
      toast.error(t.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setCurrentIndex(0);
    setSubmitted(false);
    setResult(null);
    setMistakesSummary(null);
    setStarted(true);
  };

  if (!isCustomMode && (quizLoading || questionsLoading)) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-background" dir={dir}>
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
        <p className="text-lg font-semibold text-muted-foreground">{t.loading}</p>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 text-center bg-background" dir={dir}>
        <ClipboardList className="w-16 h-16 text-muted-foreground/40 mb-4" />
        <p className="text-xl font-bold text-foreground">{t.noQuestions}</p>
        <Button variant="outline" size="lg" onClick={onBack} className="mt-6 gap-2">
          <ArrowLeft className="w-4 h-4" />
          {t.back}
        </Button>
      </div>
    );
  }

  // 1. Pre-Start Entrance Screen ("ادخل الامتحان")
  if (!started) {
    return (
      <div
        className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-background via-background to-primary/5"
        dir={dir}
      >
        <div className="max-w-xl w-full rounded-3xl border-2 border-primary/25 bg-card p-8 sm:p-12 shadow-2xl text-center space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-amber-500/25">
            <ClipboardList className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            {resolvedChapterTitle && (
              <Badge variant="secondary" className="text-xs px-3 py-1">
                {resolvedChapterTitle}
              </Badge>
            )}
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{examTitle}</h1>
            <p className="text-muted-foreground text-sm sm:text-base">
              {isRTL
                ? 'امتحان إلكتروني تفاعلي بوضع ملء الشاشة لتركيز كامل ووضوح عالٍ.'
                : 'Full-screen interactive electronic exam designed for clarity and focus.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-2xl border bg-muted/40 p-4">
              <p className="text-xs text-muted-foreground">{isRTL ? 'عدد الأسئلة' : 'Questions'}</p>
              <p className="text-3xl font-black text-primary mt-1">{questions.length}</p>
            </div>
            <div className="rounded-2xl border bg-muted/40 p-4">
              <p className="text-xs text-muted-foreground">{isRTL ? 'نوع الامتحان' : 'Format'}</p>
              <p className="text-base font-bold mt-2">
                {mode === 'random'
                  ? isRTL
                    ? 'امتحان عشوائي'
                    : 'Random Exam'
                  : mode === 'mistakes'
                    ? isRTL
                      ? 'إعادة أغلاطي'
                      : 'Mistakes Retake'
                    : isRTL
                      ? 'إلكتروني تفاعلي'
                      : 'Interactive'}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-3">
            <Button
              size="lg"
              onClick={() => setStarted(true)}
              className="w-full h-14 text-lg font-black btn-gold shadow-lg gap-2.5"
            >
              <Play className="w-5 h-5 fill-current" />
              {t.enterExam}
            </Button>
            <Button variant="ghost" onClick={onBack} className="gap-2 text-muted-foreground">
              {isRTL ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              {t.back}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Results & Detailed Review Screen
  if (submitted && result) {
    const percentage = result.total > 0 ? Math.round((result.score / result.total) * 100) : 0;
    const passed = percentage >= 60;
    const reviewMap = new Map(result.review.map((r) => [r.questionId, r]));
    const wrongCount = result.total - result.score;

    return (
      <div className="min-h-screen w-full bg-background py-8 px-4 sm:px-8" dir={dir}>
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <Button variant="outline" onClick={onBack} className="gap-2">
              {isRTL ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              {t.back}
            </Button>
            <h2 className="font-bold text-base sm:text-lg truncate">{examTitle}</h2>
          </div>

          {/* Score Hero Card */}
          <Card className="border-2 border-primary/25 overflow-hidden shadow-xl">
            <CardContent className="p-8 sm:p-10 text-center space-y-5">
              <div
                className={`w-24 h-24 mx-auto rounded-full flex items-center justify-center ${
                  passed
                    ? 'bg-emerald-500/15 text-emerald-500 ring-4 ring-emerald-500/20'
                    : 'bg-rose-500/15 text-rose-500 ring-4 ring-rose-500/20'
                }`}
              >
                {passed ? <Trophy className="w-12 h-12" /> : <AlertCircle className="w-12 h-12" />}
              </div>

              <div>
                <h2 className="text-2xl sm:text-3xl font-black">
                  {passed ? t.congratulations : t.tryAgain}
                </h2>
                <div className="text-5xl sm:text-6xl font-black text-primary mt-3">{percentage}%</div>
                <p className="text-base sm:text-lg text-muted-foreground mt-2">
                  {result.score} {t.of} {result.total} {t.correct}
                </p>
              </div>

              <Progress value={percentage} className="h-3.5 max-w-md mx-auto" />

              {wrongCount > 0 && resolvedCourseId && (
                <div className="max-w-xl mx-auto rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm font-medium text-amber-800 dark:text-amber-300 flex items-center justify-center gap-2">
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span>{t.savedToMistakes}</span>
                </div>
              )}

              {mistakesSummary && mistakesSummary.mastered > 0 && (
                <div className="max-w-xl mx-auto rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  {isRTL
                    ? `رائع! أتقنت ${mistakesSummary.mastered} سؤال من أغلاطك السابقة وتمت إزالتها تلقائياً 🎉`
                    : `Great! You mastered ${mistakesSummary.mastered} previous mistakes!`}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button onClick={handleRetake} size="lg" variant="outline" className="gap-2 h-12 px-6 font-bold">
                  <RotateCcw className="w-4 h-4" />
                  {t.retake}
                </Button>
                <Button onClick={onBack} size="lg" className="btn-gold gap-2 h-12 px-8 font-bold">
                  {isRTL ? 'العودة إلى الدورة' : 'Back to Course'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Full Detailed Review */}
          <div className="space-y-3">
            <h3 className="text-xl font-black">
              {isRTL ? 'مراجعة الإجابات بالتفصيل' : 'Detailed Answer Review'}
            </h3>
            {questions.map((q, qi) => {
              const rev = reviewMap.get(q.id);
              const isCorrect = rev?.isCorrect ?? false;
              const opts = q.quiz_options || [];
              const correctOpt = opts.find((o) => o.id === rev?.correctOptionId);
              const selectedOpt = opts.find((o) => o.id === rev?.selectedOptionId);

              return (
                <div
                  key={q.id}
                  className={`p-5 sm:p-6 rounded-2xl border-2 space-y-2.5 ${
                    isCorrect
                      ? 'border-emerald-500/35 bg-emerald-500/5'
                      : 'border-rose-500/40 bg-rose-500/5'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {isCorrect ? (
                      <CheckCircle className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base sm:text-lg leading-relaxed">
                          {qi + 1}. <MathText text={isRTL ? q.question_ar || q.question : q.question || q.question_ar} />
                        </span>
                        {q.sectionTitle && (
                          <Badge variant="secondary" className="text-[11px]">
                            {q.sectionTitle}
                          </Badge>
                        )}
                      </div>

                      {selectedOpt && !isCorrect && (
                        <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">
                          {isRTL ? 'إجابتك:' : 'Your answer:'}{' '}
                          <span className="line-through">
                            <MathText text={isRTL ? selectedOpt.option_text_ar || selectedOpt.option_text : selectedOpt.option_text || selectedOpt.option_text_ar} />
                          </span>
                        </p>
                      )}

                      {correctOpt && (
                        <p className="text-sm sm:text-base text-emerald-600 dark:text-emerald-400 font-bold">
                          {isRTL ? 'الإجابة الصحيحة:' : 'Correct answer:'}{' '}
                          <MathText text={isRTL ? correctOpt.option_text_ar || correctOpt.option_text : correctOpt.option_text || correctOpt.option_text_ar} />
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // 3. Full-Screen Active Exam Experience (Big Question + Screen-Filling Option Cards)
  const sortedOptions = [...(currentQuestion.quiz_options || [])].sort((a, b) => a.sort_order - b.sort_order);
  const progressPercent = Math.round(((currentIndex + 1) / questions.length) * 100);
  const isLast = currentIndex === questions.length - 1;
  // Use 2 columns for concise options (up to 4 options), or 1 wide column if options are very long
  const hasLongOption = sortedOptions.some(
    (o) => visibleLength((isRTL ? o.option_text_ar || o.option_text : o.option_text || o.option_text_ar) || '') > 90
  );

  return (
    <div
      className="min-h-screen w-full flex flex-col bg-gradient-to-b from-background via-background to-muted/30"
      dir={dir}
    >
      {/* Top Sticky Exam Bar */}
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-md px-4 sm:px-8 py-3.5 shadow-xs">
        <div className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 shrink-0">
              {isRTL ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              <span>{t.back}</span>
            </Button>

            <div className="text-center min-w-0 flex-1">
              <h2 className="font-black text-sm sm:text-lg truncate">{examTitle}</h2>
            </div>

            <Badge variant="outline" className="font-mono text-xs sm:text-sm px-3 py-1 shrink-0 border-primary/40">
              {t.answered}: {answeredCount} / {questions.length}
            </Badge>
          </div>

          <Progress value={progressPercent} className="h-2.5" />

          {/* Quick Question Number Navigator Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            {questions.map((q, qi) => {
              const isCurrent = qi === currentIndex;
              const isAnswered = Boolean(answers[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(qi)}
                  className={`min-w-[36px] h-9 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 border ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground border-primary shadow-md scale-105'
                      : isAnswered
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                        : 'bg-muted/50 text-muted-foreground border-border hover:bg-muted'
                  }`}
                >
                  {qi + 1}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Center Stage: Screen-Filling Question + Big Elegant Options */}
      <main className="flex-1 flex flex-col justify-center max-w-5xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 gap-6 sm:gap-8">
        {/* Big Question Hero Container */}
        <div className="rounded-3xl border-2 border-primary/20 bg-card p-6 sm:p-10 md:p-12 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge className="bg-primary/15 text-primary hover:bg-primary/20 text-sm sm:text-base font-black px-4 py-1.5 rounded-full">
              {t.question} {currentIndex + 1} {t.of} {questions.length}
            </Badge>
            {currentQuestion.sectionTitle && (
              <Badge variant="secondary" className="text-xs sm:text-sm px-3 py-1">
                {currentQuestion.sectionTitle}
              </Badge>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold leading-relaxed sm:leading-snug text-foreground pt-2">
            <MathText
              text={
                isRTL
                  ? currentQuestion.question_ar || currentQuestion.question
                  : currentQuestion.question || currentQuestion.question_ar
              }
            />
          </h1>
        </div>

        {/* BIG, Spacious, Screen-Filling Option Cards */}
        <div
          className={`grid gap-4 sm:gap-5 ${
            hasLongOption || sortedOptions.length > 4
              ? 'grid-cols-1'
              : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {sortedOptions.map((opt, oi) => {
            const isSelected = answers[currentQuestion.id] === opt.id;
            const optionLabel = isRTL
              ? opt.option_text_ar || opt.option_text
              : opt.option_text || opt.option_text_ar;

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectOption(currentQuestion.id, opt.id)}
                className={`group relative w-full min-h-[86px] sm:min-h-[112px] p-5 sm:p-7 rounded-2xl border-2 text-start transition-all duration-200 flex items-center gap-4 sm:gap-5 shadow-sm hover:shadow-lg active:scale-[0.99] ${
                  isSelected
                    ? 'border-primary bg-primary/12 ring-4 ring-primary/20 shadow-lg'
                    : 'border-border bg-card hover:border-primary/60 hover:bg-primary/5'
                }`}
              >
                <span
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl text-lg sm:text-2xl font-black flex items-center justify-center shrink-0 transition-all ${
                    isSelected
                      ? 'bg-primary text-primary-foreground shadow-md scale-105'
                      : 'bg-muted text-foreground group-hover:bg-primary/20 group-hover:text-primary'
                  }`}
                >
                  {isSelected ? <Check className="w-6 h-6 sm:w-7 sm:h-7 stroke-[3]" /> : letters[oi] || oi + 1}
                </span>

                <span className="flex-1 text-lg sm:text-xl md:text-2xl font-bold leading-snug text-foreground">
                  <MathText text={optionLabel} />
                </span>
              </button>
            );
          })}
        </div>
      </main>

      {/* Bottom Sticky Action Footer */}
      <footer className="sticky bottom-0 z-30 border-t bg-card/95 backdrop-blur-md px-4 sm:px-8 py-4">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="h-13 px-6 text-base font-bold gap-2"
          >
            {isRTL ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
            {t.prev}
          </Button>

          <div className="flex items-center gap-3">
            {!isLast && (
              <Button
                type="button"
                size="lg"
                onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                className="h-13 px-8 text-base font-bold gap-2"
              >
                {t.next}
                {isRTL ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
              </Button>
            )}

            {(isLast || allAnswered) && (
              <Button
                type="button"
                size="lg"
                onClick={() => {
                  if (!allAnswered) {
                    toast.warning(t.unansweredWarning);
                  }
                  handleSubmit();
                }}
                disabled={submitting || answeredCount === 0}
                className="h-13 px-8 text-base sm:text-lg font-black btn-gold shadow-lg gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {t.submitting}
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    {t.submit}
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
