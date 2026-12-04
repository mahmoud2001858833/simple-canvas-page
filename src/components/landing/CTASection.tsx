import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowLeft, Award, CalendarClock, LayoutDashboard, ShieldCheck, UserPlus } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';

/** Suspension-bridge line drawing: the platform's name means "your bridges". */
function BridgeArt({ animate }: { animate: boolean }) {
  // Hangers between the main cable and the deck
  const hangers = Array.from({ length: 13 }, (_, i) => {
    const x = 150 + i * 55;
    // cable: quadratic from (80,170) via control (480,-30) to (880,170)
    const t = (x - 80) / 800;
    const y = (1 - t) * (1 - t) * 170 + 2 * (1 - t) * t * -30 + t * t * 170;
    return { x, y };
  });
  const draw = (delay: number, duration = 1.4) =>
    animate
      ? {
          initial: { pathLength: 0, opacity: 0 },
          whileInView: { pathLength: 1, opacity: 1 },
          viewport: { once: true, margin: '-80px' },
          transition: { duration, delay, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
        }
      : {};

  return (
    <svg viewBox="0 0 960 230" className="h-auto w-full" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="cta-gold" x1="0" x2="1">
          <stop offset="0" stopColor="hsl(43 82% 56%)" stopOpacity="0.2" />
          <stop offset="0.5" stopColor="hsl(43 90% 62%)" stopOpacity="0.95" />
          <stop offset="1" stopColor="hsl(43 82% 56%)" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {/* towers */}
      <motion.path d="M80 200 V120 M880 200 V120" stroke="hsl(43 82% 56% / 0.55)" strokeWidth="3" strokeLinecap="round" {...draw(0, 0.6)} />
      {/* main cable */}
      <motion.path d="M80 170 Q480 -30 880 170" stroke="url(#cta-gold)" strokeWidth="3" strokeLinecap="round" {...draw(0.3)} />
      {/* hangers */}
      {hangers.map((h, i) => (
        <motion.path
          key={h.x}
          d={`M${h.x} ${h.y.toFixed(1)} V170`}
          stroke="hsl(43 82% 56% / 0.35)"
          strokeWidth="1.5"
          {...draw(0.9 + i * 0.04, 0.5)}
        />
      ))}
      {/* deck */}
      <motion.path d="M0 170 H960" stroke="hsl(160 60% 45% / 0.45)" strokeWidth="2" {...draw(0.1, 1.2)} />
      {/* water reflection */}
      <path d="M140 205 H820 M260 220 H700" stroke="hsl(160 60% 45% / 0.12)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const CTASection = () => {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const isAr = language === 'ar';

  const badges = [
    { icon: ShieldCheck, text: isAr ? 'دفع آمن عبر مدى وفيزا وماستركارد' : 'Secure payment with mada, Visa and Mastercard' },
    { icon: CalendarClock, text: isAr ? 'تقسيط شهري مريح' : 'Easy monthly installments' },
    { icon: Award, text: isAr ? 'شهادات معتمدة' : 'Certified courses' },
  ];

  const primaryClass =
    'btn-gold inline-flex h-14 items-center justify-center gap-2 rounded-xl px-8 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(162_48%_6%)]';

  return (
    <section className="relative overflow-hidden bg-[hsl(162_48%_6%)] px-4 py-20 md:py-28">
      {/* soft light behind the bridge */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3"
        style={{ background: 'radial-gradient(60% 70% at 50% 100%, hsl(160 70% 30% / 0.35), transparent 70%)' }}
      />

      <div className="container relative mx-auto max-w-5xl">
        <div className="relative overflow-hidden rounded-[2rem] border border-accent/20 bg-gradient-to-b from-[hsl(163_40%_11%)] to-[hsl(162_45%_7%)] px-6 pt-12 shadow-[0_30px_80px_-30px_hsl(160_80%_4%)] md:px-14 md:pt-16">
          <div className="relative z-10 mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-3xl font-bold leading-tight text-white md:text-5xl md:leading-[1.15]">
              {isAr ? 'ابدأ رحلتك التعليمية اليوم' : 'Start your learning journey today'}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-white/70 md:text-lg">
              {isAr
                ? 'انضم إلى آلاف الطلاب الذين يحققون أهدافهم الأكاديمية معنا. سجّل الآن واحصل على خصم 20% على أول مادة.'
                : 'Join thousands of students reaching their academic goals with us. Sign up now and get 20% off your first course.'}
            </p>

            <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              {user ? (
                <Link to="/dashboard" className={primaryClass}>
                  <LayoutDashboard className="h-5 w-5" />
                  {t.nav.dashboard}
                </Link>
              ) : (
                <Link to="/signup" className={primaryClass}>
                  <UserPlus className="h-5 w-5" />
                  {t.nav.signup}
                </Link>
              )}
              <Link
                to="/courses"
                className="group inline-flex h-14 items-center justify-center gap-2 rounded-xl border border-white/25 px-8 text-base font-semibold text-white transition-colors hover:border-accent/60 hover:bg-white/5 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {isAr ? 'تصفّح الدورات' : 'Browse courses'}
                <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
              </Link>
            </div>

            <ul className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-white/60">
              {badges.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0 text-accent" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative -mx-6 mt-8 md:-mx-14 md:mt-4">
            <BridgeArt animate={!reduceMotion} />
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTASection;
