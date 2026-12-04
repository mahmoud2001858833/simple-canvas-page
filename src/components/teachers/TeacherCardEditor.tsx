import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Eye, EyeOff, Loader2, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { TeacherCard } from './TeacherCard';
import {
  CARD_LIMITS,
  emptyCard,
  fetchTeacherCard,
  saveTeacherCard,
  uploadTeacherPhoto,
  type TeacherCardData,
} from '@/lib/teacherCards';

interface Props {
  instructorId: string;
  /** Used to prefill a new card. */
  profile?: { full_name?: string | null; full_name_ar?: string | null; avatar_url?: string | null; specialty?: string | null };
  /** Admins can also show/hide the card on the home page and set its order. */
  asAdmin?: boolean;
  onSaved?: () => void;
}

export function TeacherCardEditor({ instructorId, profile, asAdmin = false, onSaved }: Props) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [card, setCard] = useState<TeacherCardData | null>(null);
  const [subjectDraft, setSubjectDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewLang, setPreviewLang] = useState<'ar' | 'en'>('ar');

  const { data, isLoading, error } = useQuery({
    queryKey: ['teacher-card', instructorId],
    queryFn: () => fetchTeacherCard(instructorId),
  });

  useEffect(() => {
    if (isLoading) return;
    setCard(data || emptyCard(instructorId, profile));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, isLoading, instructorId]);

  if (error) {
    return <p className="py-8 text-center text-sm text-destructive">تعذّر تحميل البطاقة: {(error as Error).message}</p>;
  }
  if (isLoading || !card) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const set = <K extends keyof TeacherCardData>(k: K, v: TeacherCardData[K]) => setCard((c) => (c ? { ...c, [k]: v } : c));

  const addSubjects = (raw: string) => {
    const parts = raw.split(/[,،\n]/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = Array.from(new Set([...card.subjects, ...parts.map((p) => p.slice(0, CARD_LIMITS.subject))])).slice(0, CARD_LIMITS.subjects);
    set('subjects', next);
    setSubjectDraft('');
  };

  const onPhoto = async (file?: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadTeacherPhoto(instructorId, file);
      set('photo_url', url);
      toast.success('تم رفع الصورة. اضغط «حفظ البطاقة» لاعتمادها.');
    } catch (e) {
      toast.error((e as Error).message || 'تعذّر رفع الصورة');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async () => {
    if (!card.display_name_ar.trim() && !card.display_name.trim()) {
      toast.error('اكتب اسم المعلم كما سيظهر في البطاقة');
      return;
    }
    setSaving(true);
    try {
      await saveTeacherCard(card, asAdmin);
      await qc.invalidateQueries({ queryKey: ['teacher-card', instructorId] });
      qc.invalidateQueries({ queryKey: ['public-teacher-cards'] });
      qc.invalidateQueries({ queryKey: ['admin-teacher-cards'] });
      toast.success('تم حفظ البطاقة');
      onSaved?.();
    } catch (e) {
      toast.error((e as Error).message || 'تعذّر الحفظ');
    } finally {
      setSaving(false);
    }
  };

  const counter = (v: string | null, max: number) => (
    <span className="text-[11px] text-muted-foreground tabular-nums">{(v || '').length}/{max}</span>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_19rem]" dir="rtl">
      <div className="space-y-5">
        {/* Photo */}
        <div className="flex items-center gap-4 rounded-xl border border-border p-4">
          <div className="h-20 w-16 shrink-0 overflow-hidden rounded-t-full rounded-b-lg bg-muted ring-1 ring-accent/50">
            {card.photo_url ? (
              <img src={card.photo_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <Camera className="h-5 w-5" />
              </div>
            )}
          </div>
          <div className="flex-1 space-y-1">
            <p className="text-sm font-medium">صورة البطاقة</p>
            <p className="text-xs text-muted-foreground">صورة شخصية واضحة، يفضّل عمودية. JPG أو PNG أو WebP حتى 3 ميغابايت.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => onPhoto(e.target.files?.[0])}
              />
              <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Camera className="me-1.5 h-4 w-4" />}
                {card.photo_url ? 'تغيير الصورة' : 'رفع صورة'}
              </Button>
              {card.photo_url && (
                <Button type="button" size="sm" variant="ghost" onClick={() => set('photo_url', null)}>
                  <Trash2 className="me-1.5 h-4 w-4" />
                  إزالة
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><Label>الاسم بالعربي</Label>{counter(card.display_name_ar, CARD_LIMITS.name)}</div>
            <Input value={card.display_name_ar} maxLength={CARD_LIMITS.name} onChange={(e) => set('display_name_ar', e.target.value)} placeholder="د. أحمد محمد" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><Label>الاسم بالإنجليزي</Label>{counter(card.display_name, CARD_LIMITS.name)}</div>
            <Input dir="ltr" value={card.display_name} maxLength={CARD_LIMITS.name} onChange={(e) => set('display_name', e.target.value)} placeholder="Dr. Ahmad Mohammad" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><Label>المسمّى (عربي)</Label>{counter(card.headline_ar, CARD_LIMITS.headline)}</div>
            <Input value={card.headline_ar || ''} maxLength={CARD_LIMITS.headline} onChange={(e) => set('headline_ar', e.target.value)} placeholder="محاضر الكيمياء العامة والعضوية" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><Label>المسمّى (إنجليزي)</Label>{counter(card.headline, CARD_LIMITS.headline)}</div>
            <Input dir="ltr" value={card.headline || ''} maxLength={CARD_LIMITS.headline} onChange={(e) => set('headline', e.target.value)} placeholder="General & Organic Chemistry lecturer" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>المواد التي يدرّسها</Label>
          <div className="flex flex-wrap gap-1.5">
            {card.subjects.map((s) => (
              <span key={s} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">
                {s}
                <button type="button" aria-label={`حذف ${s}`} onClick={() => set('subjects', card.subjects.filter((x) => x !== s))}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          {card.subjects.length < CARD_LIMITS.subjects && (
            <Input
              value={subjectDraft}
              onChange={(e) => setSubjectDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',' || e.key === '،') {
                  e.preventDefault();
                  addSubjects(subjectDraft);
                }
              }}
              onBlur={() => addSubjects(subjectDraft)}
              placeholder="اكتب المادة واضغط Enter (حتى 8 مواد)"
            />
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between"><Label>نبذة (عربي)</Label>{counter(card.bio_ar, CARD_LIMITS.bio)}</div>
          <Textarea rows={3} value={card.bio_ar || ''} maxLength={CARD_LIMITS.bio} onChange={(e) => set('bio_ar', e.target.value)} placeholder="سطرين عن خبرتك وأسلوبك في التدريس" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between"><Label>نبذة (إنجليزي)</Label>{counter(card.bio, CARD_LIMITS.bio)}</div>
          <Textarea dir="ltr" rows={3} value={card.bio || ''} maxLength={CARD_LIMITS.bio} onChange={(e) => set('bio', e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>سنوات الخبرة</Label>
            <Input
              type="number"
              min={0}
              max={70}
              value={card.years_experience ?? ''}
              onChange={(e) => set('years_experience', e.target.value === '' ? null : Number(e.target.value))}
            />
          </div>
          {asAdmin && (
            <div className="space-y-1.5">
              <Label>ترتيب الظهور (الأصغر أولاً)</Label>
              <Input type="number" value={card.sort_order} onChange={(e) => set('sort_order', Number(e.target.value) || 0)} />
            </div>
          )}
        </div>

        {asAdmin ? (
          <div className="flex items-center justify-between rounded-xl border border-border p-4">
            <div>
              <p className="text-sm font-medium">إظهار البطاقة في الصفحة الرئيسية</p>
              <p className="text-xs text-muted-foreground">البطاقة المخفية تبقى محفوظة ويقدر المعلم يعدّلها.</p>
            </div>
            <Switch checked={card.is_visible} onCheckedChange={(v) => set('is_visible', v)} />
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-border p-3 text-sm">
            {card.is_visible ? <Eye className="h-4 w-4 text-primary" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
            {card.is_visible
              ? 'بطاقتك ظاهرة الآن في الصفحة الرئيسية. أي تعديل تحفظه يظهر فوراً.'
              : 'بطاقتك غير ظاهرة في الصفحة الرئيسية حالياً. الإدارة هي من تقرر إظهارها.'}
          </div>
        )}

        <Button onClick={save} disabled={saving || uploading} className="w-full sm:w-auto">
          {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
          حفظ البطاقة
        </Button>
      </div>

      {/* Live preview */}
      <div className="space-y-2 lg:sticky lg:top-4 lg:self-start">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">معاينة كما تظهر في الرئيسية</p>
          <div className="flex rounded-lg border border-border p-0.5 text-xs">
            {(['ar', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setPreviewLang(l)}
                className={`rounded-md px-2 py-0.5 ${previewLang === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
              >
                {l === 'ar' ? 'عربي' : 'EN'}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-[hsl(162_48%_6%)] p-4">
          <TeacherCard card={card} isRTL={previewLang === 'ar'} />
        </div>
      </div>
    </div>
  );
}
