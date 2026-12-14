import { Link } from 'react-router-dom';
import { BookOpen, Award, GraduationCap, ArrowLeft, ArrowRight } from 'lucide-react';
import type { TeacherCardData } from '@/lib/teacherCards';

interface Props {
  card: TeacherCardData;
  coursesCount?: number;
  isRTL?: boolean;
  className?: string;
}

/**
 * The teacher's public card. The photo sits inside an arch, echoing the bridge in the
 * Josoorkom logo. Designed for the dark emerald + gold brand surfaces (theme-josoor).
 */
export function TeacherCard({ card, coursesCount, isRTL = true, className = '' }: Props) {
  const name = (isRTL ? card.display_name_ar || card.display_name : card.display_name || card.display_name_ar) || (isRTL ? 'اسم المعلم' : 'Teacher name');
  const headline = isRTL ? card.headline_ar || card.headline : card.headline || card.headline_ar;
  const bio = isRTL ? card.bio_ar || card.bio : card.bio || card.bio_ar;
  const initial = name.trim().charAt(0) || 'م';

  return (
    <article
      dir={isRTL ? 'rtl' : 'ltr'}
      className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border border-[hsl(43_82%_56%/0.22)] bg-[linear-gradient(165deg,hsl(163_45%_11%)_0%,hsl(165_50%_7%)_100%)] text-[hsl(150_20%_95%)] shadow-[0_18px_40px_-24px_hsl(43_82%_40%/0.55)] transition-transform duration-300 hover:-translate-y-1 ${className}`}
    >
      <div className="relative px-6 pt-7">
        {/* the arch (bridge) frame */}
        <div className="relative mx-auto aspect-[4/5] w-full max-w-[13rem] overflow-hidden rounded-t-full rounded-b-2xl bg-[hsl(164_35%_15%)] ring-1 ring-[hsl(43_82%_56%/0.55)] ring-offset-4 ring-offset-[hsl(163_45%_11%)]">
          {card.photo_url ? (
            <img
              src={card.photo_url}
              alt={name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_35%,hsl(158_45%_22%),hsl(164_40%_12%))]">
              <span className="text-6xl font-bold text-[hsl(43_82%_62%)]">{initial}</span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[hsl(165_50%_7%/0.75)] to-transparent" />
        </div>
      </div>

      <div className="flex flex-1 flex-col px-6 pb-6 pt-5 text-center">
        <h3 className="text-xl font-bold leading-snug">{name}</h3>
        {headline && (
          <p className="mt-1 text-sm font-medium text-[hsl(43_82%_64%)]">{headline}</p>
        )}

        {card.subjects.length > 0 && (
          <ul className="mt-4 flex flex-wrap justify-center gap-1.5">
            {card.subjects.map((s) => (
              <li
                key={s}
                className="rounded-full border border-[hsl(158_40%_30%)] bg-[hsl(160_40%_14%)] px-2.5 py-0.5 text-xs text-[hsl(150_20%_88%)]"
              >
                {s}
              </li>
            ))}
          </ul>
        )}

        {bio && (
          <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[hsl(155_12%_72%)]">{bio}</p>
        )}

        <div className="mt-auto flex items-center justify-center gap-5 pt-5 text-xs text-[hsl(155_12%_72%)]">
          {card.years_experience !== null && card.years_experience !== undefined && card.years_experience > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Award className="h-4 w-4 text-[hsl(43_82%_60%)]" />
              {isRTL ? `${card.years_experience} سنوات خبرة` : `${card.years_experience} yrs experience`}
            </span>
          )}
          {coursesCount !== undefined && coursesCount > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-[hsl(43_82%_60%)]" />
              {isRTL ? `${coursesCount} ${coursesCount === 1 ? 'دورة' : 'دورات'}` : `${coursesCount} course${coursesCount === 1 ? '' : 's'}`}
            </span>
          )}
          {!card.years_experience && !coursesCount && (
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="h-4 w-4 text-[hsl(43_82%_60%)]" />
              {isRTL ? 'معلم في جسوركم' : 'Josoorkom teacher'}
            </span>
          )}
        </div>

        {/* Teacher Courses CTA Button */}
        {card.instructor_id && (
          <div className="mt-4 pt-3 border-t border-[hsl(43_82%_56%/0.18)]">
            <Link
              to={`/courses?instructor=${encodeURIComponent(card.instructor_id)}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[hsl(43_82%_52%)] to-[hsl(38_88%_46%)] px-4 py-2.5 text-sm font-bold text-[hsl(165_55%_8%)] shadow-md transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>{isRTL ? 'دورات المعلم' : "Teacher's Courses"}</span>
              {isRTL ? <ArrowLeft className="h-4 w-4 shrink-0" /> : <ArrowRight className="h-4 w-4 shrink-0" />}
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}
