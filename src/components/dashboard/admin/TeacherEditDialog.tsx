import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TeacherCardEditor } from '@/components/teachers/TeacherCardEditor';
import { DEGREES } from './TeacherFullProfileDialog';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Profile = Record<string, any>;

const FIELDS = [
  { key: 'full_name', label: 'الاسم الكامل (إنجليزي)', dir: 'ltr' },
  { key: 'full_name_ar', label: 'الاسم الكامل (عربي)' },
  { key: 'phone', label: 'رقم الجوال', dir: 'ltr' },
  { key: 'specialty', label: 'التخصص' },
  { key: 'institution_name', label: 'الجامعة / الجهة' },
  { key: 'teaching_experience_years', label: 'سنوات الخبرة' },
  { key: 'residence_country', label: 'بلد ومدينة الإقامة' },
  { key: 'nationality', label: 'الجنسية' },
] as const;

type FieldKey = (typeof FIELDS)[number]['key'] | 'academic_degree';

/** Admin: edit a teacher's information and their home page card. */
export function TeacherEditDialog({ teacher, onOpenChange }: { teacher: Profile | null; onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<FieldKey, string>>({} as Record<FieldKey, string>);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!teacher) return;
    const f = {} as Record<FieldKey, string>;
    for (const { key } of FIELDS) f[key] = teacher[key] ?? '';
    f.academic_degree = teacher.academic_degree ?? '';
    setForm(f);
  }, [teacher]);

  if (!teacher) return null;

  const saveInfo = async () => {
    if (!form.full_name?.trim() && !form.full_name_ar?.trim()) {
      toast.error('اسم المعلم مطلوب');
      return;
    }
    setSaving(true);
    try {
      const update: Record<string, string | null> = {};
      for (const k of Object.keys(form) as FieldKey[]) {
        const v = (form[k] || '').trim();
        if (v !== (teacher[k] ?? '')) update[k] = v.length ? v : null;
      }
      if (!Object.keys(update).length) {
        toast.info('لا يوجد تغييرات');
        return;
      }
      const { error } = await supabase.from('profiles').update(update).eq('id', teacher.id);
      if (error) throw error;
      if ('full_name' in update) {
        // Keep the onboarding record's name in step (it is what the onboarding screens show).
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('teacher_profiles').update({ full_name: update.full_name }).eq('id', teacher.id);
      }
      qc.invalidateQueries({ queryKey: ['admin-instructors-list'] });
      toast.success('تم حفظ معلومات المعلم');
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message || 'تعذّر الحفظ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!teacher} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle>تعديل المعلم: {teacher.full_name_ar || teacher.full_name || teacher.email}</DialogTitle>
          <DialogDescription>عدّل معلوماته الأساسية أو بطاقته التي تظهر في الصفحة الرئيسية.</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="info">
          <TabsList>
            <TabsTrigger value="info">المعلومات الأساسية</TabsTrigger>
            <TabsTrigger value="card">بطاقة الصفحة الرئيسية</TabsTrigger>
          </TabsList>

          <TabsContent value="info" className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <Label>{f.label}</Label>
                  <Input
                    dir={'dir' in f ? f.dir : undefined}
                    value={form[f.key] ?? ''}
                    maxLength={200}
                    onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
              <div className="space-y-1.5">
                <Label>الدرجة العلمية</Label>
                <Select value={form.academic_degree || undefined} onValueChange={(v) => setForm((p) => ({ ...p, academic_degree: v }))}>
                  <SelectTrigger><SelectValue placeholder="اختر الدرجة" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(DEGREES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>البريد الإلكتروني</Label>
                <Input dir="ltr" value={teacher.email || ''} disabled />
                <p className="text-[11px] text-muted-foreground">البريد مرتبط بتسجيل الدخول ولا يُعدّل من هنا.</p>
              </div>
            </div>
            <Button onClick={saveInfo} disabled={saving}>
              {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
              حفظ المعلومات
            </Button>
          </TabsContent>

          <TabsContent value="card" className="mt-4">
            <TeacherCardEditor instructorId={teacher.id} profile={teacher} asAdmin />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
