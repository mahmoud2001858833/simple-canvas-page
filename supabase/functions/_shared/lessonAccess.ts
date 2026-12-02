// Server copy of src/lib/installmentAccess.ts plus the lesson rule from LessonViewer, so the
// video functions unlock exactly the chapters the lesson page shows as unlocked.
// Keep the two in sync (lessonAccess.test.ts pins the behaviour).

export interface AccessChapter {
  id: string;
  sort_order?: number | null;
}

export interface AccessLesson {
  id?: string;
  chapter_id?: string | null;
  is_preview?: boolean | null;
}

export function paidChapterWeights(chapters: AccessChapter[], lessons: AccessLesson[]) {
  const weights = new Map<string, number>();
  for (const l of lessons) {
    if (!l.chapter_id || l.is_preview) continue;
    weights.set(l.chapter_id, (weights.get(l.chapter_id) || 0) + 1);
  }
  return [...chapters]
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .filter((ch) => weights.has(ch.id))
    .map((ch) => ({ id: ch.id, weight: weights.get(ch.id) as number }));
}

export function unlockedChapterCount(paidPercentage: number, weights: number[]): number {
  const n = weights.length;
  const pct = Number(paidPercentage) || 0;
  if (n === 0 || pct <= 0) return 0;
  if (pct >= 100) return n;

  const total = weights.reduce((s, w) => s + w, 0);
  const target = (pct / 100) * total;

  let best = 1;
  let bestDiff = Infinity;
  let cum = 0;
  for (let k = 1; k <= Math.max(1, n - 1); k++) {
    cum += weights[k - 1];
    const diff = Math.abs(cum - target);
    if (diff < bestDiff - 1e-9) {
      best = k;
      bestDiff = diff;
    }
  }
  return Math.min(best, n);
}

export function unlockedChapterIds(
  paidPercentage: number,
  chapters: AccessChapter[],
  lessons: AccessLesson[],
  legacyChapters?: number | null,
): Set<string> {
  const paid = paidChapterWeights(chapters, lessons);
  const k = Math.max(
    unlockedChapterCount(paidPercentage, paid.map((c) => c.weight)),
    paidPercentage > 0 ? Number(legacyChapters) || 0 : 0,
  );
  return new Set(paid.slice(0, k).map((c) => c.id));
}

export function effectivePaidPercentage(
  enrollmentPercentage: number,
  paidPayments: { installment_plan?: Record<string, unknown> | null }[],
): number {
  let pct = Number(enrollmentPercentage) || 0;
  for (const p of paidPayments) {
    const plan = p.installment_plan;
    const planPct = plan ? Number(plan.new_paid_percentage || 0) : 100;
    pct = Math.max(pct, planPct);
  }
  return pct >= 99.5 ? 100 : Math.min(100, pct);
}

/**
 * Whether a (non-privileged) student who already passed the course-level access check may
 * watch this lesson: previews always, otherwise the lesson's chapter must be unlocked by
 * what they paid. Lessons without a chapter follow the lesson page (accessible).
 */
export function canWatchLesson(input: {
  lesson: AccessLesson;
  enrollment: { status?: string | null; paid_percentage?: number | null; legacy_unlocked_chapters?: number | null } | null;
  paidPayments: { installment_plan?: Record<string, unknown> | null }[];
  chapters: AccessChapter[];
  lessons: AccessLesson[];
}): boolean {
  const { lesson, enrollment } = input;
  if (lesson.is_preview) return true;
  const pct = effectivePaidPercentage(
    enrollment?.status === "active" ? Number(enrollment?.paid_percentage ?? 100) : 0,
    input.paidPayments,
  );
  if (pct >= 100) return true;
  if (!lesson.chapter_id) return true;
  // Chapters made only of preview lessons are free.
  const chapterLessons = input.lessons.filter((l) => l.chapter_id === lesson.chapter_id);
  if (chapterLessons.length > 0 && chapterLessons.every((l) => l.is_preview)) return true;
  return unlockedChapterIds(pct, input.chapters, input.lessons, enrollment?.legacy_unlocked_chapters)
    .has(lesson.chapter_id);
}
