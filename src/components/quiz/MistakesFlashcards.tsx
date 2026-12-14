import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  RotateCw,
  Shuffle,
  Sparkles,
  X,
  Trophy,
  Layers,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { StudentMistakeItem } from '@/lib/studentMistakesService';

interface MistakesFlashcardsProps {
  mistakes: StudentMistakeItem[];
  onMastered: (questionId: string) => void;
  onClose: () => void;
}

const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const ENGLISH_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const MistakesFlashcards = ({
  mistakes,
  onMastered,
  onClose,
}: MistakesFlashcardsProps) => {
  const { language, dir } = useLanguage();
  const isRTL = language === 'ar';

  const [deck, setDeck] = useState<StudentMistakeItem[]>(mistakes);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredCount, setMasteredCount] = useState(0);

  const current = deck[index];
  const letters = isRTL ? ARABIC_LETTERS : ENGLISH_LETTERS;

  const handleShuffle = () => {
    const copy = [...deck];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setDeck(copy);
    setIndex(0);
    setFlipped(false);
  };

  const handleNext = () => {
    setFlipped(false);
    setIndex((prev) => (prev + 1 < deck.length ? prev + 1 : 0));
  };

  const handlePrev = () => {
    setFlipped(false);
    setIndex((prev) => (prev - 1 >= 0 ? prev - 1 : deck.length - 1));
  };

  const handleMarkMastered = () => {
    if (!current) return;
    onMastered(current.questionId);
    setMasteredCount((c) => c + 1);
    const nextDeck = deck.filter((m) => m.questionId !== current.questionId);
    setDeck(nextDeck);
    setFlipped(false);
    setIndex((prev) => (nextDeck.length === 0 ? 0 : Math.min(prev, nextDeck.length - 1)));
  };

  if (deck.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-background/98 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center" dir={dir}>
        <div className="max-w-md w-full rounded-3xl border bg-card p-8 shadow-2xl space-y-5">
          <div className="w-20 h-20 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
            <Trophy className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-black">
            {isRTL ? 'أحسنت! أتقنت جميع بطاقات أغلاطك 🎉' : 'Awesome! You mastered all cards!'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isRTL
              ? `تمت إزالة ${masteredCount} بطاقة من قائمة أغلاطك بعد إتقانها.`
              : `Mastered ${masteredCount} cards from your mistakes deck.`}
          </p>
          <Button onClick={onClose} size="lg" className="w-full btn-gold font-bold text-base">
            {isRTL ? 'العودة إلى الدورة' : 'Back to Course'}
          </Button>
        </div>
      </div>
    );
  }

  const progress = Math.round(((index + 1) / deck.length) * 100);
  const sortedOptions = [...(current.options || [])].sort((a, b) => a.sort_order - b.sort_order);
  const correctOpt = sortedOptions.find((o) => o.id === current.correctOptionId);
  const wrongOpt = sortedOptions.find((o) => o.id === current.lastSelectedOptionId && o.id !== current.correctOptionId);

  return (
    <div
      className="fixed inset-0 z-50 bg-background flex flex-col min-h-screen overflow-y-auto"
      dir={dir}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur px-4 sm:px-8 py-4">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onClose} className="gap-1.5">
              <X className="w-4 h-4" />
              {isRTL ? 'إغلاق' : 'Close'}
            </Button>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-500" />
              <span className="font-black text-base sm:text-lg">
                {isRTL ? 'بطاقات أغلاطي التعليمية' : 'My Mistakes Flashcards'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-sm px-3 py-1">
              {index + 1} / {deck.length}
            </Badge>
            <Button variant="outline" size="sm" onClick={handleShuffle} className="gap-1.5">
              <Shuffle className="w-4 h-4" />
              <span className="hidden sm:inline">{isRTL ? 'خلط البطاقات' : 'Shuffle'}</span>
            </Button>
          </div>
        </div>
        <div className="max-w-5xl mx-auto mt-3">
          <Progress value={progress} className="h-2" />
        </div>
      </header>

      {/* Main Flashcard Stage */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 max-w-4xl w-full mx-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${current.questionId}-${flipped ? 'back' : 'front'}`}
            initial={{ opacity: 0, rotateY: flipped ? -18 : 18, scale: 0.98 }}
            animate={{ opacity: 1, rotateY: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            onClick={() => setFlipped((f) => !f)}
            className={`w-full min-h-[420px] sm:min-h-[470px] rounded-3xl border-2 p-6 sm:p-10 shadow-xl cursor-pointer flex flex-col justify-between transition-colors ${
              flipped
                ? 'border-emerald-500/60 bg-gradient-to-br from-emerald-500/10 via-card to-card'
                : 'border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-card to-card hover:border-amber-500/70'
            }`}
          >
            {/* Card Top Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  className={
                    flipped
                      ? 'bg-emerald-600 text-white font-bold px-3 py-1'
                      : 'bg-amber-500 text-white font-bold px-3 py-1'
                  }
                >
                  {flipped
                    ? isRTL
                      ? 'الإجابة الصحيحة'
                      : 'Correct Answer'
                    : isRTL
                      ? 'السؤال (اضغط لقلب البطاقة)'
                      : 'Question (Tap to Flip)'}
                </Badge>
                {current.sectionTitle && (
                  <Badge variant="secondary" className="text-xs">
                    {current.sectionTitle}
                  </Badge>
                )}
              </div>
              <Badge variant="outline" className="text-xs border-rose-400/50 text-rose-500">
                {isRTL ? `تكرر الخطأ ${current.wrongCount} مرة` : `Missed ${current.wrongCount}x`}
              </Badge>
            </div>

            {/* Card Body */}
            {!flipped ? (
              <div className="my-auto py-6 space-y-6">
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold leading-relaxed text-center">
                  {isRTL ? current.question_ar || current.question : current.question || current.question_ar}
                </h2>

                {sortedOptions.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {sortedOptions.map((opt, oi) => (
                      <div
                        key={opt.id}
                        className="flex items-center gap-3 p-4 rounded-2xl border bg-background/80 text-base sm:text-lg font-medium"
                      >
                        <span className="w-8 h-8 rounded-xl bg-primary/15 text-primary font-black flex items-center justify-center shrink-0">
                          {letters[oi] || oi + 1}
                        </span>
                        <span className="leading-snug">
                          {isRTL ? opt.option_text_ar || opt.option_text : opt.option_text || opt.option_text_ar}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="my-auto py-6 space-y-6">
                <p className="text-base sm:text-lg text-muted-foreground font-semibold text-center">
                  {isRTL ? current.question_ar || current.question : current.question || current.question_ar}
                </p>

                {/* Highlighted Correct Answer */}
                <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-500/15 p-6 sm:p-7 space-y-2 text-center">
                  <div className="inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    {isRTL ? 'الإجابة الصحيحة:' : 'Correct Answer:'}
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-foreground leading-relaxed">
                    {correctOpt
                      ? isRTL
                        ? correctOpt.option_text_ar || correctOpt.option_text
                        : correctOpt.option_text || correctOpt.option_text_ar
                      : isRTL
                        ? 'راجع الإجابة في الامتحان'
                        : 'Review in exam'}
                  </p>
                </div>

                {/* Previous Wrong Pick */}
                {wrongOpt && (
                  <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-center gap-2.5 text-sm sm:text-base">
                    <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                    <span className="text-muted-foreground">
                      {isRTL ? 'اختيارك السابق:' : 'Your previous pick:'}
                    </span>
                    <span className="font-bold text-rose-600 dark:text-rose-400 line-through">
                      {isRTL ? wrongOpt.option_text_ar || wrongOpt.option_text : wrongOpt.option_text || wrongOpt.option_text_ar}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Flip Hint Footer */}
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm text-muted-foreground pt-2 border-t border-border/50">
              <RotateCw className="w-4 h-4" />
              <span>
                {flipped
                  ? isRTL
                    ? 'اضغط في أي مكان بالبطاقة للعودة إلى السؤال'
                    : 'Click card to see question again'
                  : isRTL
                    ? 'اضغط في أي مكان بالبطاقة لكشف الإجابة الصحيحة'
                    : 'Click anywhere on card to reveal the answer'}
              </span>
            </div>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Controls Bar */}
      <footer className="sticky bottom-0 z-20 border-t bg-card/95 backdrop-blur px-4 sm:px-8 py-4">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="lg" onClick={handlePrev} className="gap-2 h-12 px-5">
            {isRTL ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
            {isRTL ? 'السابق' : 'Previous'}
          </Button>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setFlipped((f) => !f)}
              className="gap-2 h-12 px-5 font-bold"
            >
              <RotateCw className="w-4 h-4" />
              {flipped
                ? isRTL
                  ? 'عرض السؤال'
                  : 'Show Question'
                : isRTL
                  ? 'إظهار الإجابة'
                  : 'Reveal Answer'}
            </Button>

            <Button
              size="lg"
              onClick={handleMarkMastered}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 h-12 px-6 font-bold shadow-md"
            >
              <Sparkles className="w-4 h-4" />
              {isRTL ? 'أتقنته (إزالة من أغلاطي)' : 'Got It (Remove)'}
            </Button>
          </div>

          <Button variant="outline" size="lg" onClick={handleNext} className="gap-2 h-12 px-5">
            {isRTL ? 'التالي' : 'Next'}
            {isRTL ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
          </Button>
        </div>
      </footer>
    </div>
  );
};
