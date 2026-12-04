import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, CheckCircle2, Clock, History, Loader2, MessageCircle, Search, TimerReset, Wallet, AlertOctagon } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { daysOverdue, planState, remainingAmount, timeLeft, type PlanState } from '@/lib/installmentTimer';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const SAR = 'ر.س';
const fmtMoney = (n: number) => `${Math.round(n * 100) / 100} ${SAR}`;
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** wa.me link for a Saudi/Jordanian/international number, or null. */
export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  let d = (phone || '').replace(/[^\d+]/g, '');
  if (!d) return null;
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^05\d{8}$/.test(d)) d = '966' + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = '966' + d;
  else if (/^07\d{8}$/.test(d)) d = '962' + d.slice(1);
  if (d.length < 9) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

const STATE_META: Record<PlanState, { label: string; cls: string }> = {
  expired: { label: 'متأخر: الدورة متوقفة', cls: 'bg-destructive text-destructive-foreground' },
  due_soon: { label: 'ينتهي خلال 3 أيام', cls: 'bg-amber-500 text-white' },
  active: { label: 'نشط', cls: 'bg-primary/15 text-primary' },
  completed: { label: 'مكتمل', cls: 'bg-green-600 text-white' },
};

const FILTERS: { id: 'all' | PlanState; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'expired', label: 'متأخرون' },
  { id: 'due_soon', label: 'ينتهي قريباً' },
  { id: 'active', label: 'نشطون' },
  { id: 'completed', label: 'مكتملون' },
];

const ORDER: Record<PlanState, number> = { expired: 0, due_soon: 1, active: 2, completed: 3 };

