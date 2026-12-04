import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CalendarClock, Search, Loader2, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { InstallmentTracking, whatsappLink } from './InstallmentTracking';

type PendingCfg = { enabled: boolean; months: number };

export const MonthlyInstallmentsManagement = () => {
  const { language } = useLanguage();
  const isRTL = language === 'ar';
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState<Record<string, PendingCfg>>({});

  const { data: courses = [], isLoading } = useQuery({
    queryKey: ['courses-monthly-installments', search],
    queryFn: async () => {
      let q = supabase
        .from('courses')
        .select('id, title, title_ar, price, is_active, monthly_installment_enabled, monthly_installment_months')
        .order('created_at', { ascending: false })
        .limit(500);
      if (search.trim()) q = q.or(`title.ilike.%${search}%,title_ar.ilike.%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, cfg }: { id: string; cfg: PendingCfg }) => {
      const { error } = await supabase
        .from('courses')
        .update({
          monthly_installment_enabled: cfg.enabled,
          monthly_installment_months: Math.max(2, Math.min(12, cfg.months || 3)),
        } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['courses-monthly-installments'] });
      setPending((p) => {
        const n = { ...p };
        delete n[vars.id];
        return n;
      });
      toast.success(isRTL ? 'تم الحفظ' : 'Saved');
    },
    onError: (e: any) => toast.error(e?.message || 'Failed'),
  });

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      <div>
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <CalendarClock className="w-6 h-6" />
          {isRTL ? 'التقسيط على الأشهر' : 'Monthly Installments'}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {isRTL
            ? 'فعّل الدفع الشهري لأي دورة وحدد عدد الأشهر، وتابع الطلاب المشتركين بالتقسيط بالتفصيل'
            : 'Enable monthly payments per course, set the number of months, and track subscribed students'}
        </p>
      </div>

      <Tabs defaultValue="students">
        <TabsList>
          <TabsTrigger value="config">{isRTL ? 'إعدادات الدورات' : 'Course Settings'}</TabsTrigger>
          <TabsTrigger value="students">{isRTL ? 'متابعة الأقساط الشهرية' : 'Monthly tracking'}</TabsTrigger>
          <TabsTrigger value="partial">{isRTL ? 'الدفع الجزئي بالفصول' : 'Partial (chapters)'}</TabsTrigger>
        </TabsList>

        <TabsContent value="config" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{isRTL ? 'تفعيل التقسيط لكل دورة' : 'Enable per course'}</CardTitle>
              <CardDescription>
                {isRTL
                  ? 'عند التفعيل، يدفع الطالب قيمة الدورة مقسّمة على عدد الأشهر، ويتوقف وصوله في نهاية كل شهر حتى يدفع الشهر التالي.'
                  : 'When enabled, the student pays the course price split across months; access pauses each month until the next payment.'}
              </CardDescription>
              <div className="relative max-w-md pt-2">
                <Search className="absolute start-3 top-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder={isRTL ? 'ابحث عن دورة...' : 'Search courses...'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="ps-10"
                />
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{isRTL ? 'الدورة' : 'Course'}</TableHead>
                      <TableHead>{isRTL ? 'السعر' : 'Price'}</TableHead>
                      <TableHead className="text-center">{isRTL ? 'تقسيط شهري' : 'Monthly'}</TableHead>
                      <TableHead className="text-center">{isRTL ? 'عدد الأشهر' : 'Months'}</TableHead>
                      <TableHead>{isRTL ? 'قيمة الشهر' : 'Per month'}</TableHead>
                      <TableHead className="text-center">{isRTL ? 'حفظ' : 'Save'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-6">…</TableCell></TableRow>
                    ) : courses.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                        {isRTL ? 'لا يوجد' : 'No courses'}
                      </TableCell></TableRow>
                    ) : courses.map((c: any) => {
                      const cfg: PendingCfg = pending[c.id] ?? {
                        enabled: !!c.monthly_installment_enabled,
                        months: c.monthly_installment_months || 3,
                      };
                      const isDirty = !!pending[c.id];
                      const perMonth = c.price ? Math.ceil(Number(c.price) / Math.max(1, cfg.months)) : 0;
                      return (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium max-w-xs truncate">
                            {isRTL ? c.title_ar : c.title}
                            {!c.is_active && (
                              <Badge variant="outline" className="ms-2 text-xs">
                                {isRTL ? 'معطلة' : 'Inactive'}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {c.price ? `${Number(c.price).toLocaleString()} ${isRTL ? 'ر.س' : 'SAR'}` : (isRTL ? 'مجاناً' : 'Free')}
                          </TableCell>
                          <TableCell className="text-center">
                            <Switch
                              checked={cfg.enabled}
                              onCheckedChange={(v) =>
                                setPending((p) => ({ ...p, [c.id]: { ...cfg, enabled: v } }))
                              }
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Input
                              type="number"
                              min={2}
                              max={12}
                              value={cfg.months}
                              onChange={(e) =>
                                setPending((p) => ({ ...p, [c.id]: { ...cfg, months: Number(e.target.value) } }))
                              }
                              className="w-20 mx-auto text-center"
                            />
                          </TableCell>
                          <TableCell>
                            {perMonth ? `${perMonth.toLocaleString()} ${isRTL ? 'ر.س' : 'SAR'}` : '—'}
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              size="sm"
                              variant={isDirty ? 'default' : 'outline'}
                              disabled={!isDirty || saveMutation.isPending}
                              onClick={() => saveMutation.mutate({ id: c.id, cfg })}
                            >
                              {saveMutation.isPending && saveMutation.variables?.id === c.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                isRTL ? 'حفظ' : 'Save'
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="students" className="mt-4">
          <InstallmentTracking />
        </TabsContent>

        <TabsContent value="partial" className="mt-4">
          <PartialInstallmentsTable />
        </TabsContent>
      </Tabs>
    </div>
  );
};

/** Students who paid part of a course (33% / 66% / bundle 50%) and unlock chapters by what they paid. */
function PartialInstallmentsTable() {
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['partial-installment-students'],
    queryFn: async () => {
      const { data: enr, error } = await supabase
        .from('enrollments')
        .select('id, user_id, course_id, paid_percentage, enrolled_at, courses:course_id(title, title_ar, price)')
        .eq('status', 'active')
        .gt('paid_percentage', 0)
        .lt('paid_percentage', 99.5)
        .limit(1000);
      if (error) throw error;
      const list = enr || [];
      if (!list.length) return [];
      const userIds = Array.from(new Set(list.map((e: any) => e.user_id)));
      const [{ data: pf }, { data: pays }] = await Promise.all([
        supabase.from('profiles').select('id, full_name, full_name_ar, email, phone').in('id', userIds),
        supabase.from('payments').select('user_id, course_id, amount, paid_at, created_at').eq('status', 'paid').in('user_id', userIds),
      ]);
      return list.map((e: any) => {
        const mine = (pays || []).filter((p: any) => p.user_id === e.user_id && p.course_id === e.course_id);
        const paid = mine.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
        const last = mine.map((p: any) => p.paid_at || p.created_at).sort().pop() || null;
        return { ...e, profile: (pf || []).find((p: any) => p.id === e.user_id) || null, paid, last };
      }).sort((a: any, b: any) => Number(a.paid_percentage) - Number(b.paid_percentage));
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">الطلاب الذين دفعوا جزءاً من الدورة</CardTitle>
        <CardDescription>كل نسبة مدفوعة تفتح فصولاً من الدورة؛ باقي الفصول تفتح عند دفع القسط التالي. لا يوجد مؤقت لهذا النوع.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto" dir="rtl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الطالب</TableHead>
                <TableHead>الدورة</TableHead>
                <TableHead>نسبة الدفع</TableHead>
                <TableHead>المدفوع / المتبقي</TableHead>
                <TableHead>آخر دفعة</TableHead>
                <TableHead className="text-center">تذكير</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableCell></TableRow>
              ) : rows.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-6 text-center text-muted-foreground">لا يوجد طلاب بدفع جزئي</TableCell></TableRow>
              ) : rows.map((r: any) => {
                const price = Number(r.courses?.price || 0);
                const remaining = Math.max(0, price - r.paid);
                const name = r.profile?.full_name_ar || r.profile?.full_name || '';
                const course = r.courses?.title_ar || r.courses?.title || '';
                const wa = whatsappLink(r.profile?.phone, `مرحباً ${name}، دفعت ${Math.round(Number(r.paid_percentage))}% من دورة «${course}» على جسوركم. لفتح باقي الفصول ادفع القسط التالي من هنا: https://www.josoorcom.com/checkout/${r.course_id}`);
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{name || '—'}</div>
                      <div className="text-xs text-muted-foreground">{r.profile?.email}</div>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate">{course}</TableCell>
                    <TableCell className="min-w-[120px]">
                      <div className="mb-1 text-xs">{Math.round(Number(r.paid_percentage))}%</div>
                      <Progress value={Number(r.paid_percentage)} className="h-1.5" />
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">
                      <div>{r.paid} ر.س</div>
                      <div className="text-xs text-muted-foreground">متبقي {remaining} ر.س</div>
                    </TableCell>
                    <TableCell className="text-xs">{r.last ? new Date(r.last).toLocaleDateString('ar-SA') : '—'}</TableCell>
                    <TableCell className="text-center">
                      {wa ? (
                        <Button size="sm" variant="outline" asChild>
                          <a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4 text-green-600" /></a>
                        </Button>
                      ) : <span className="text-xs text-muted-foreground">لا يوجد رقم</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
