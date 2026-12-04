import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { Mail, Phone, MapPin } from 'lucide-react';
import { openChatWidget } from '@/components/ai-assistant/chatWidgetControl';
import { useSocialLinks } from '@/hooks/useSocialLinks';
import { getPlatform } from '@/lib/socialPlatforms';

const EMAIL = 'Josoorcom@outlook.com';
const PHONE = '+966568882237';
const PHONE_LABEL = '+966 56 888 2237';

/** Payment methods the checkout actually accepts (drawn inline so they never break). */
function PaymentMarks() {
  const pill = 'flex h-8 items-center justify-center rounded-md bg-white px-2.5 shadow-sm';
  return (
    <ul className="flex items-center gap-2" aria-label="mada, Visa, Mastercard">
      <li className={pill} title="mada">
        <span className="text-[15px] font-black lowercase tracking-tight" aria-hidden="true">
          <span className="text-[#259bd6]">ma</span><span className="text-[#84b740]">da</span>
        </span>
      </li>
      <li className={pill} title="Visa">
        <span className="text-[15px] font-black italic tracking-tight text-[#1a1f71]" aria-hidden="true">VISA</span>
      </li>
      <li className={pill} title="Mastercard">
        <svg viewBox="0 0 38 24" className="h-5 w-auto" aria-hidden="true">
          <circle cx="14" cy="12" r="9" fill="#EB001B" />
          <circle cx="24" cy="12" r="9" fill="#F79E1B" />
          <path d="M19 4.6a9 9 0 0 1 0 14.8 9 9 0 0 1 0-14.8z" fill="#FF5F00" />
        </svg>
      </li>
    </ul>
  );
}

const Footer = () => {
  const { language, t } = useLanguage();
  const isAr = language === 'ar';
  const { links: socialLinks } = useSocialLinks();
  const year = new Date().getFullYear();

  const columns = [
    {
      title: isAr ? 'المنصة' : 'Platform',
      links: [
        { label: t.nav.home, href: '/' },
        { label: t.nav.courses, href: '/courses' },
        { label: t.nav.universities, href: '/universities' },
        { label: isAr ? 'من نحن' : 'About us', href: '/about' },
      ],
    },
    {
      title: isAr ? 'المساعدة' : 'Help',
      links: [
        { label: isAr ? 'الأسئلة الشائعة' : 'FAQ', href: '/#faq' },
        { label: isAr ? 'سياسة الخصوصية' : 'Privacy policy', href: '/privacy' },
        { label: isAr ? 'شروط الاستخدام' : 'Terms of use', href: '/terms' },
        { label: isAr ? 'المساعد الذكي' : 'Ask the assistant', chat: true },
      ],
    },
  ];

  const linkClass =
    'text-white/60 transition-colors hover:text-accent focus-visible:text-accent focus-visible:outline-none';

  return (
    <footer className="relative bg-[hsl(162_50%_4%)] text-white">
      {/* gold hairline */}
      <div className="h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />

      <div className="container mx-auto px-4 pb-10 pt-14 md:pt-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-12 lg:gap-8">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/logo-192.png"
                alt=""
                width={48}
                height={48}
                loading="lazy"
                decoding="async"
                className="h-12 w-12 rounded-xl bg-white/[0.06] object-contain p-1.5 ring-1 ring-accent/25"
              />
              <span className="text-2xl font-bold text-gradient-gold">{t.hero.title}</span>
            </Link>
            <p className="mt-5 max-w-sm leading-relaxed text-white/60">
              {isAr
                ? 'منصة تعليمية رقمية متخصصة في تقديم الدورات الأكاديمية لطلاب الجامعات في المملكة العربية السعودية.'
                : 'A digital learning platform offering academic courses for university students in Saudi Arabia.'}
            </p>
            {socialLinks.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {socialLinks.map((social) => {
                  const platform = getPlatform(social.id);
                  if (!platform) return null;
                  const Icon = platform.icon;
                  const label = isAr ? platform.labelAr : platform.label;
                  return (
                    <a
                      key={social.id}
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      title={label}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/70 transition-colors hover:border-accent/50 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Link columns */}
          {columns.map((col) => (
            <nav key={col.title} className="lg:col-span-2" aria-label={col.title}>
              <h4 className="mb-5 text-sm font-semibold text-accent">{col.title}</h4>
              <ul className="space-y-3">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {'chat' in link && link.chat ? (
                      <button type="button" onClick={() => openChatWidget()} className={linkClass}>
                        {link.label}
                      </button>
                    ) : (
                      <Link to={(link as { href: string }).href} className={linkClass}>
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          {/* Contact */}
          <div className="col-span-2 lg:col-span-4">
            <h4 className="mb-5 text-sm font-semibold text-accent">{isAr ? 'تواصل معنا' : 'Contact us'}</h4>
            <ul className="space-y-2.5">
              <li>
                <a href={`mailto:${EMAIL}`} className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <Mail className="h-5 w-5 shrink-0 text-accent" />
                  <span className="min-w-0 truncate text-white/80 group-hover:text-white">{EMAIL}</span>
                </a>
              </li>
              <li>
                <a href={`tel:${PHONE}`} className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <Phone className="h-5 w-5 shrink-0 text-accent" />
                  <span dir="ltr" className="text-white/80 group-hover:text-white">{PHONE_LABEL}</span>
                </a>
              </li>
              <li className="flex items-center gap-3 px-4 py-2 text-white/60">
                <MapPin className="h-5 w-5 shrink-0 text-accent" />
                <span>{isAr ? 'الرياض، المملكة العربية السعودية' : 'Riyadh, Saudi Arabia'}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 flex flex-col items-center justify-between gap-5 border-t border-white/10 pt-6 md:flex-row">
          <p className="text-center text-sm text-white/50">
            © {year} {t.hero.title}. {t.footer.copyright}
          </p>
          <div className="flex items-center gap-3">
            <span className="text-xs text-white/45">{isAr ? 'طرق الدفع' : 'We accept'}</span>
            <PaymentMarks />
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
