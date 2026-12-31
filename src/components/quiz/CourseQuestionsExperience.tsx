import { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  ClipboardList,
  FolderOpen,
  Lock,
  Play,
  Shuffle,
  AlertTriangle,
  Layers,
  RotateCcw,
  CheckCircle2,
  Loader2,
  Sparkles,
  HelpCircle,
  Check,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { QuizPlayer } from './QuizPlayer';
import { MathText } from '@/components/math/MathText';
import { MistakesFlashcards } from './MistakesFlashcards';
import {
  getCourseMistakes,
  markMistakeMastered,
  type ExamQuestionItem,
  type StudentMistakeItem,
} from '@/lib/studentMistakesService';

interface CourseQuestionsExperienceProps {
  courseId: string;
  courseTitle: string;
  chapters: any[];
  quizzes: any[];
  hasFullAccess: boolean;
  isChapterAccessible: (chapterId: string | null) => boolean;
  onRequestEnroll?: () => void;
}

type ActiveExamSession =
  | { type: 'single'; quizId: string; title: string }
  | { type: 'custom'; mode: 'random' | 'mistakes'; title: string; questions: ExamQuestionItem[] };

export const CourseQuestionsExperience = ({
  courseId,
  courseTitle,
  chapters,
  quizzes,
  hasFullAccess,
  isChapterAccessible,
  onRequestEnroll,
}: CourseQuestionsExperienceProps) => {
  const { language, dir } = useLanguage();
  const { user } = useAuth();
  const isRTL = language === 'ar';

  const [activeTab, setActiveTab] = useState<'sections' | 'random' | 'mistakes'>('sections');
  const [selectedQuizForPrompt, setSelectedQuizForPrompt] = useState<any | null>(null);
  const [activeExam, setActiveExam] = useState<ActiveExamSession | null>(null);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);

  // Random Exam Generator state
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const [randomQuestionLimit, setRandomQuestionLimit] = useState<number>(20);
  const [buildingRandom, setBuildingRandom] = useState(false);

  // Mistakes ("أغلاطي") state
  const [mistakes, setMistakes] = useState<StudentMistakeItem[]>(() =>
    getCourseMistakes(user?.id, courseId)
  );

  const refreshMistakes = () => {
    setMistakes(getCourseMistakes(user?.id, courseId));
  };

  useEffect(() => {
    refreshMistakes();
    const handler = () => refreshMistakes();
    window.addEventListener('josoor-mistakes-updated', handler);
    return () => window.removeEventListener('josoor-mistakes-updated', handler);
  }, [user?.id, courseId]);

  const interactiveQuizzes = useMemo(
    () => (quizzes || []).filter((q: any) => !q.quiz_type || q.quiz_type === 'interactive'),
    [quizzes]
  );

  // Fetch question counts per quiz so students see how many questions are in each exam & section
  const { data: quizQuestionCounts = {} } = useQuery({
    queryKey: ['course-quiz-question-counts', courseId, interactiveQuizzes.length],
    enabled: interactiveQuizzes.length > 0,
    queryFn: async () => {
      const ids = interactiveQuizzes.map((q: any) => q.id);
      const { data } = await supabase
        .from('quiz_questions' as any)
        .select('id, quiz_id')
        .in('quiz_id', ids);
      const counts: Record<string, number> = {};
      ((data as any[]) || []).forEach((r) => {
        counts[r.quiz_id] = (counts[r.quiz_id] || 0) + 1;
      });
      return counts;
    },
  });

  // Group interactive quizzes by chapter/section
  const sections = useMemo(() => {
    return (chapters || []).map((ch: any) => {
      const chQuizzes = interactiveQuizzes.filter((q: any) => q.chapter_id === ch.id);
      const totalQuestions = chQuizzes.reduce(
        (sum: number, q: any) => sum + (quizQuestionCounts[q.id] || 0),
        0
      );
      const accessible = hasFullAccess || isChapterAccessible(ch.id);
      return {
        chapter: ch,
        title: isRTL ? ch.title_ar || ch.title : ch.title || ch.title_ar,
        quizzes: chQuizzes,
        totalQuestions,
        accessible,
      };
    });
  }, [chapters, interactiveQuizzes, quizQuestionCounts, hasFullAccess, isChapterAccessible, isRTL]);

  const accessibleSectionsWithExams = useMemo(
    () => sections.filter((s) => s.accessible && s.quizzes.length > 0),
    [sections]
  );

  // Default select all accessible sections on first load for convenience
  useEffect(() => {
    if (selectedSectionIds.length === 0 && accessibleSectionsWithExams.length > 0) {
      setSelectedSectionIds(accessibleSectionsWithExams.map((s) => s.chapter.id));
    }
  }, [accessibleSectionsWithExams.length]);

  const toggleSection = (chapterId: string) => {
    setSelectedSectionIds((prev) =>
      prev.includes(chapterId) ? prev.filter((id) => id !== chapterId) : [...prev, chapterId]
    );
  };

  const selectedAvailableQuestionsCount = useMemo(() => {
    return sections
      .filter((s) => selectedSectionIds.includes(s.chapter.id))
      .reduce((sum, s) => sum + s.totalQuestions, 0);
  }, [sections, selectedSectionIds]);

  const handleStartRandomExam = async () => {
    if (!user) {
      toast.error(isRTL ? 'يرجى تسجيل الدخول أولاً' : 'Please log in first');
      onRequestEnroll?.();
      return;
    }
    if (selectedSectionIds.length === 0) {
      toast.error(isRTL ? 'اختر قسماً واحداً على الأقل لتوليد الامتحان العشوائي' : 'Select at least one section');
      return;
    }

    const chosenSections = sections.filter(
      (s) => selectedSectionIds.includes(s.chapter.id) && s.accessible
    );
    const chosenQuizzes = chosenSections.flatMap((s) =>
      s.quizzes.map((q: any) => ({ quiz: q, sectionTitle: s.title, chapterId: s.chapter.id }))
    );

    if (chosenQuizzes.length === 0) {
      toast.error(isRTL ? 'لا توجد امتحانات في الأقسام المحددة' : 'No exams in selected sections');
      return;
    }

    setBuildingRandom(true);
    try {
      const results = await Promise.all(
        chosenQuizzes.map(async ({ quiz, sectionTitle, chapterId }) => {
          const { data, error } = await supabase.rpc('get_quiz_questions_for_student', {
            _quiz_id: quiz.id,
          });
          if (error) throw error;
          const map = new Map<string, ExamQuestionItem>();
          for (const row of (data || []) as any[]) {
            if (!map.has(row.question_id)) {
              map.set(row.question_id, {
                id: row.question_id,
                quiz_id: quiz.id,
                chapter_id: chapterId,
                sectionTitle,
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
          return Array.from(map.values());
        })
      );

      const pool = results.flat();
      if (pool.length === 0) {
        toast.error(isRTL ? 'لا توجد أسئلة متاحة في الأقسام المختارة' : 'No questions available in selected sections');
        return;
      }

      // Fisher-Yates shuffle
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      const finalQuestions =
        randomQuestionLimit > 0 ? pool.slice(0, Math.min(randomQuestionLimit, pool.length)) : pool;

      setActiveExam({
        type: 'custom',
        mode: 'random',
        title: isRTL
          ? `امتحان عشوائي (${chosenSections.length} ${chosenSections.length === 1 ? 'قسم' : 'أقسام'})`
          : `Random Exam (${chosenSections.length} sections)`,
        questions: finalQuestions,
      });
    } catch (err) {
      console.error('Random exam build error:', err);
      toast.error(isRTL ? 'تعذر تجهيز الامتحان العشوائي، حاول مرة أخرى' : 'Failed to build random exam');
    } finally {
      setBuildingRandom(false);
    }
  };

  const handleStartMistakesRetake = () => {
    if (mistakes.length === 0) return;
    const mistakeQuestions: ExamQuestionItem[] = mistakes.map((m, idx) => ({
      id: m.questionId,
      quiz_id: m.quizId,
      chapter_id: m.chapterId,
      sectionTitle: m.sectionTitle,
      question: m.question,
      question_ar: m.question_ar,
      sort_order: idx,
      quiz_options: m.options,
    }));

    setActiveExam({
      type: 'custom',
      mode: 'mistakes',
      title: isRTL ? `إعادة امتحان أغلاطي (${mistakeQuestions.length} سؤال)` : `Retake My Mistakes (${mistakeQuestions.length})`,
      questions: mistakeQuestions,
    });
  };

  // Full-Screen Exam Overlay
  if (activeExam) {
    return (
      <div className="fixed inset-0 z-50 bg-background overflow-y-auto">
        {activeExam.type === 'single' ? (
          <QuizPlayer
            quizId={activeExam.quizId}
            courseId={courseId}
            mode="quiz"
            requireStartClick={false}
            onBack={() => {
              setActiveExam(null);
              refreshMistakes();
            }}
            onComplete={() => refreshMistakes()}
          />
        ) : (
          <QuizPlayer
            courseId={courseId}
            customQuestions={activeExam.questions}
            customTitle={activeExam.title}
            mode={activeExam.mode}
            requireStartClick={false}
            onBack={() => {
              setActiveExam(null);
              refreshMistakes();
            }}
            onComplete={() => refreshMistakes()}
          />
        )}
      </div>
    );
  }

  // Full-Screen Flashcards Overlay
  if (flashcardsOpen && mistakes.length > 0) {
    return (
      <MistakesFlashcards
        mistakes={mistakes}
        onMastered={(qId) => {
          if (user?.id) {
            markMistakeMastered(user.id, courseId, qId);
            refreshMistakes();
          }
        }}
        onClose={() => {
          setFlashcardsOpen(false);
          refreshMistakes();
        }}
      />
    );
  }

  return (
    <div className="space-y-6" dir={dir} id="questions-course-hub">
      <Card className="border-primary/25 overflow-hidden">
        <CardHeader className="bg-gradient-to-l from-emerald-500/10 via-primary/10 to-transparent border-b">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl sm:text-2xl">
                <ClipboardList className="w-6 h-6 text-primary" />
                {isRTL ? 'بنك الأسئلة والامتحانات الإلكترونية' : 'Question Bank & Electronic Exams'}
              </CardTitle>
              <CardDescription className="mt-1">
                {isRTL
                  ? `${sections.length} أقسام • ${interactiveQuizzes.length} امتحان إلكتروني • امتحان عشوائي ومراجعة الأغلاط بالبطاقات`
                  : `${sections.length} sections • ${interactiveQuizzes.length} electronic exams • Random exam & Mistakes flashcards`}
              </CardDescription>
            </div>
            <Badge className="bg-emerald-600 text-white font-bold px-3 py-1">
              {isRTL ? 'دورة أسئلة تفاعلية' : 'Interactive Questions Course'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="space-y-6">
            <TabsList className="grid grid-cols-1 sm:grid-cols-3 h-auto gap-1.5 p-1.5 bg-muted/70 rounded-2xl">
              <TabsTrigger value="sections" className="gap-2 py-3 rounded-xl font-bold text-sm">
                <FolderOpen className="w-4 h-4" />
                {isRTL ? 'الأقسام والامتحانات' : 'Sections & Exams'}
              </TabsTrigger>
              <TabsTrigger value="random" className="gap-2 py-3 rounded-xl font-bold text-sm">
                <Shuffle className="w-4 h-4" />
                {isRTL ? 'اعمل لي امتحان عشوائي' : 'Random Exam'}
              </TabsTrigger>
              <TabsTrigger value="mistakes" className="gap-2 py-3 rounded-xl font-bold text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                {isRTL ? 'أغلاطي' : 'My Mistakes'}
                {mistakes.length > 0 && (
                  <Badge className="bg-rose-500 text-white text-[11px] px-1.5 py-0 ms-1">
                    {mistakes.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: SECTIONS & EXAMS */}
            <TabsContent value="sections" className="space-y-4">
              {sections.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <ClipboardList className="w-12 h-12 mx-auto mb-3 opacity-35" />
                  <p className="font-semibold">
                    {isRTL ? 'لم تتم إضافة أقسام وامتحانات لهذه الدورة بعد' : 'No sections or exams added yet'}
                  </p>
                </div>
              ) : (
                <Accordion
                  type="multiple"
                  defaultValue={sections.map((s) => s.chapter.id)}
                  className="space-y-3"
                >
                  {sections.map((sec, sIdx) => (
                    <AccordionItem
                      key={sec.chapter.id}
                      value={sec.chapter.id}
                      className="border-2 rounded-2xl px-4 overflow-hidden bg-card"
                    >
                      <AccordionTrigger className="hover:no-underline py-4">
                        <div className="flex items-center gap-3.5 text-start w-full pe-2">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center font-black shrink-0 ${
                              sec.accessible
                                ? 'bg-primary/15 text-primary'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {sec.accessible ? sIdx + 1 : <Lock className="w-5 h-5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-base sm:text-lg truncate">{sec.title}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {sec.quizzes.length} {isRTL ? 'امتحان إلكتروني' : 'exams'}
                              {sec.totalQuestions > 0 && ` • ${sec.totalQuestions} ${isRTL ? 'سؤال' : 'questions'}`}
                            </p>
                          </div>
                        </div>
                      </AccordionTrigger>

                      <AccordionContent className="pb-4 pt-1 space-y-2.5">
                        {sec.quizzes.length === 0 ? (
                          <p className="text-xs text-muted-foreground py-3 text-center">
                            {isRTL ? 'لا توجد امتحانات في هذا القسم حالياً' : 'No exams in this section yet'}
                          </p>
                        ) : (
                          sec.quizzes.map((quiz: any) => {
                            const qTitle = isRTL ? quiz.title_ar || quiz.title : quiz.title || quiz.title_ar;
                            const qCount = quizQuestionCounts[quiz.id] || 0;
                            const isSelected = selectedQuizForPrompt?.id === quiz.id;

                            return (
                              <div
                                key={quiz.id}
                                onClick={() => {
                                  if (!sec.accessible) {
                                    toast.info(isRTL ? 'اشترك في الدورة لفتح الامتحانات' : 'Enroll to unlock exams');
                                    return;
                                  }
                                  setSelectedQuizForPrompt(isSelected ? null : quiz);
                                }}
                                className={`rounded-xl border-2 p-4 transition-all cursor-pointer ${
                                  !sec.accessible
                                    ? 'opacity-65 bg-muted/30 border-border'
                                    : isSelected
                                      ? 'border-primary bg-primary/10 shadow-md'
                                      : 'border-border hover:border-primary/50 hover:bg-muted/40'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div
                                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                        sec.accessible
                                          ? 'bg-emerald-500/15 text-emerald-500'
                                          : 'bg-muted text-muted-foreground'
                                      }`}
                                    >
                                      {sec.accessible ? (
                                        <HelpCircle className="w-5 h-5" />
                                      ) : (
                                        <Lock className="w-4 h-4" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-bold text-sm sm:text-base truncate">{qTitle}</p>
                                      <p className="text-xs text-muted-foreground">
                                        {qCount > 0
                                          ? `${qCount} ${isRTL ? 'سؤال إلكتروني' : 'questions'}`
                                          : isRTL
                                            ? 'امتحان إلكتروني'
                                            : 'Electronic exam'}
                                      </p>
                                    </div>
                                  </div>

                                  {sec.accessible ? (
                                    <Button
                                      size="sm"
                                      className="btn-gold font-bold gap-1.5 px-4"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveExam({ type: 'single', quizId: quiz.id, title: qTitle });
                                      }}
                                    >
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                      {isRTL ? 'ادخل الامتحان' : 'Enter Exam'}
                                    </Button>
                                  ) : (
                                    <Badge variant="outline" className="gap-1 text-xs">
                                      <Lock className="w-3 h-3" />
                                      {isRTL ? 'مغلق' : 'Locked'}
                                    </Badge>
                                  )}
                                </div>

                                {/* Expanded "ادخل الامتحان" confirmation strip when user clicks the exam card */}
                                {isSelected && sec.accessible && (
                                  <div className="mt-3 pt-3 border-t border-primary/20 flex flex-wrap items-center justify-between gap-3">
                                    <span className="text-xs text-muted-foreground">
                                      {isRTL
                                        ? 'سيفتح الامتحان بوضع ملء الشاشة مع خيارات كبيرة وواضحة.'
                                        : 'Exam will open in full-screen mode with spacious options.'}
                                    </span>
                                    <Button
                                      size="default"
                                      className="btn-gold font-black gap-2 shadow-md"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveExam({ type: 'single', quizId: quiz.id, title: qTitle });
                                      }}
                                    >
                                      <Play className="w-4 h-4 fill-current" />
                                      {isRTL ? 'ادخل الامتحان الآن' : 'Enter Exam Now'}
                                    </Button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              )}
            </TabsContent>

            {/* TAB 2: RANDOM EXAM GENERATOR */}
            <TabsContent value="random" className="space-y-5">
              {!hasFullAccess && accessibleSectionsWithExams.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed p-10 text-center space-y-3">
                  <Lock className="w-12 h-12 mx-auto text-muted-foreground/50" />
                  <h3 className="text-lg font-bold">
                    {isRTL ? 'اشترك في الدورة لتوليد امتحانات عشوائية' : 'Enroll to generate random exams'}
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    {isRTL
                      ? 'بعد الاشتراك يمكنك تحديد الأقسام التي تريدها وسيقوم النظام بإنشاء امتحان عشوائي فوري من أسئلتها.'
                      : 'Once enrolled, pick any combination of sections to generate an instant randomized exam.'}
                  </p>
                  {onRequestEnroll && (
                    <Button onClick={onRequestEnroll} className="btn-gold font-bold">
                      {isRTL ? 'اشترك الآن' : 'Enroll Now'}
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-black flex items-center gap-2">
                        <Shuffle className="w-5 h-5 text-primary" />
                        {isRTL ? 'اختر الأقسام الداخلة في الامتحان العشوائي' : 'Select Sections for Your Random Exam'}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {isRTL
                          ? 'سيجمع النظام الأسئلة من جميع الأقسام المحددة ويخلطها عشوائياً لك في امتحان واحد.'
                          : 'The system will pool and shuffle questions from your selected sections.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setSelectedSectionIds(accessibleSectionsWithExams.map((s) => s.chapter.id))
                        }
                      >
                        {isRTL ? 'تحديد الكل' : 'Select All'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedSectionIds([])}
                      >
                        {isRTL ? 'إلغاء الكل' : 'Clear'}
                      </Button>
                    </div>
                  </div>

                  {/* Sections Checklist Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {sections.map((sec) => {
                      const disabled = !sec.accessible || sec.quizzes.length === 0;
                      const checked = selectedSectionIds.includes(sec.chapter.id);
                      return (
                        <button
                          key={sec.chapter.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleSection(sec.chapter.id)}
                          className={`text-start p-4 rounded-2xl border-2 transition-all flex items-center gap-3.5 ${
                            disabled
                              ? 'opacity-50 cursor-not-allowed border-border bg-muted/20'
                              : checked
                                ? 'border-primary bg-primary/10 shadow-sm'
                                : 'border-border hover:border-primary/50 bg-card'
                          }`}
                        >
                          <Checkbox checked={checked} disabled={disabled} className="pointer-events-none" />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-sm sm:text-base truncate">{sec.title}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {sec.quizzes.length} {isRTL ? 'امتحان' : 'exams'} • {sec.totalQuestions}{' '}
                              {isRTL ? 'سؤال' : 'questions'}
                            </p>
                          </div>
                          {!sec.accessible && <Lock className="w-4 h-4 text-muted-foreground shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Question Count Picker */}
                  <div className="rounded-2xl border bg-muted/30 p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold">
                        {isRTL ? 'عدد الأسئلة في الامتحان العشوائي:' : 'Number of Questions:'}
                      </span>
                      <Badge variant="secondary" className="text-xs font-bold">
                        {isRTL
                          ? `المتاح في الأقسام المختارة: ${selectedAvailableQuestionsCount} سؤال`
                          : `Available: ${selectedAvailableQuestionsCount} questions`}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[10, 20, 30, 50, 0].map((count) => (
                        <Button
                          key={count}
                          type="button"
                          variant={randomQuestionLimit === count ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setRandomQuestionLimit(count)}
                          className="font-bold px-4"
                        >
                          {count === 0
                            ? isRTL
                              ? 'كل الأسئلة'
                              : 'All Questions'
                            : `${count} ${isRTL ? 'سؤال' : 'Q'}`}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <Button
                    size="lg"
                    disabled={buildingRandom || selectedSectionIds.length === 0}
                    onClick={handleStartRandomExam}
                    className="w-full h-14 text-base sm:text-lg font-black btn-gold shadow-lg gap-2.5"
                  >
                    {buildingRandom ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        {isRTL ? 'جاري تجهيز الامتحان العشوائي...' : 'Generating Random Exam...'}
                      </>
                    ) : (
                      <>
                        <Shuffle className="w-5 h-5" />
                        {isRTL ? 'ابدأ الامتحان العشوائي الآن' : 'Start Random Exam Now'}
                      </>
                    )}
                  </Button>
                </div>
              )}
            </TabsContent>

            {/* TAB 3: MY MISTAKES ("أغلاطي") — RETAKE + FLASHCARDS */}
            <TabsContent value="mistakes" className="space-y-5">
              {mistakes.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-emerald-500/30 bg-emerald-500/5 p-10 text-center space-y-3">
                  <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-500" />
                  <h3 className="text-xl font-black">
                    {isRTL ? 'ممتاز! لا توجد أغلاط مسجلة حالياً 🎉' : 'Great job! No mistakes recorded yet'}
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    {isRTL
                      ? 'أي سؤال تخطئ فيه في امتحانات الأقسام أو الامتحان العشوائي سيُحفظ هنا تلقائياً لتتمكن من إعادة اختباره أو دراسته كبطاقات تعليمية.'
                      : 'Any question you miss in section exams or random exams will automatically appear here for retakes and flashcards.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Top Dual Action Banner: Retake Exam + Learning Flashcards */}
                  <div className="rounded-2xl border-2 border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-card to-emerald-500/5 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-black flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-amber-500" />
                          {isRTL
                            ? `لديك ${mistakes.length} ${mistakes.length === 1 ? 'سؤال خاطئ' : 'أسئلة خاطئة'} للمراجعة`
                            : `You have ${mistakes.length} mistakes to master`}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {isRTL
                            ? 'عند الإجابة الصحيحة على أي سؤال في إعادة الامتحان أو الضغط على «أتقنته» بالبطاقات، يُزال تلقائياً من أغلاطك.'
                            : 'Answering correctly in a retake or marking mastered in flashcards automatically removes it from your mistakes.'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Button
                        size="lg"
                        onClick={handleStartMistakesRetake}
                        className="h-13 btn-gold font-black gap-2 text-base shadow-md"
                      >
                        <RotateCcw className="w-5 h-5" />
                        {isRTL ? 'إعادة امتحان أغلاطي' : 'Retake Mistakes Exam'}
                      </Button>

                      <Button
                        size="lg"
                        variant="outline"
                        onClick={() => setFlashcardsOpen(true)}
                        className="h-13 border-2 border-emerald-500/50 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 font-black gap-2 text-base"
                      >
                        <Layers className="w-5 h-5" />
                        {isRTL ? 'مراجعة كبطاقات تعليمية (Flashcards)' : 'Study as Flashcards'}
                      </Button>
                    </div>
                  </div>

                  {/* Mistakes List */}
                  <div className="space-y-3">
                    {mistakes.map((m, idx) => {
                      const correctOpt = (m.options || []).find((o) => o.id === m.correctOptionId);
                      return (
                        <div
                          key={m.questionId}
                          className="rounded-2xl border bg-card p-4 sm:p-5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline" className="font-mono text-xs">
                                  #{idx + 1}
                                </Badge>
                                {m.sectionTitle && (
                                  <Badge variant="secondary" className="text-xs">
                                    {m.sectionTitle}
                                  </Badge>
                                )}
                                <Badge variant="outline" className="text-xs border-rose-400/50 text-rose-500">
                                  {isRTL ? `أخطأت فيه ${m.wrongCount} مرة` : `Missed ${m.wrongCount}x`}
                                </Badge>
                              </div>
                              <p className="font-bold text-base leading-relaxed">
                                <MathText text={isRTL ? m.question_ar || m.question : m.question || m.question_ar} />
                              </p>
                              {correctOpt && (
                                <p className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                                  <Check className="w-4 h-4 shrink-0" />
                                  <span>
                                    {isRTL ? 'الإجابة الصحيحة:' : 'Correct:'}{' '}
                                    <MathText
                                      text={
                                        isRTL
                                          ? correctOpt.option_text_ar || correctOpt.option_text
                                          : correctOpt.option_text || correctOpt.option_text_ar
                                      }
                                    />
                                  </span>
                                </p>
                              )}
                            </div>

                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                if (user?.id) {
                                  markMistakeMastered(user.id, courseId, m.questionId);
                                  refreshMistakes();
                                  toast.success(isRTL ? 'تمت إزالة السؤال من أغلاطك' : 'Marked as mastered');
                                }
                              }}
                              className="text-emerald-600 hover:bg-emerald-500/10 gap-1.5 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {isRTL ? 'أتقنته' : 'Mastered'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};
