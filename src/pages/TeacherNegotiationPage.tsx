import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  MessageSquare,
  ArrowRight,
  CheckCircle2,
  Clock,
  Send,
  Loader2,
  Percent,
  Banknote,
  Coins,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  getTeacherPayoutSettings,
  getPayoutNegotiations,
  sendTeacherCounterOffer,
  finalizeAgreedPayout,
  TeacherPayoutSettings,
  PayoutNegotiationMessage,
} from '@/lib/teacherLifecycleService';
import { OfferTaxBreakdownCard } from '@/components/negotiation/OfferTaxBreakdownCard';
import { usePlatformTaxes } from '@/lib/taxService';

export const TeacherNegotiationPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { dir } = useLanguage();
  const navigate = useNavigate();
  const { totalActiveTaxRate } = usePlatformTaxes();

  const [payoutSettings, setPayoutSettings] = useState<TeacherPayoutSettings | null>(null);
  const [messages, setMessages] = useState<PayoutNegotiationMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Composer State
  const [attachOffer, setAttachOffer] = useState(true);
  const [counterFixed, setCounterFixed] = useState('');
  const [counterPercentage, setCounterPercentage] = useState('');
  const [counterMessage, setCounterMessage] = useState('');
  const [submittingCounter, setSubmittingCounter] = useState(false);
  const [acceptingOffer, setAcceptingOffer] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadNegotiationData = async (isManualRefresh = false, silent = false) => {
    if (!user) return;
    if (isManualRefresh) setRefreshing(true);
    else if (!silent) setLoading(true);

    try {
      const [settings, msgs] = await Promise.allSettled([
        getTeacherPayoutSettings(user.id),
        getPayoutNegotiations(user.id),
      ]);

      if (settings.status === 'fulfilled' && settings.value) {
        setPayoutSettings(settings.value);
      }
      if (msgs.status === 'fulfilled') {
        setMessages(msgs.value || []);
      }
    } catch (err) {
      console.error('Error loading negotiation room:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadNegotiationData();
  }, [user]);

  // Auto-poll every 8s so admin replies/offers show up live!
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      loadNegotiationData(false, true);
    }, 8000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleAcceptOffer = async (overridePct?: number | null, overrideFixed?: number | null) => {
    if (!user) return;

    const finalPct =
      overridePct !== undefined ? overridePct : payoutSettings?.percentage_rate ?? null;
    const finalFixed =
      overrideFixed !== undefined ? overrideFixed : payoutSettings?.fixed_amount ?? null;

    if (!finalPct && !finalFixed) {
      toast.error('لا يوجد عرض مالي محدد للموافقة عليه حالياً');
      return;
    }

    const agreedType =
      finalFixed && finalPct
        ? 'hybrid'
        : finalFixed
          ? 'fixed_per_course'
          : 'percentage';

    setAcceptingOffer(true);
    try {
      await finalizeAgreedPayout({
        teacherId: user.id,
        agreedType,
        fixedAmount: finalFixed,
        percentageRate: finalPct,
        notes: 'تمت موافقة المعلم على العرض المالي (قبل الضريبة) رسمياً عبر غرفة المفاوضة',
        teacherEmail: profile?.email || user.email,
        teacherName: profile?.full_name || 'معلم معتمد',
        acceptedBy: 'teacher',
      });

      toast.success('تهانينا! تم إرسال موافقتك واعتماد الاتفاق المالي بنجاح.');
      await loadNegotiationData(true);
    } catch {
      toast.error('حدث خطأ أثناء اعتماد العرض، يرجى المحاولة ثانية');
    } finally {
      setAcceptingOffer(false);
    }
  };

  const handleSendCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const pctVal = attachOffer && counterPercentage ? Number(counterPercentage) : null;
    const fixedVal = attachOffer && counterFixed ? Number(counterFixed) : null;

    if (attachOffer && !pctVal && !fixedVal) {
      toast.error('يرجى تحديد النسبة المئوية أو المبلغ المقطوع (قبل الضريبة)، أو إيقاف خيار إرفاق عرض لإرسال رسالة فقط');
      return;
    }

    const msgText =
      counterMessage.trim() ||
      (attachOffer
        ? `عرض مقترح من المعلم (قبل الضريبة): ${[
            pctVal ? `نسبة ${pctVal}%` : '',
            fixedVal ? `مبلغ مقطوع ${fixedVal.toLocaleString()} ر.س` : '',
          ]
            .filter(Boolean)
            .join(' + ')}`
        : '');

    if (!msgText) {
      toast.error('يرجى كتابة رسالة أو استفسار للإدارة المالية');
      return;
    }

    setSubmittingCounter(true);
    try {
      await sendTeacherCounterOffer({
        teacherId: user.id,
        message: msgText,
        proposedFixed: fixedVal,
        proposedPercentage: pctVal,
      });

      toast.success('تم إرسال عرضك ورسالتك إلى الإدارة المالية بنجاح!');
      setCounterMessage('');
      setCounterFixed('');
      setCounterPercentage('');
      await loadNegotiationData(true);
    } catch {
      toast.error('حدث خطأ أثناء إرسال العرض المقابل');
    } finally {
      setSubmittingCounter(false);
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'agreed':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-bold px-3 py-1 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5 me-1 inline text-emerald-700" />
            معتمد ونافذ رسمياً
          </Badge>
        );
      case 'offer_sent':
        return (
          <Badge className="bg-amber-100 text-amber-900 border-amber-300 font-bold px-3 py-1 text-xs animate-pulse">
            <Sparkles className="w-3.5 h-3.5 me-1 inline text-amber-700" />
            وصلك عرض مالي من الإدارة
          </Badge>
        );
      case 'in_negotiation':
        return (
          <Badge className="bg-blue-100 text-blue-800 border-blue-300 font-bold px-3 py-1 text-xs">
            <Clock className="w-3.5 h-3.5 me-1 inline text-blue-700" />
            قيد التفاوض والمراجعة
          </Badge>
        );
      default:
        return (
          <Badge className="bg-slate-100 text-slate-700 border-slate-300 px-3 py-1 text-xs">
            <Clock className="w-3.5 h-3.5 me-1 inline text-slate-500" />
            بانتظار مراجعة الإدارة
          </Badge>
        );
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-800" dir={dir}>
        <Loader2 className="h-10 w-10 animate-spin text-amber-600 mb-4" />
        <p className="font-semibold text-slate-600">جاري فتح غرفة المفاوضة والتوافق المالي...</p>
      </div>
    );
  }

  const isAgreed = payoutSettings?.status === 'agreed';
  const latestAdminOffer = [...messages].reverse().find((m) => m.sender_type === 'admin' && (m.proposed_percentage || m.proposed_fixed));
  const displayPct = payoutSettings?.percentage_rate ?? latestAdminOffer?.proposed_percentage ?? null;
  const displayFixed = payoutSettings?.fixed_amount ?? latestAdminOffer?.proposed_fixed ?? null;

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 selection:bg-amber-100" dir={dir}>
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-40 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-600 flex items-center justify-center shadow-md shadow-amber-500/20 text-white font-black text-xl shrink-0">
              ج
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
                  غرفة المفاوضة والتوافق المالي
                </h1>
                {getStatusBadge(payoutSettings?.status)}
              </div>
              <p className="text-xs text-slate-500 font-medium hidden sm:block">
                محادثة مباشرة وتوضيح كامل للعرض (قبل الضريبة) والضرائب المطبّقة في المنصة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadNegotiationData(true)}
              disabled={refreshing}
              className="border-slate-200 text-slate-700 hover:bg-slate-100 h-9"
            >
              <RefreshCw className={`w-3.5 h-3.5 me-1.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">تحديث</span>
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={() => navigate('/instructor')}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold h-9"
            >
              <ArrowRight className="w-4 h-4 me-1.5" />
              لوحة التحكم
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Side Column: Active Offer Card + Live Before/After Tax Breakdown (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            <Card className="bg-white border-slate-200 shadow-sm rounded-2xl overflow-hidden text-start">
              <CardHeader className="bg-gradient-to-l from-amber-50/80 to-white border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between">
                  <Badge className="bg-amber-500 text-white text-[11px] font-bold">
                    العرض المقدم يُحتسب قبل الضريبة
                  </Badge>
                  <Coins className="w-5 h-5 text-amber-600" />
                </div>
                <CardTitle className="text-base font-black text-slate-900 pt-2">
                  ملخص العرض المالي الحالي لدوراتك
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  تُحتسب حصتك المتفق عليها على إجمالي المبلغ قبل الضريبة، مع توضيح الضريبة المخصومة أدناه
                </CardDescription>
              </CardHeader>

              <CardContent className="p-5 space-y-4">
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900">تفاصيل العرض الحالي:</span>
                    <span className="text-[11px] font-bold text-amber-700 bg-white px-2 py-0.5 rounded-full border border-amber-200">
                      قبل الضريبة
                    </span>
                  </div>

                  {displayPct !== null && displayPct > 0 && (
                    <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-amber-200/80">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Percent className="w-4 h-4 text-amber-600" />
                        نسبة المعلم (قبل الضريبة):
                      </span>
                      <span className="font-mono font-black text-lg text-amber-700">
                        {displayPct}%
                      </span>
                    </div>
                  )}

                  {displayFixed !== null && displayFixed > 0 && (
                    <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Banknote className="w-4 h-4 text-emerald-600" />
                        المبلغ المقطوع (قبل الضريبة):
                      </span>
                      <span className="font-mono font-black text-lg text-slate-900">
                        {Number(displayFixed).toLocaleString()} ر.س
                      </span>
                    </div>
                  )}

                  {!displayPct && !displayFixed && (
                    <p className="text-xs text-slate-500 text-center py-2">
                      لم يتم تقديم أرقام بعد — يمكنك إرسال عرضك المقترح من شات المفاوضة.
                    </p>
                  )}

                  {payoutSettings?.notes && (
                    <div className="pt-2 border-t border-amber-200/60 text-xs">
                      <span className="font-bold text-slate-700 block mb-1">آخر ملاحظة:</span>
                      <p className="text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200 leading-relaxed">
                        "{payoutSettings.notes}"
                      </p>
                    </div>
                  )}
                </div>

                {!isAgreed && (payoutSettings?.status === 'offer_sent' || latestAdminOffer) && (
                  <div className="pt-1">
                    <Button
                      onClick={() => handleAcceptOffer()}
                      disabled={acceptingOffer}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-11 text-sm shadow-sm"
                    >
                      {acceptingOffer ? (
                        <Loader2 className="w-4 h-4 animate-spin me-2" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 me-2" />
                      )}
                      الموافقة على العرض المقدم وتفعيل الاتفاق
                    </Button>
                    <p className="text-[11px] text-slate-400 text-center mt-2">
                      بالموافقة يتم اعتماد الاتفاق وربطه تلقائياً بدفتر الحسابات وأرباح دوراتك.
                    </p>
                  </div>
                )}

                {isAgreed && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                    <p className="text-xs text-emerald-800 font-bold leading-relaxed">
                      تم اعتماد هذا الاتفاق رسمياً ومزامنته مع دفتر الحسابات لجميع مبيعاتك.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Full Tax Breakdown & Before-Tax Simulator */}
            <OfferTaxBreakdownCard
              percentageRate={
                attachOffer && counterPercentage ? Number(counterPercentage) : displayPct
              }
              fixedAmount={
                attachOffer && counterFixed ? Number(counterFixed) : displayFixed
              }
              model={payoutSettings?.requested_type}
            />
          </div>

          {/* Main Column: Live Negotiation Chat (7 cols) */}
          <div className="lg:col-span-7 text-start">
            <Card className="bg-white border-slate-200 shadow-sm rounded-2xl overflow-hidden flex flex-col min-h-[650px] max-h-[820px]">
              <CardHeader className="bg-slate-50/80 border-b border-slate-200 py-4 px-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-amber-100 text-amber-800 border border-amber-200">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div>
                      <CardTitle className="text-base font-black text-slate-900">
                        محادثة المفاوضة المباشرة مع الإدارة
                      </CardTitle>
                      <CardDescription className="text-xs text-slate-500">
                        تصل رسائلك وعروضك للإدارة فوراً في غرفة المفاوضة
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-xs font-bold">
                    {messages.length} رسالة
                  </Badge>
                </div>
              </CardHeader>

              {/* Chat Bubbles */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-gradient-to-b from-slate-50/40 to-white">
                {messages.length === 0 ? (
                  <div className="text-center py-14 text-slate-400 space-y-3">
                    <MessageSquare className="w-11 h-11 mx-auto text-slate-300 stroke-[1.5]" />
                    <p className="text-sm font-bold text-slate-600">ابدأ المفاوضة الآن بإرسال عرضك المقترح</p>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      حدد النسبة أو المبلغ المقطوع (قبل الضريبة) واكتب رسالتك أدناه لتظهر فوراً لدى الإدارة المالية.
                    </p>
                  </div>
                ) : (
                  messages.map((msg, i) => {
                    const isAdmin = msg.sender_type === 'admin';
                    const hasOffer = Boolean(msg.proposed_percentage || msg.proposed_fixed);
                    return (
                      <div
                        key={msg.id || i}
                        className={`flex gap-2.5 ${isAdmin ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isAdmin && (
                          <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs font-black shrink-0 mt-1 shadow-xs">
                            أ
                          </div>
                        )}

                        <div
                          className={`max-w-[85%] rounded-2xl p-4 shadow-xs border space-y-2.5 ${
                            isAdmin
                              ? 'bg-slate-900 text-white border-slate-800 rounded-te-none'
                              : 'bg-amber-50/90 text-slate-900 border-amber-200 rounded-ts-none'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 text-[11px] pb-1 border-b border-black/10">
                            <span className={`font-bold flex items-center gap-1 ${isAdmin ? 'text-amber-300' : 'text-amber-900'}`}>
                              {isAdmin ? (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" /> الإدارة المالية (جسوركم)
                                </>
                              ) : (
                                <>
                                  <User className="w-3.5 h-3.5" /> أنت (عرضك ورسالتك)
                                </>
                              )}
                            </span>
                            {msg.created_at && (
                              <span className="text-slate-400 font-mono text-[10px]">
                                {new Date(msg.created_at).toLocaleString('ar-SA', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>

                          {hasOffer && (
                            <div
                              className={`rounded-xl p-3 border space-y-2 ${
                                isAdmin
                                  ? 'bg-white/10 border-white/15'
                                  : 'bg-white border-amber-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`text-[11px] font-bold ${isAdmin ? 'text-amber-300' : 'text-amber-900'}`}>
                                  {isAdmin ? 'عرض مالي من الإدارة' : 'عرضك المقترح'}
                                </span>
                                <Badge
                                  className={`text-[10px] font-bold ${
                                    isAdmin ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-white'
                                  }`}
                                >
                                  قبل الضريبة
                                </Badge>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 font-mono">
                                {msg.proposed_percentage ? (
                                  <span
                                    className={`px-3 py-1 rounded-lg text-sm font-black ${
                                      isAdmin
                                        ? 'bg-white text-slate-900'
                                        : 'bg-amber-50 text-amber-900 border border-amber-200'
                                    }`}
                                  >
                                    النسبة: {msg.proposed_percentage}%
                                  </span>
                                ) : null}
                                {msg.proposed_fixed ? (
                                  <span
                                    className={`px-3 py-1 rounded-lg text-sm font-black ${
                                      isAdmin
                                        ? 'bg-white text-slate-900'
                                        : 'bg-slate-100 text-slate-900 border border-slate-200'
                                    }`}
                                  >
                                    مقطوع: {Number(msg.proposed_fixed).toLocaleString()} ر.س
                                  </span>
                                ) : null}
                              </div>

                              {isAdmin && !isAgreed && (
                                <div className="pt-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={acceptingOffer}
                                    onClick={() =>
                                      handleAcceptOffer(
                                        msg.proposed_percentage ?? null,
                                        msg.proposed_fixed ?? null
                                      )
                                    }
                                    className="bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] h-7 px-3 font-bold gap-1"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    موافقة على هذا العرض
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}

                          <p className={`text-sm leading-relaxed whitespace-pre-wrap ${isAdmin ? 'text-slate-100' : 'text-slate-800'}`}>
                            {msg.message}
                          </p>
                        </div>

                        {isAdmin && (
                          <div className="w-8 h-8 rounded-full bg-slate-900 text-amber-400 flex items-center justify-center text-xs font-black shrink-0 mt-1 shadow-xs">
                            إ
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Bottom Chat + Counter-Offer Composer */}
              <form onSubmit={handleSendCounter} className="p-4 border-t border-slate-200 bg-slate-50/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                    {attachOffer ? 'تقديم عرض مالي (قبل الضريبة)' : '+ إرفاق عرض مالي مع الرسالة'}
                  </button>
                  <span className="text-[11px] text-slate-500">
                    {totalActiveTaxRate > 0
                      ? `الضريبة المفعّلة حالياً: ${totalActiveTaxRate}% (تُعرض بشفافية في الحسابات)`
                      : 'جميع العروض تُحتسب قبل الضريبة'}
                  </span>
                </div>

                {attachOffer && (
                  <div className="grid sm:grid-cols-2 gap-2.5 bg-white p-3 rounded-xl border border-amber-200">
                    <div>
                      <Label className="text-[11px] text-slate-700 font-bold mb-1 block">
                        النسبة المقترحة قبل الضريبة (%)
                      </Label>
                      <Input
                        type="number"
                        placeholder="مثال: 80"
                        min="1"
                        max="95"
                        value={counterPercentage}
                        onChange={(e) => setCounterPercentage(e.target.value)}
                        className="bg-slate-50 border-slate-300 text-slate-900 text-xs h-9 font-mono"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] text-slate-700 font-bold mb-1 block">
                        أو مبلغ مقطوع قبل الضريبة (ر.س)
                      </Label>
                      <Input
                        type="number"
                        placeholder="مثال: 4000"
                        min="0"
                        value={counterFixed}
                        onChange={(e) => setCounterFixed(e.target.value)}
                        className="bg-slate-50 border-slate-300 text-slate-900 text-xs h-9 font-mono"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <Textarea
                    placeholder="اكتب رسالتك للإدارة أو مبررات عرضك المقترح..."
                    value={counterMessage}
                    onChange={(e) => setCounterMessage(e.target.value)}
                    className="bg-white border-slate-300 text-slate-900 text-xs min-h-[64px] leading-relaxed resize-none"
                  />
                  <Button
                    type="submit"
                    disabled={submittingCounter}
                    className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold h-[64px] px-5 shrink-0 gap-1.5 shadow-sm"
                  >
                    {submittingCounter ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>إرسال</span>
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default TeacherNegotiationPage;
