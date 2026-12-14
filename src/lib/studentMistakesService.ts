export interface MistakeOption {
  id: string;
  option_text: string;
  option_text_ar: string;
  sort_order: number;
}

export interface StudentMistakeItem {
  questionId: string;
  quizId: string;
  courseId: string;
  chapterId?: string | null;
  sectionTitle?: string;
  question: string;
  question_ar: string;
  options: MistakeOption[];
  correctOptionId: string | null;
  lastSelectedOptionId: string | null;
  wrongCount: number;
  updatedAt: string;
}

export interface ExamQuestionItem {
  id: string;
  quiz_id?: string;
  chapter_id?: string | null;
  sectionTitle?: string;
  question: string;
  question_ar: string;
  sort_order: number;
  quiz_options: MistakeOption[];
}

export interface ExamReviewItem {
  questionId: string;
  isCorrect: boolean;
  correctOptionId: string | null;
  selectedOptionId: string | null;
}

function storageKey(userId: string, courseId: string): string {
  return `josoor_student_mistakes_v1_${userId}_${courseId}`;
}

export function getCourseMistakes(userId: string | undefined | null, courseId: string | undefined | null): StudentMistakeItem[] {
  if (!userId || !courseId) return [];
  try {
    const raw = localStorage.getItem(storageKey(userId, courseId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudentMistakeItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCourseMistakes(userId: string, courseId: string, items: StudentMistakeItem[]): void {
  try {
    localStorage.setItem(storageKey(userId, courseId), JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('josoor-mistakes-updated', { detail: { userId, courseId } }));
  } catch {
    // ignore storage quota errors
  }
}

export function recordExamReview(params: {
  userId: string | undefined | null;
  courseId: string | undefined | null;
  defaultQuizId?: string;
  defaultChapterId?: string | null;
  defaultSectionTitle?: string;
  questions: ExamQuestionItem[];
  review: ExamReviewItem[];
}): { added: number; mastered: number; totalMistakes: number } {
  const { userId, courseId, defaultQuizId, defaultChapterId, defaultSectionTitle, questions, review } = params;
  if (!userId || !courseId || !Array.isArray(review) || review.length === 0) {
    return { added: 0, mastered: 0, totalMistakes: 0 };
  }

  const existing = getCourseMistakes(userId, courseId);
  const map = new Map<string, StudentMistakeItem>(existing.map((m) => [m.questionId, m]));
  const qMap = new Map<string, ExamQuestionItem>(questions.map((q) => [q.id, q]));

  let added = 0;
  let mastered = 0;
  const now = new Date().toISOString();

  for (const rev of review) {
    const q = qMap.get(rev.questionId);
    if (rev.isCorrect) {
      if (map.has(rev.questionId)) {
        map.delete(rev.questionId);
        mastered++;
      }
    } else if (q) {
      const prev = map.get(rev.questionId);
      map.set(rev.questionId, {
        questionId: q.id,
        quizId: q.quiz_id || defaultQuizId || prev?.quizId || '',
        courseId,
        chapterId: q.chapter_id ?? defaultChapterId ?? prev?.chapterId ?? null,
        sectionTitle: q.sectionTitle || defaultSectionTitle || prev?.sectionTitle || '',
        question: q.question || '',
        question_ar: q.question_ar || '',
        options: (q.quiz_options || []).map((o) => ({
          id: o.id,
          option_text: o.option_text || '',
          option_text_ar: o.option_text_ar || '',
          sort_order: o.sort_order ?? 0,
        })),
        correctOptionId: rev.correctOptionId ?? prev?.correctOptionId ?? null,
        lastSelectedOptionId: rev.selectedOptionId ?? null,
        wrongCount: (prev?.wrongCount || 0) + 1,
        updatedAt: now,
      });
      added++;
    }
  }

  const next = Array.from(map.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  saveCourseMistakes(userId, courseId, next);
  return { added, mastered, totalMistakes: next.length };
}

export function markMistakeMastered(userId: string, courseId: string, questionId: string): StudentMistakeItem[] {
  const next = getCourseMistakes(userId, courseId).filter((m) => m.questionId !== questionId);
  saveCourseMistakes(userId, courseId, next);
  return next;
}

export function clearCourseMistakes(userId: string, courseId: string): void {
  saveCourseMistakes(userId, courseId, []);
}
