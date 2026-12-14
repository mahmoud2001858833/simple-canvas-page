import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Banknote,
  Percent,
  Coins,
  Search,
  RefreshCw,
  Send,
  CheckCircle2,
  Clock,
  MessageSquare,
  Sparkles,
  Loader2,
  Check,
  Receipt,
  ChevronDown,
  ChevronUp,
  BadgeCheck,
  User,
  ShieldCheck,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  sendAdminPayoutOffer,
  finalizeAgreedPayout,
  getPayoutNegotiations,
  parseTeacherStore,
  PayoutType,
  PayoutNegotiationMessage,
  TeacherPayoutSettings,
} from '@/lib/teacherLifecycleService';
import { OfferTaxBreakdownCard } from '@/components/negotiation/OfferTaxBreakdownCard';
import { usePlatformTaxes } from '@/lib/taxService';

interface TeacherNegotiationItem {
  id: string;
  name: string;
  email: string;
  phone?: string;
  specialty?: string;
  settings: TeacherPayoutSettings | null;
  messageCount: number;
  lastMessage?: PayoutNegotiationMessage | null;
  lastActivityAt: number;
  needsAdminReply: boolean;
}

export const PayoutNegotiationsManagement: React.FC = () => {
  const { totalActiveTaxRate, activeTaxes } = usePlatformTaxes();

  const [teachers, setTeachers] = useState<TeacherNegotiationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | PayoutType>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Active Chat / Room State
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [roomMessages, setRoomMessages] = useState<PayoutNegotiationMessage[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [showTaxSimulator, setShowTaxSimulator] = useState(true);

  // Composer State
  const [attachOffer, setAttachOffer] = useState(true);
  const [offerFixed, setOfferFixed] = useState('');
  const [offerPercentage, setOfferPercentage] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);
  const [finalizingAgreed, setFinalizingAgreed] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const activeTeacher = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) || null,
    [teachers, selectedTeacherId]
  );

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [profilesRes, rolesRes, payoutsRes, negotiationsRes, settingsRes] = await Promise.all([
        supabase.from('profiles').select('*'),
        supabase.from('user_roles').select('*').eq('role', 'instructor'),
        (supabase as any).from('teacher_payout_settings').select('*'),
        (supabase as any).from('payout_negotiations').select('*').order('created_at', { ascending: true }),
        supabase.from('platform_settings').select('*').like('key', 'teacher_%'),
      ]);

      const instructorIds = new Set((rolesRes.data || []).map((r: any) => r.user_id));
      const profiles = profilesRes.data || [];
      const payouts = payoutsRes.data || [];
      const allNegotiations: PayoutNegotiationMessage[] = Array.isArray(negotiationsRes.data)
        ? negotiationsRes.data
        : [];
      const settingsList = settingsRes.data || [];

      const settingsMap: Record<string, any> = {};
      for (const s of settingsList) {
        try {
          settingsMap[s.key] = JSON.parse(s.value || '{}');
        } catch {}
      }

      // Group DB negotiations by teacher_id
      const negByTeacher = new Map<string, PayoutNegotiationMessage[]>();
      for (const n of allNegotiations) {
        if (!n.teacher_id) continue;
        const arr = negByTeacher.get(n.teacher_id) || [];
        arr.push(n);
        negByTeacher.set(n.teacher_id, arr);
      }

      // Also include any teacher_id that appears in payouts or negotiations even if role query missed them
      const payoutTeacherIds = new Set<string>([
        ...payouts.map((p: any) => p.teacher_id),
        ...Array.from(negByTeacher.keys()),
      ]);

      const list: TeacherNegotiationItem[] = [];

      for (const p of profiles) {
        const parsedStore = parseTeacherStore(p.teaching_experience_details);
        const hasCloudNegotiation =
          !!parsedStore.payout || (Array.isArray(parsedStore.negotiations) && parsedStore.negotiations.length > 0);

        if (
          instructorIds.has(p.id) ||
          payoutTeacherIds.has(p.id) ||
          hasCloudNegotiation ||
          p.teaching_year ||
          p.specialty
        ) {
          let settings: TeacherPayoutSettings | null =
            payouts.find((ps: any) => ps.teacher_id === p.id) || null;

          // Merge cloud JSON store from profiles.teaching_experience_details (prefer newer updated_at!)
          if (parsedStore.payout) {
            if (!settings) {
              settings = parsedStore.payout;
            } else {
              const dbTime = settings.updated_at ? new Date(settings.updated_at).getTime() : 0;
              const cloudTime = parsedStore.payout.updated_at
                ? new Date(parsedStore.payout.updated_at).getTime()
                : 0;
              settings = cloudTime > dbTime ? { ...settings, ...parsedStore.payout } : { ...parsedStore.payout, ...settings };
            }
          }

          if (!settings && settingsMap[`teacher_payout_${p.id}`]) {
            settings = settingsMap[`teacher_payout_${p.id}`];
          }
          if (!settings && settingsMap[`teacher_data_${p.id}`]?.payout) {
            settings = settingsMap[`teacher_data_${p.id}`].payout;
          }

          // Collect all messages for this teacher across sources to determine latest message & reply badge
          const dbMsgs = negByTeacher.get(p.id) || [];
          const cloudMsgs = Array.isArray(parsedStore.negotiations) ? parsedStore.negotiations : [];
          const psMsgs = Array.isArray(settingsMap[`teacher_negotiations_${p.id}`])
            ? settingsMap[`teacher_negotiations_${p.id}`]
            : [];
          const combinedMsgs = [...dbMsgs, ...cloudMsgs, ...psMsgs].sort((a, b) => {
            const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
            const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
            return ta - tb;
          });

          // Deduplicate count roughly
          const uniqueMap = new Map<string, PayoutNegotiationMessage>();
          for (const m of combinedMsgs) {
            const key = `${m.sender_type}|${m.message?.trim()}|${m.proposed_percentage ?? ''}|${m.proposed_fixed ?? ''}`;
            uniqueMap.set(key, m);
          }
          const uniqueMsgs = Array.from(uniqueMap.values());
          const lastMsg = uniqueMsgs.length > 0 ? uniqueMsgs[uniqueMsgs.length - 1] : null;

          // If we got messages from teacher but settings was still null, synthesize pending settings
          if (!settings && lastMsg) {
            settings = {
              teacher_id: p.id,
              requested_type: lastMsg.proposed_fixed && lastMsg.proposed_percentage
                ? 'hybrid'
                : lastMsg.proposed_fixed
                  ? 'fixed_per_course'
                  : 'percentage',
              fixed_amount: lastMsg.proposed_fixed ?? null,
              percentage_rate: lastMsg.proposed_percentage ?? null,
              status: 'in_negotiation',
              notes: lastMsg.message,
              updated_at: lastMsg.created_at,
            };
          }

          const lastActivityAt = Math.max(
            lastMsg?.created_at ? new Date(lastMsg.created_at).getTime() : 0,
            settings?.updated_at ? new Date(settings.updated_at).getTime() : 0,
            p.created_at ? new Date(p.created_at).getTime() : 0
          );

          const needsAdminReply =
            settings?.status !== 'agreed' &&
            (lastMsg?.sender_type === 'teacher' ||
              settings?.status === 'in_negotiation' ||
              settings?.status === 'pending_review');

          list.push({
            id: p.id,
            name: p.full_name || p.email?.split('@')[0] || 'معلم جسوركم',
            email: p.email || '',
            phone: p.phone || 'غير متوفر',
            specialty: p.specialty || 'تخصص أكاديمي',
            settings,
            messageCount: uniqueMsgs.length,
            lastMessage: lastMsg,
            lastActivityAt,
            needsAdminReply,
          });
        }
      }

      // Sort: Teachers waiting for admin reply first, then those with active offers/messages, then recent activity
      list.sort((a, b) => {
        if (a.needsAdminReply !== b.needsAdminReply) return a.needsAdminReply ? -1 : 1;
        if ((a.messageCount > 0) !== (b.messageCount > 0)) return a.messageCount > 0 ? -1 : 1;
        return b.lastActivityAt - a.lastActivityAt;
      });

      setTeachers(list);
      if (!selectedTeacherId && list.length > 0) {
        handleSelectTeacher(list[0], false);
      }
    } catch (err) {
      console.error('Error fetching negotiations data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadRoomMessages = async (teacherId: string, silent = false) => {
    if (!silent) setLoadingRoom(true);
    try {
      const msgs = await getPayoutNegotiations(teacherId);
      setRoomMessages(msgs);
    } catch {
      if (!silent) setRoomMessages([]);
    } finally {
      if (!silent) setLoadingRoom(false);
    }
  };

  // Auto-poll active chat every 8s so teacher replies appear live!
  useEffect(() => {
    if (!selectedTeacherId) return;
    const interval = setInterval(() => {
      loadRoomMessages(selectedTeacherId, true);
      loadData(true);
    }, 8000);
    return () => clearInterval(interval);
  }, [selectedTeacherId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages.length, selectedTeacherId]);

  const handleSelectTeacher = async (teacher: TeacherNegotiationItem, resetComposer = true) => {
    setSelectedTeacherId(teacher.id);
    if (resetComposer) {
      const s = teacher.settings;
      setOfferFixed(s?.fixed_amount ? String(s.fixed_amount) : '');
      setOfferPercentage(s?.percentage_rate ? String(s.percentage_rate) : '75');
      setOfferMessage('');
      setAttachOffer(s?.status !== 'agreed');
    }
    await loadRoomMessages(teacher.id);
  };

  const handleSendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeacher) return;

    const pctVal = attachOffer && offerPercentage ? Number(offerPercentage) : null;
    const fixedVal = attachOffer && offerFixed ? Number(offerFixed) : null;

    if (attachOffer && !pctVal && !fixedVal) {
      toast.error('يرجى تحديد نسبة مئوية أو مبلغ مقطوع (قبل الضريبة)، أو إيقاف خيار إرفاق عرض لإرسال رسالة فقط');
      return;
    }

    const msgText =
      offerMessage.trim() ||
      (attachOffer
        ? `عرض مالي مقترح من الإدارة (قبل الضريبة): ${[
            pctVal ? `نسبة ${pctVal}%` : '',
            fixedVal ? `مبلغ مقطوع ${fixedVal.toLocaleString()} ر.س` : '',
          ]
            .filter(Boolean)
            .join(' + ')}`
        : '');

    if (!msgText) {
      toast.error('يرجى كتابة رسالة للمعلم');
      return;
    }

    setSendingOffer(true);
    try {
      await sendAdminPayoutOffer({
        teacherId: activeTeacher.id,
        proposedFixed: fixedVal,
        proposedPercentage: pctVal,
        message: msgText,
        teacherEmail: activeTeacher.email,
        teacherName: activeTeacher.name,
      });

      toast.success('تم إرسال الرسالة والعرض المالي للمعلم بنجاح');
      setOfferMessage('');
      await Promise.all([loadRoomMessages(activeTeacher.id, true), loadData(true)]);
    } catch (err: any) {
      toast.error(err?.message || 'حدث خطأ أثناء الإرسال');
    } finally {
      setSendingOffer(false);
    }
  };

  const handleAcceptSpecificOffer = async (pct?: number | null, fixed?: number | null, customNote?: string) => {
    if (!activeTeacher) return;

    const finalPct = pct !== undefined ? pct : offerPercentage ? Number(offerPercentage) : activeTeacher.settings?.percentage_rate ?? null;
    const finalFixed = fixed !== undefined ? fixed : offerFixed ? Number(offerFixed) : activeTeacher.settings?.fixed_amount ?? null;

    if (!finalPct && !finalFixed) {
      toast.error('يرجى تحديد نسبة أو مبلغ مقطوع قبل الاعتماد النهائي');
      return;
    }

    const agreedType: PayoutType =
      finalFixed && finalPct
        ? 'hybrid'
        : finalFixed
          ? 'fixed_per_course'
          : 'percentage';

    setFinalizingAgreed(true);
    try {
      await finalizeAgreedPayout({
        teacherId: activeTeacher.id,
        agreedType,
        fixedAmount: finalFixed,
        percentageRate: finalPct,
        notes:
          customNote ||
          offerMessage.trim() ||
          `تم اعتماد الاتفاق النهائي (قبل الضريبة): ${[
            finalPct ? `${finalPct}%` : '',
            finalFixed ? `${finalFixed.toLocaleString()} ر.س` : '',
          ]
            .filter(Boolean)
            .join(' + ')}`,
        teacherEmail: activeTeacher.email,
        teacherName: activeTeacher.name,
        acceptedBy: 'admin',
      });

      toast.success(`تم اعتماد الاتفاق النهائي للأستاذ ${activeTeacher.name} وتفعيله بنجاح!`);
      setOfferMessage('');
      await Promise.all([loadRoomMessages(activeTeacher.id, true), loadData(true)]);
    } catch (err: any) {
      toast.error(err?.message || 'فشل اعتماد الاتفاق النهائي');
    } finally {
      setFinalizingAgreed(false);
    }
  };

  const filteredTeachers = teachers.filter((t) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q) ||
      (t.specialty || '').toLowerCase().includes(q);

    const tType = t.settings?.requested_type || 'percentage';
    const matchesType = filterType === 'all' || tType === filterType;

    const tStatus = t.settings?.status || 'pending_review';
    const matchesStatus = filterStatus === 'all' || tStatus === filterStatus;

    return matchesSearch && matchesType && matchesStatus;
  });

  const getStatusBadge = (status?: string | null) => {
    switch (status) {
      case 'agreed':
        return (
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px] font-bold">
            <CheckCircle2 className="w-3 h-3 me-1" />
            معتمد ونافذ
          </Badge>
        );
      case 'offer_sent':
        return (
          <Badge className="bg-amber-50 text-amber-800 border-amber-300 text-[11px] font-bold">
            <Sparkles className="w-3 h-3 me-1" />
            عرض مرسل للمعلم
          </Badge>
        );
      case 'in_negotiation':
        return (
          <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[11px] font-bold">
            <MessageSquare className="w-3 h-3 me-1" />
            قيد التفاوض
          </Badge>
        );
      default:
        return (
          <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[11px] font-bold">
            <Clock className="w-3 h-3 me-1" />
            بانتظار المراجعة
          </Badge>
        );
    }
  };

  const getModelLabel = (type?: string | null) => {
    switch (type) {
      case 'fixed_per_course':
        return 'مبلغ مقطوع';
      case 'percentage':
        return 'نسبة مئوية';
      case 'hybrid':
        return 'نموذج هجين';
      default:
        return 'نسبة مئوية';
    }
  };

  return (
    <div className="space-y-5 text-slate-900">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">تحتاج رد الإدارة</p>
              <h3 className="text-2xl font-black text-rose-600 mt-0.5">
                {teachers.filter((t) => t.needsAdminReply).length}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">قيد التفاوض / عروض مرسلة</p>
              <h3 className="text-2xl font-black text-blue-700 mt-0.5">
                {teachers.filter((t) => t.settings?.status === 'in_negotiation' || t.settings?.status === 'offer_sent').length}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Coins className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">اتفاقيات معتمدة</p>
              <h3 className="text-2xl font-black text-emerald-700 mt-0.5">
                {teachers.filter((t) => t.settings?.status === 'agreed').length}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-amber-200 shadow-xs bg-gradient-to-br from-amber-50/50 to-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-600 font-medium">الضريبة المطبّقة بالنظام</p>
              <h3 className="text-2xl font-black text-amber-700 mt-0.5">{totalActiveTaxRate}%</h3>
              <p className="text-[10px] text-slate-500 truncate max-w-[140px]">
                {activeTaxes.length > 0 ? activeTaxes.map((t) => t.name).join(' + ') : 'العروض قبل الضريبة'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Receipt className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Split-Pane Negotiation Chat Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[680px]">
        {/* Sidebar: Teachers Conversations List (4 cols) */}
        <Card className="lg:col-span-4 bg-white border-slate-200 shadow-xs flex flex-col overflow-hidden max-h-[760px]">
          <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-amber-600" />
                محادثات وعروض المعلمين ({filteredTeachers.length})
              </h2>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-slate-500"
                onClick={() => loadData()}
                title="تحديث"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute end-3 top-2.5 text-slate-400" />
              <Input
                placeholder="ابحث باسم المعلم أو التخصص..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-white border-slate-300 text-xs h-9 pe-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2 h-8 text-slate-700 text-[11px] focus:outline-none focus:border-amber-500"
              >
                <option value="all">كل الحالات</option>
                <option value="in_negotiation">قيد التفاوض</option>
                <option value="pending_review">بانتظار المراجعة</option>
                <option value="offer_sent">عرض مرسل</option>
                <option value="agreed">معتمد ونافذ</option>
              </select>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="bg-white border border-slate-300 rounded-lg px-2 h-8 text-slate-700 text-[11px] focus:outline-none focus:border-amber-500"
              >
                <option value="all">كل النماذج</option>
                <option value="percentage">نسبة مئوية</option>
                <option value="fixed_per_course">مبلغ مقطوع</option>
                <option value="hybrid">هجين</option>
              </select>
            </div>
          </div>

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                <span className="text-xs">جاري تحميل المحادثات والعروض...</span>
              </div>
            ) : filteredTeachers.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400 px-4">
                لا توجد طلبات أو محادثات مطابقة للبحث.
              </div>
            ) : (
              filteredTeachers.map((teacher) => {
                const isSelected = teacher.id === selectedTeacherId;
                const s = teacher.settings;
                return (
                  <button
                    key={teacher.id}
                    type="button"
                    onClick={() => handleSelectTeacher(teacher)}
                    className={`w-full text-start p-3.5 transition-all hover:bg-amber-50/40 flex flex-col gap-2 ${
                      isSelected ? 'bg-amber-50/80 border-s-4 border-s-amber-500' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-900 truncate">{teacher.name}</span>
                          {teacher.needsAdminReply && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 animate-pulse" title="بانتظار رد الإدارة" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{teacher.specialty}</p>
                      </div>
                      {getStatusBadge(s?.status)}
                    </div>

                    {/* Proposed numbers pill */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {s?.percentage_rate ? (
                        <span className="font-mono font-bold bg-amber-100/80 text-amber-900 px-2 py-0.5 rounded border border-amber-200">
                          {s.percentage_rate}% قبل الضريبة
                        </span>
                      ) : null}
                      {s?.fixed_amount ? (
                        <span className="font-mono font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
                          {Number(s.fixed_amount).toLocaleString()} ر.س
                        </span>
                      ) : null}
                      {teacher.messageCount > 0 && (
                        <span className="text-[10px] text-slate-500 ms-auto">
                          {teacher.messageCount} رسالة
                        </span>
                      )}
                    </div>

                    {/* Latest message preview */}
                    {teacher.lastMessage && (
                      <p className="text-[11px] text-slate-600 line-clamp-1 bg-white/80 px-2 py-1 rounded border border-slate-100">
                        <span className="font-bold text-slate-800">
                          {teacher.lastMessage.sender_type === 'teacher' ? 'المعلم: ' : 'الإدارة: '}
                        </span>
                        {teacher.lastMessage.message}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Active Negotiation Chat Area (8 cols) */}
        <Card className="lg:col-span-8 bg-white border-slate-200 shadow-xs flex flex-col overflow-hidden max-h-[760px]">
          {!activeTeacher ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-400">
              <MessageSquare className="w-14 h-14 text-slate-200 mb-3" />
              <p className="font-bold text-slate-600 text-base">اختر معلماً لفتح غرفة المفاوضة المباشرة</p>
              <p className="text-xs mt-1 max-w-sm">
                ستظهر هنا جميع عروض المعلم ورسائله في شكل محادثة منظمة مع حساب الضريبة قبل وبعد الخصم.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Room Header */}
              <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 text-white font-black text-base flex items-center justify-center shadow-sm shrink-0">
                    {activeTeacher.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-black text-base text-slate-900 truncate">{activeTeacher.name}</h3>
                      {getStatusBadge(activeTeacher.settings?.status)}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {activeTeacher.email} • {activeTeacher.specialty} • {getModelLabel(activeTeacher.settings?.requested_type)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowTaxSimulator((v) => !v)}
                    className="text-xs h-8 gap-1 border-amber-300 text-amber-800 bg-amber-50/70 hover:bg-amber-100"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    الضريبة والعرض
                    {showTaxSimulator ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </Button>

                  {activeTeacher.settings?.status !== 'agreed' && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={finalizingAgreed}
                      onClick={() => handleAcceptSpecificOffer()}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-8 gap-1 shadow-xs"
                    >
                      {finalizingAgreed ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BadgeCheck className="w-3.5 h-3.5" />
                      )}
                      اعتماد الاتفاق النهائي
                    </Button>
                  )}
                </div>
              </div>

              {/* Collapsible Before-Tax Offer & Tax Breakdown Panel */}
              {showTaxSimulator && (
                <div className="p-3.5 border-b border-slate-200 bg-slate-50/40">
                  <OfferTaxBreakdownCard
                    compact
                    percentageRate={
                      offerPercentage ? Number(offerPercentage) : activeTeacher.settings?.percentage_rate
                    }
                    fixedAmount={
                      offerFixed ? Number(offerFixed) : activeTeacher.settings?.fixed_amount
                    }
                    model={activeTeacher.settings?.requested_type}
                  />
                </div>
              )}

              {/* Chat Messages Stream */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-gradient-to-b from-slate-50/50 to-white">
                {loadingRoom ? (
                  <div className="py-14 flex flex-col items-center justify-center text-slate-400 gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                    <span className="text-xs">جاري تحميل سجل المفاوضة...</span>
                  </div>
                ) : roomMessages.length === 0 ? (
                  <div className="py-12 text-center space-y-2 text-slate-400">
                    <MessageSquare className="w-10 h-10 mx-auto text-slate-300" />
                    <p className="text-sm font-semibold text-slate-600">
                      لا توجد رسائل تفاوض مسجلة بعد مع {activeTeacher.name}
                    </p>
                    <p className="text-xs max-w-md mx-auto">
                      يمكنك إرسال عرض مالي من الأسفل (يُحتسب قبل الضريبة) ليصل للمعلم فوراً داخل غرفة المفاوضة.
                    </p>
                  </div>
                ) : (
                  roomMessages.map((msg, idx) => {
                    const isAdmin = msg.sender_type === 'admin';
                    const hasOffer = Boolean(msg.proposed_percentage || msg.proposed_fixed);

                    return (
                      <div
                        key={msg.id || idx}
                        className={`flex gap-2.5 ${isAdmin ? 'justify-start' : 'justify-end'}`}
                      >
                        {isAdmin && (
                          <div className="w-8 h-8 rounded-full bg-slate-900 text-amber-400 flex items-center justify-center text-xs font-black shrink-0 mt-1 shadow-xs">
                            إ
                          </div>
                        )}

                        <div
                          className={`max-w-[85%] sm:max-w-[78%] rounded-2xl p-3.5 shadow-xs border space-y-2.5 ${
                            isAdmin
                              ? 'bg-slate-900 text-white border-slate-800 rounded-ts-none'
                              : 'bg-white text-slate-900 border-amber-300/80 ring-1 ring-amber-500/10 rounded-te-none'
                          }`}
                        >
                          {/* Bubble Meta */}
                          <div className="flex items-center justify-between gap-4 text-[11px]">
                            <span className={`font-bold flex items-center gap-1 ${isAdmin ? 'text-amber-300' : 'text-amber-800'}`}>
                              {isAdmin ? (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" /> الإدارة المالية
                                </>
                              ) : (
                                <>
                                  <User className="w-3.5 h-3.5" /> {activeTeacher.name} (المعلم)
                                </>
                              )}
                            </span>
                            {msg.created_at && (
                              <span className={`text-[10px] font-mono ${isAdmin ? 'text-slate-400' : 'text-slate-400'}`}>
                                {new Date(msg.created_at).toLocaleString('ar-SA', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>

                          {/* Structured Offer Card inside chat bubble */}
                          {hasOffer && (
                            <div
                              className={`rounded-xl p-3 border space-y-2 ${
                                isAdmin
                                  ? 'bg-white/10 border-white/15'
                                  : 'bg-amber-50/90 border-amber-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] font-extrabold ${
                                    isAdmin ? 'text-amber-300' : 'text-amber-900'
                                  }`}
                                >
                                  {isAdmin ? 'عرض مالي من الإدارة' : 'عرض مقترح من المعلم'}
                                </span>
                                <Badge
                                  className={`text-[10px] font-bold ${
                                    isAdmin
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-amber-500 text-white'
                                  }`}
                                >
                                  قبل الضريبة
                                </Badge>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 font-mono">
                                {msg.proposed_percentage ? (
                                  <div
                                    className={`px-3 py-1.5 rounded-lg text-sm font-black flex items-center gap-1.5 ${
                                      isAdmin
                                        ? 'bg-white text-slate-900'
                                        : 'bg-white text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    <Percent className="w-3.5 h-3.5 text-amber-600" />
                                    {msg.proposed_percentage}% للمعلم
                                  </div>
                                ) : null}
                                {msg.proposed_fixed ? (
                                  <div
                                    className={`px-3 py-1.5 rounded-lg text-sm font-black flex items-center gap-1.5 ${
                                      isAdmin
                                        ? 'bg-white text-slate-900'
                                        : 'bg-white text-slate-900 border border-slate-200'
                                    }`}
                                  >
                                    <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                                    {Number(msg.proposed_fixed).toLocaleString()} ر.س مقطوع
                                  </div>
                                ) : null}
                              </div>

                              {/* 1-click accept teacher's offer right from their chat bubble! */}
                              {!isAdmin && activeTeacher.settings?.status !== 'agreed' && (
                                <div className="pt-1 flex items-center gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={finalizingAgreed}
                                    onClick={() =>
                                      handleAcceptSpecificOffer(
                                        msg.proposed_percentage ?? null,
                                        msg.proposed_fixed ?? null,
                                        `تمت موافقة الإدارة واعتماد عرض المعلم المقترح (قبل الضريبة)`
                                      )
                                    }
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] h-7 px-3 font-bold gap-1"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    اعتماد هذا العرض
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setAttachOffer(true);
                                      if (msg.proposed_percentage) setOfferPercentage(String(msg.proposed_percentage));
                                      if (msg.proposed_fixed) setOfferFixed(String(msg.proposed_fixed));
                                    }}
                                    className="text-[11px] h-7 px-2.5 bg-white border-amber-300 text-amber-900"
                                  >
                                    تعديل والرد بعرض مقابل
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Text Message */}
                          <p className={`text-sm leading-relaxed whitespace-pre-wrap ${isAdmin ? 'text-slate-100' : 'text-slate-800'}`}>
                            {msg.message}
                          </p>
                        </div>

                        {!isAdmin && (
                          <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs font-black shrink-0 mt-1 shadow-xs">
                            {activeTeacher.name.charAt(0)}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Chat + Structured Offer Composer */}
              <form onSubmit={handleSendOffer} className="p-3.5 border-t border-slate-200 bg-slate-50/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAttachOffer((v) => !v)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 ${
                        attachOffer
                          ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      {attachOffer ? 'مرفق عرض مالي (قبل الضريبة)' : '+ إرفاق عرض مالي'}
                    </button>
                    {attachOffer && (
                      <span className="text-[11px] text-amber-800 font-semibold">
                        الأرقام تُحتسب قبل الضريبة ({totalActiveTaxRate}% ضريبة مفعّلة)
                      </span>
                    )}
                  </div>
                </div>

                {attachOffer && (
                  <div className="grid grid-cols-2 gap-2.5 bg-white p-2.5 rounded-xl border border-amber-200/80">
                    <div>
                      <Label className="text-[11px] font-bold text-slate-700 mb-1 block">
                        نسبة المعلم قبل الضريبة (%)
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={offerPercentage}
                        onChange={(e) => setOfferPercentage(e.target.value)}
                        placeholder="مثال: 75"
                        className="h-9 text-xs font-mono bg-slate-50 border-slate-300"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] font-bold text-slate-700 mb-1 block">
                        أو مبلغ مقطوع قبل الضريبة (ر.س)
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        value={offerFixed}
                        onChange={(e) => setOfferFixed(e.target.value)}
                        placeholder="مثال: 3000"
                        className="h-9 text-xs font-mono bg-slate-50 border-slate-300"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <Textarea
                    rows={2}
                    value={offerMessage}
                    onChange={(e) => setOfferMessage(e.target.value)}
                    placeholder="اكتب ردك أو تفاصيل العرض للمعلم... (سيصل فوراً داخل شات المفاوضة)"
                    className="bg-white border-slate-300 text-slate-900 text-xs resize-none min-h-[60px]"
                  />
                  <Button
                    type="submit"
                    disabled={sendingOffer}
                    className="bg-amber-500 hover:bg-amber-600 text-white font-bold h-[60px] px-5 shrink-0 gap-1.5 shadow-sm"
                  >
                    {sendingOffer ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>إرسال</span>
                  </Button>
                </div>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
};

export default PayoutNegotiationsManagement;
