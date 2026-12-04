import { useQuery } from '@tanstack/react-query';
import { useLanguage } from '@/contexts/LanguageContext';
import { TeacherCard } from '@/components/teachers/TeacherCard';
import { fetchPublicTeacherCards } from '@/lib/teacherCards';

/** Home page: the teachers an admin chose to show (teacher_cards.is_visible). Hidden when none. */
export default function TeachersSection() {
  const { language } = useLanguage();
  const isRTL = language === 'ar';
  const { data: cards = [] } = useQuery({
    queryKey: ['public-teacher-cards'],
    queryFn: fetchPublicTeacherCards,
    staleTime: 5 * 60 * 1000,
  });

  if (!cards.length) return null;

  return (
    <section
      id="teachers"
      dir={isRTL ? 'rtl' : 'ltr'}
      className="relative overflow-hidden bg-[linear-gradient(180deg,hsl(162_55%_7%)_0%,hsl(168_50%_11%)_100%)] py-20"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(43_82%_56%/0.5)] to-transparent"
      />
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            {isRTL ? 'معلمونا' : 'Our teachers'}
          </h2>
          <p className="mt-3 text-[hsl(155_12%_72%)]">
            {isRTL
              ? 'نخبة من المعلمين يشرحون موادك الجامعية خطوة بخطوة'
              : 'Teachers who walk you through your university courses step by step'}
          </p>
        </div>
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {cards.map((c) => (
            <TeacherCard key={c.instructor_id} card={c} coursesCount={c.courses_count} isRTL={isRTL} />
          ))}
        </div>
      </div>
    </section>
  );
}