function useNowMinute() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export function InstallmentTracking() {
  const qc = useQueryClient();
  const now = useNowMinute();
  const [filter, setFilter] = useState<'all' | PlanState>('all');
  const [search, setSearch] = useState('');
  const [extending, setExtending] = useState<Row | null>(null);
  const [extendDays, setExtendDays] = useState('7');
  const [extendReason, setExtendReason] = useState('');
  const [extendBusy, setExtendBusy] = useState(false);
  const [history, setHistory] = useState<Row | null>(null);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['monthly-installment-plans'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('monthly_installments')
        .select('*, courses:course_id(title, title_ar, price)')
        .order('current_period_end', { ascending: true, nullsFirst: false })
        .limit(1000);
      if (error) throw error;
      const ids = Array.from(new Set((data || []).map((p: Row) => p.user_id)));
      const profiles: Row[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const { data: pf } = await supabase.from('profiles').select('id, full_name, full_name_ar, email, phone').in('id', ids.slice(i, i + 200));
        profiles.push(...(pf || []));
      }
      const byId = new Map(profiles.map((p) => [p.id, p]));
      return (data || []).map((p: Row) => ({ ...p, profile: byId.get(p.user_id) || null }));
    },
  });

  const { data: historyRows = [], isLoading: historyLoading } = useQuery({
    queryKey: ['installment-history', history?.user_id, history?.course_id],
    enabled: !!history,
    queryFn: async () => {
      const { data } = await supabase
        .from('payments')
        .select('id, amount, status, created_at, paid_at, installment_plan, payment_method')
        .eq('user_id', history!.user_id)
        .eq('course_id', history!.course_id)
        .order('created_at', { ascending: false })
        .limit(50);
      return data || [];
    },
  });

  const enriched = useMemo(
    (): Row[] => plans.map((p: Row) => ({ ...p, state: planState(p, now) as PlanState })),
    [plans, now],
  );

  const stats = useMemo(() => {
    const s = { expired: 0, due_soon: 0, active: 0, completed: 0, collected: 0, outstanding: 0, overdueAmount: 0 };
    for (const p of enriched) {
      s[p.state as PlanState] += 1;
      s.collected += Number(p.monthly_amount || 0) * Number(p.months_paid || 0);
      if (p.state !== 'completed') s.outstanding += remainingAmount(p);
      if (p.state === 'expired') s.overdueAmount += Number(p.monthly_amount || 0);
    }
    return s;
  }, [enriched]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((p: Row) => filter === 'all' || p.state === filter)
      .filter((p: Row) => {
        if (!q) return true;
        return [p.profile?.full_name, p.profile?.full_name_ar, p.profile?.email, p.profile?.phone, p.courses?.title, p.courses?.title_ar]
          .some((v) => (v || '').toString().toLowerCase().includes(q));
      })
      .sort((a: Row, b: Row) => {
        const d = ORDER[a.state as PlanState] - ORDER[b.state as PlanState];
        if (d) return d;
        const ea = a.current_period_end ? new Date(a.current_period_end).getTime() : Infinity;
        const eb = b.current_period_end ? new Date(b.current_period_end).getTime() : Infinity;
        return ea - eb;
      });
  }, [enriched, filter, search]);

  const submitExtend = async () => {
    if (!extending) return;
    const days = Math.round(Number(extendDays));
    if (!(days >= 1 && days <= 60)) {
      toast.error('اختر من 1 إلى 60 يوم');
      return;
    }
    setExtendBusy(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc('admin_extend_installment', {
        p_plan_id: extending.id,
        p_days: days,
        p_reason: extendReason.trim() || null,
      });
      if (error) throw error;
      toast.success(`تم التمديد حتى ${fmtDate(data as string)} وأُبلغ الطالب`);
      setExtending(null);
      setExtendReason('');
      qc.invalidateQueries({ queryKey: ['monthly-installment-plans'] });
    } catch (e) {
      toast.error((e as Error).message || 'تعذّر التمديد');
    } finally {
      setExtendBusy(false);
    }
  };

  const reminderText = (p: Row) => {
    const name = p.profile?.full_name_ar || p.profile?.full_name || '';
    const course = p.courses?.title_ar || p.courses?.title || '';
    const next = Math.min(Number(p.months_paid || 0) + 1, Number(p.total_months || 0));
    const link = `https://www.josoorcom.com/checkout/${p.course_id}`;
    return p.state === 'expired'
      ? `مرحباً ${name}، انتهى الشهر المدفوع لدورة «${course}» على منصة جسوركم وتوقفت الدورة مؤقتاً. لإكمال الدراسة ادفع القسط ${next} من ${p.total_months} (${p.monthly_amount} ر.س) من هنا: ${link}`
      : `مرحباً ${name}، تذكير: ينتهي الشهر المدفوع لدورة «${course}» بتاريخ ${fmtDate(p.current_period_end)}. ادفع القسط ${next} من ${p.total_months} (${p.monthly_amount} ر.س) حتى لا تتوقف الدورة: ${link}`;
  };

  const tiles = [
    { id: 'expired' as const, icon: AlertOctagon, label: 'متأخرون (الدورة متوقفة)', value: stats.expired, sub: `مستحق ${fmtMoney(stats.overdueAmount)}`, tone: 'text-destructive' },
    { id: 'due_soon' as const, icon: AlarmClock, label: 'ينتهي خلال 3 أيام', value: stats.due_soon, sub: 'ذكّرهم قبل التوقف', tone: 'text-amber-600' },
    { id: 'active' as const, icon: Clock, label: 'نشطون', value: stats.active, sub: 'ضمن الشهر المدفوع', tone: 'text-primary' },
    { id: 'completed' as const, icon: CheckCircle2, label: 'أكملوا الأقساط', value: stats.completed, sub: 'وصول دائم', tone: 'text-green-600' },
  ];

  return (
    <div className="space-y-4" dir="rtl">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(filter === t.id ? 'all' : t.id)}
            className={`rounded-xl border p-4 text-start transition-colors hover:bg-muted/50 ${filter === t.id ? 'border-primary ring-1 ring-primary' : 'border-border'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{t.label}</span>
              <t.icon className={`h-4 w-4 ${t.tone}`} />
            </div>
            <div className={`mt-1 text-2xl font-bold tabular-nums ${t.tone}`}>{t.value}</div>
            <div className="text-[11px] text-muted-foreground">{t.sub}</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3 text-sm">
        <Wallet className="h-4 w-4 text-muted-foreground" />
        <span>المحصّل من الأقساط الشهرية: <b className="tabular-nums">{fmtMoney(stats.collected)}</b></span>
        <span className="text-muted-foreground">·</span>
        <span>المتبقي على الطلاب: <b className="tabular-nums">{fmtMoney(stats.outstanding)}</b></span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? 'default' : 'outline'} onClick={() => setFilter(f.id)}>
            {f.label}
          </Button>
        ))}
        <div className="relative ms-auto w-full sm:w-72">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم، الإيميل، الجوال أو الدورة" className="ps-9" />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الطالب</TableHead>
                  <TableHead>الدورة</TableHead>
                  <TableHead>الأشهر</TableHead>
                  <TableHead>المؤقت</TableHead>
                  <TableHead>المدفوع / المتبقي</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead className="text-center">إجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={7} className="py-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableCell></TableRow>
                ) : visible.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">لا يوجد طلاب في هذا التصنيف</TableCell></TableRow>
                ) : visible.map((p: Row) => {
                  const left = timeLeft(p.current_period_end, now);
                  const paid = Number(p.monthly_amount || 0) * Number(p.months_paid || 0);
                  const wa = whatsappLink(p.profile?.phone, reminderText(p));
                  const meta = STATE_META[p.state as PlanState];
                  return (
                    <TableRow key={p.id} className={p.state === 'expired' ? 'bg-destructive/5' : p.state === 'due_soon' ? 'bg-amber-500/5' : ''}>
                      <TableCell className="min-w-[180px]">
                        <div className="font-medium">{p.profile?.full_name_ar || p.profile?.full_name || '—'}</div>
                        <div className="text-xs text-muted-foreground">{p.profile?.email}</div>
                        {p.profile?.phone && <div className="text-xs text-muted-foreground" dir="ltr">{p.profile.phone}</div>}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">{p.courses?.title_ar || p.courses?.title}</TableCell>
                      <TableCell className="min-w-[120px]">
                        <div className="mb-1 text-xs">{p.months_paid} من {p.total_months}</div>
                        <Progress value={(Number(p.months_paid || 0) / Math.max(1, Number(p.total_months || 1))) * 100} className="h-1.5" />
                      </TableCell>
                      <TableCell className="min-w-[140px] text-sm">
                        {p.state === 'completed' ? (
                          <span className="text-muted-foreground">وصول دائم</span>
                        ) : left?.expired ? (
                          <div>
                            <div className="font-semibold text-destructive">متأخر {daysOverdue(p.current_period_end, now)} يوم</div>
                            <div className="text-[11px] text-muted-foreground">انتهى {fmtDate(p.current_period_end)}</div>
                          </div>
                        ) : left ? (
                          <div>
                            <div className={`font-semibold tabular-nums ${p.state === 'due_soon' ? 'text-amber-600' : ''}`}>
                              {left.days} يوم {left.hours} ساعة
                            </div>
                            <div className="text-[11px] text-muted-foreground">ينتهي {fmtDate(p.current_period_end)}</div>
                          </div>
                        ) : '—'}
                      </TableCell>
                      <TableCell className="text-sm tabular-nums">
                        <div>{fmtMoney(paid)}</div>
                        <div className="text-xs text-muted-foreground">متبقي {fmtMoney(remainingAmount(p))}</div>
                      </TableCell>
                      <TableCell><Badge className={meta.cls}>{meta.label}</Badge></TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          {p.state !== 'completed' && (
                            <Button size="sm" variant="outline" title="تمديد المهلة" onClick={() => { setExtending(p); setExtendDays('7'); }}>
                              <TimerReset className="h-4 w-4" />
                            </Button>
                          )}
                          {wa && p.state !== 'completed' && (
                            <Button size="sm" variant="outline" title="تذكير على واتساب" asChild>
                              <a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4 text-green-600" /></a>
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" title="سجل الدفعات" onClick={() => setHistory(p)}>
                            <History className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Extend */}
      <Dialog open={!!extending} onOpenChange={(o) => !o && setExtending(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تمديد مهلة القسط</DialogTitle>
            <DialogDescription>
              {extending && `${extending.profile?.full_name_ar || extending.profile?.full_name || ''} · ${extending.courses?.title_ar || extending.courses?.title || ''}. `}
              يرجع وصول الطالب فوراً للمدة المحددة، ويوصله إشعار بالتمديد.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[3, 7, 14, 30].map((d) => (
                <Button key={d} size="sm" type="button" variant={extendDays === String(d) ? 'default' : 'outline'} onClick={() => setExtendDays(String(d))}>
                  {d} أيام
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>عدد الأيام (1 إلى 60)</Label>
              <Input type="number" min={1} max={60} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>السبب (اختياري، يُحفظ في السجل)</Label>
              <Input value={extendReason} maxLength={200} onChange={(e) => setExtendReason(e.target.value)} placeholder="مثال: دفع نقداً وبانتظار التسجيل" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExtending(null)}>إلغاء</Button>
            <Button onClick={submitExtend} disabled={extendBusy}>
              {extendBusy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              تمديد
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History */}
      <Dialog open={!!history} onOpenChange={(o) => !o && setHistory(null)}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle>سجل الدفعات</DialogTitle>
            <DialogDescription>
              {history && `${history.profile?.full_name_ar || history.profile?.full_name || ''} · ${history.courses?.title_ar || history.courses?.title || ''}`}
            </DialogDescription>
          </DialogHeader>
          {historyLoading ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          ) : historyRows.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">لا توجد دفعات</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {historyRows.map((r: Row) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <div className="font-medium">
                      {r.installment_plan?.type === 'monthly' ? `القسط ${r.installment_plan?.month_number ?? ''} من ${r.installment_plan?.total_months ?? ''}` : 'دفعة'}
                    </div>
                    <div className="text-xs text-muted-foreground">{fmtDate(r.paid_at || r.created_at)}</div>
                  </div>
                  <div className="text-end">
                    <div className="tabular-nums">{fmtMoney(Number(r.amount || 0))}</div>
                    <Badge variant={r.status === 'paid' ? 'default' : 'outline'} className="text-[10px]">
                      {r.status === 'paid' ? 'مدفوعة' : r.status === 'pending' ? 'معلقة' : r.status === 'failed' ? 'فاشلة' : r.status}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
