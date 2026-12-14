import { describe, it, expect, beforeEach } from 'vitest';
import {
  getCourseMistakes,
  recordExamReview,
  markMistakeMastered,
  clearCourseMistakes,
  type ExamQuestionItem,
} from './studentMistakesService';

const sampleQuestions: ExamQuestionItem[] = [
  {
    id: 'q1',
    quiz_id: 'quiz-1',
    chapter_id: 'ch-1',
    sectionTitle: 'القسم الأول',
    question: 'What is ATP?',
    question_ar: 'ما هو جزيء الطاقة ATP؟',
    sort_order: 0,
    quiz_options: [
      { id: 'o1', option_text: 'Energy', option_text_ar: 'طاقة', sort_order: 0 },
      { id: 'o2', option_text: 'Lipid', option_text_ar: 'دهن', sort_order: 1 },
    ],
  },
  {
    id: 'q2',
    quiz_id: 'quiz-1',
    chapter_id: 'ch-1',
    sectionTitle: 'القسم الأول',
    question: 'pH of water?',
    question_ar: 'الرقم الهيدروجيني للماء؟',
    sort_order: 1,
    quiz_options: [
      { id: 'o3', option_text: '7', option_text_ar: '7', sort_order: 0 },
      { id: 'o4', option_text: '2', option_text_ar: '2', sort_order: 1 },
    ],
  },
];

describe('studentMistakesService', () => {
  const userId = 'user-test-1';
  const courseId = 'course-test-1';

  beforeEach(() => {
    clearCourseMistakes(userId, courseId);
  });

  it('records wrong answers and removes questions once answered correctly', () => {
    const first = recordExamReview({
      userId,
      courseId,
      questions: sampleQuestions,
      review: [
        { questionId: 'q1', isCorrect: false, correctOptionId: 'o1', selectedOptionId: 'o2' },
        { questionId: 'q2', isCorrect: true, correctOptionId: 'o3', selectedOptionId: 'o3' },
      ],
    });
    expect(first.added).toBe(1);
    expect(first.totalMistakes).toBe(1);

    const saved = getCourseMistakes(userId, courseId);
    expect(saved).toHaveLength(1);
    expect(saved[0].questionId).toBe('q1');
    expect(saved[0].correctOptionId).toBe('o1');
    expect(saved[0].wrongCount).toBe(1);

    // Retake and get q1 right -> mastered & removed!
    const second = recordExamReview({
      userId,
      courseId,
      questions: sampleQuestions,
      review: [
        { questionId: 'q1', isCorrect: true, correctOptionId: 'o1', selectedOptionId: 'o1' },
      ],
    });
    expect(second.mastered).toBe(1);
    expect(second.totalMistakes).toBe(0);
    expect(getCourseMistakes(userId, courseId)).toHaveLength(0);
  });

  it('marks single mistake mastered manually from flashcards', () => {
    recordExamReview({
      userId,
      courseId,
      questions: sampleQuestions,
      review: [
        { questionId: 'q1', isCorrect: false, correctOptionId: 'o1', selectedOptionId: 'o2' },
        { questionId: 'q2', isCorrect: false, correctOptionId: 'o3', selectedOptionId: 'o4' },
      ],
    });
    expect(getCourseMistakes(userId, courseId)).toHaveLength(2);
    markMistakeMastered(userId, courseId, 'q1');
    expect(getCourseMistakes(userId, courseId).map((m) => m.questionId)).toEqual(['q2']);
  });
});
