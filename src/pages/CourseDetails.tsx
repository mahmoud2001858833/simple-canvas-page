import { useState, useEffect } from "react";
import { InstallmentCountdown, useMonthlyPlan } from '@/components/installments/InstallmentCountdown';
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Clock,
  Users,
  Star,
  Play,
  Lock,
  CheckCircle,
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  BookOpen,
  Video,
  Calendar,
  ShoppingCart,
  FolderOpen,
  FileText,
  CreditCard,
  ClipboardList,
  Download,
  Maximize2,
} from "lucide-react";
import { getLessonFileUrl } from "@/lib/lessonFiles";
import { toast } from "sonner";
import { OnboardingTooltip } from "@/components/onboarding/OnboardingTooltip";
import { CourseReviews } from "@/components/course/CourseReviews";
import { CourseDetailsCard } from "@/components/course/CourseDetailsCard";
import { CourseChat } from "@/components/course/CourseChat";
import { CourseDiscussions } from "@/components/course/CourseDiscussions";
import { CourseQuestionsExperience } from "@/components/quiz/CourseQuestionsExperience";
import { CourseCommunityChat } from "@/components/community/CourseCommunityChat";
import { CourseQRCode } from "@/components/dashboard/CourseQRCode";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MessageSquare, Share2, Link2, QrCode, Send, Mail } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { effectivePaidPercentage, unlockedChapterIds } from "@/lib/installmentAccess";

// Onboarding steps for Course Details page
const courseDetailsOnboardingSteps = [
  {
    id: "course-info",
    title: "Course Information",
    title_ar: "معلومات الدورة",
    description: "View course details including duration, number of students, and lessons",
    description_ar: "شاهد تفاصيل الدورة بما في ذلك المدة وعدد الطلاب والدروس",
    target: "[data-onboarding='course-info']",
    placement: "bottom" as const,
  },
  {
    id: "course-enroll",
    title: "Enrollment Card",
    title_ar: "بطاقة الاشتراك",
    description: "See the price and enroll in the course from here",
    description_ar: "شاهد السعر واشترك في الدورة من هنا",
    target: "[data-onboarding='course-enroll']",
    placement: "left" as const,
  },
  {
    id: "course-content",
    title: "Course Content",
    title_ar: "محتوى الدورة",
    description: "Browse all lessons in this course. Free preview lessons are marked",
    description_ar: "تصفح جميع الدروس في هذا الدورة. الدروس المجانية معلمة",
    target: "[data-onboarding='course-content']",
    placement: "top" as const,
  },
  {
    id: "course-instructor",
    title: "Instructor",
    title_ar: "المدرب",
    description: "Learn more about your instructor",
    description_ar: "تعرف على مدربك أكثر",
    target: "[data-onboarding='course-instructor']",
    placement: "left" as const,
  },
];

// Helper: get lesson title in its original language (fallback)
const getLessonTitle = (lesson: any) => {
  if (lesson.title_ar && lesson.title_ar.trim()) return lesson.title_ar;
  if (lesson.title && lesson.title.trim()) return lesson.title;
  return lesson.title_ar || lesson.title || '';
};

const CourseDetails = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { language } = useLanguage();
  const { user, role } = useAuth();
  const { startOnboarding, state } = useOnboarding();
  const isRTL = language === "ar";

  const [showEnrollDialog, setShowEnrollDialog] = useState(false);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showQR, setShowQR] = useState(false);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareUrlEncoded = encodeURIComponent(shareUrl);

  const openShare = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyCourseLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(isRTL ? 'تم نسخ الرابط' : 'Link copied');
    } catch {
      toast.error(isRTL ? 'تعذر نسخ الرابط' : 'Could not copy link');
    }
  };

  const isAdminOrInstructor = role === 'admin' || role === 'instructor';

  useEffect(() => {
    if (user && state.hasSeenWelcome && !state.completedSteps.includes("course-info")) {
      const timer = setTimeout(() => {
        startOnboarding(courseDetailsOnboardingSteps);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [user, state.hasSeenWelcome, state.completedSteps, startOnboarding]);

  // Determine if id param is a UUID or a slug
  const isUUID = id ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) : false;

  // Fetch course details (supports both UUID and slug)
  const { data: course, isLoading: courseLoading } = useQuery({
    queryKey: ["course", id],
    queryFn: async () => {
      let query = supabase
        .from("courses")
        .select(`*, majors ( id, name, name_ar, colleges ( id, name, name_ar, universities ( id, name, name_ar ) ) )`);

      if (isUUID) {
        query = query.eq("id", id);
      } else {
        query = query.eq("slug", id);
      }

      const { data, error } = await query.single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  // Use resolved course UUID for all sub-queries
  const courseUUID = course?.id;

  const shareTitle = (isRTL ? course?.title_ar : course?.title) || course?.title || '';
  const shareTextEncoded = encodeURIComponent(
    isRTL ? `اطّلع على دورة: ${shareTitle}` : `Check out this course: ${shareTitle}`
  );

  const handleNativeShare = async () => {
    try {
      await (navigator as any).share({ title: shareTitle, url: shareUrl });
    } catch {
      /* user cancelled */
    }
  };

  // Fetch lessons (sorted by chapter order first, then lesson order)
  const { data: lessons = [] } = useQuery({
    queryKey: ["lessons", courseUUID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lessons")
        .select("*, chapters:chapter_id(sort_order)")
        .eq("course_id", courseUUID!)
        .order("sort_order");
      if (error) throw error;
      return (data || []).sort((a, b) => {
        const aChapterOrder = (a as any).chapters?.sort_order ?? 9999;
        const bChapterOrder = (b as any).chapters?.sort_order ?? 9999;
        if (aChapterOrder !== bChapterOrder) return aChapterOrder - bChapterOrder;
        return (a.sort_order || 0) - (b.sort_order || 0);
      });
    },
    enabled: !!courseUUID,
  });

  // Fetch chapters
  const { data: chapters = [] } = useQuery({
    queryKey: ["chapters", courseUUID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chapters")
        .select("*")
        .eq("course_id", courseUUID!)
        .order("sort_order");
      if (error) throw error;
      return data;
    },
    enabled: !!courseUUID,
  });

  // Fetch chapter files
  const { data: chapterFiles = [] } = useQuery({
    queryKey: ["chapter-files", courseUUID],
    queryFn: async () => {
      const { data, error } = await supabase.from("chapter_files" as any).select("*").eq("course_id", courseUUID!).order("sort_order");
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!courseUUID,
  });

  // Fetch quizzes
  const { data: quizzes = [] } = useQuery({
    queryKey: ["quizzes", courseUUID],
    queryFn: async () => {
      const { data, error } = await supabase.from("quizzes" as any).select("*").eq("course_id", courseUUID!).order("sort_order");
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!courseUUID,
  });

  // Fetch attachments count
  const { data: attachmentsCount = 0 } = useQuery({
    queryKey: ["attachments-count", courseUUID || id],
    queryFn: async () => {
      const lessonIds = lessons.map(l => l.id);
      if (lessonIds.length === 0) return 0;
      const { count, error } = await supabase
        .from("lesson_attachments")
        .select("*", { count: "exact", head: true })
        .in("lesson_id", lessonIds);
      if (error) return 0;
      return count || 0;
    },
    enabled: lessons.length > 0,
  });

  // Fetch enrollment status
  const { data: enrollment } = useQuery({
    queryKey: ["enrollment", courseUUID, user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("enrollments")
        .select("*")
        .eq("course_id", courseUUID!)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!courseUUID && !!user,
  });

  // Server-side authorization: active enrollment + successful payment
  const { data: paidAccess = false } = useQuery({
    queryKey: ["course-access", courseUUID, user?.id],
    queryFn: async () => {
      if (!user || !courseUUID) return false;
      const { data, error } = await supabase.rpc("user_has_course_access", {
        _user_id: user.id,
        _course_id: courseUUID,
      });
      if (error) throw error;
      return !!data;
    },
    enabled: !!courseUUID && !!user,
  });

  const { data: monthlyPlan } = useMonthlyPlan(courseUUID, user?.id);

  // Fetch user's paid payments for this course (handles cumulative installments & immediate access)
  const { data: paidCoursePayments = [] } = useQuery({
    queryKey: ["user-course-paid-payments", courseUUID, user?.id],
    queryFn: async () => {
      if (!user || !courseUUID) return [];
      const { data, error } = await supabase
        .from("payments")
        .select("id, amount, status, installment_plan")
        .eq("user_id", user.id)
        .eq("course_id", courseUUID)
        .eq("status", "paid");
      if (error) return [];
      return data || [];
    },
    enabled: !!courseUUID && !!user,
  });

  // Self-heal enrollment if user has a paid payment in DB but enrollment row is missing or inactive
  useEffect(() => {
    if (!user || !courseUUID || paidCoursePayments.length === 0) return;
    if (!enrollment || enrollment.status !== "active") {
      supabase
        .rpc("confirm_payment_on_return" as any, { p_payment_id: paidCoursePayments[0].id })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["enrollment", courseUUID, user.id] });
          queryClient.invalidateQueries({ queryKey: ["course-access", courseUUID, user.id] });
          queryClient.invalidateQueries({ queryKey: ["my-enrollments"] });
        });
    }
  }, [user, courseUUID, paidCoursePayments, enrollment, queryClient]);


  // Fetch lesson progress
  const { data: lessonProgress = [] } = useQuery({
    queryKey: ["lesson-progress", courseUUID, user?.id],
    queryFn: async () => {
      if (!user) return [];
      const lessonIds = lessons.map((l) => l.id);
      if (lessonIds.length === 0) return [];
      const { data, error } = await supabase
        .from("lesson_progress")
        .select("*")
        .eq("user_id", user.id)
        .in("lesson_id", lessonIds);
      if (error) throw error;
      return data;
    },
    enabled: !!courseUUID && !!user && lessons.length > 0,
  });

  // Fetch enrollment count (only for admin/instructor)
  const { data: enrollmentCount = 0 } = useQuery({
    queryKey: ["enrollment-count", courseUUID],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("enrollments")
        .select("*", { count: "exact", head: true })
        .eq("course_id", courseUUID!);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!courseUUID && isAdminOrInstructor,
  });

  // Fetch average rating
  const { data: avgRating } = useQuery({
    queryKey: ["course-avg-rating", courseUUID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_reviews")
        .select("rating")
        .eq("course_id", courseUUID!);
      if (error) throw error;
      if (!data || data.length === 0) return { avg: 0, count: 0 };
      const avg = data.reduce((s, r) => s + r.rating, 0) / data.length;
      return { avg, count: data.length };
    },
    enabled: !!courseUUID,
  });

  // Fetch instructor profile safely
  const { data: instructor } = useQuery({
    queryKey: ["instructor", course?.instructor_id],
    queryFn: async () => {
      if (!course?.instructor_id) return null;
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name, full_name_ar, avatar_url")
          .eq("id", course.instructor_id)
          .maybeSingle();
        if (error) return null;
        return data;
      } catch {
        return null;
      }
    },
    enabled: !!course?.instructor_id,
  });

  // Enroll mutation
  const enrollMutation = useMutation({
    mutationFn: async () => {
      const targetCourseId = courseUUID || course?.id;
      if (!user || !targetCourseId) throw new Error("Not authenticated or course not found");
      // Server-side: only succeeds if the course is really free in the database
      const { data: res, error: enrollError } = await (supabase as any).rpc("enroll_free_course", {
        p_course_id: targetCourseId,
        p_coupon_code: null,
      });
      if (enrollError) throw enrollError;
      if (!res?.success) throw new Error(res?.error || "Enrollment failed");
      return res;
    },
    onSuccess: () => {
      const targetCourseId = courseUUID || course?.id;
      queryClient.invalidateQueries({ queryKey: ["enrollment", targetCourseId] });
      queryClient.invalidateQueries({ queryKey: ["enrollment", targetCourseId, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["enrollment", id, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["course-access", targetCourseId] });
      queryClient.invalidateQueries({ queryKey: ["course-access", targetCourseId, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["course-access", id, user?.id] });
      queryClient.invalidateQueries({ queryKey: ["lessons", targetCourseId] });
      queryClient.invalidateQueries({ queryKey: ["lessons", id] });
      setShowEnrollDialog(false);
      toast.success(isRTL ? "تم الاشتراك بنجاح!" : "Enrolled successfully!");
    },
    onError: (error) => {
      console.error("Enrollment error:", error);
      toast.error(isRTL ? "حدث خطأ أثناء الاشتراك" : "Enrollment failed");
    },
  });

  const handleEnroll = async () => {
    if (!user) { navigate("/login"); return; }
    setShowEnrollDialog(true);
  };

  const confirmEnroll = async () => {
    setIsEnrolling(true);
    await enrollMutation.mutateAsync();
    setIsEnrolling(false);
  };

  // Calculate progress
  const completedLessons = lessonProgress.filter((p) => p.completed).length;
  const progressPercent = lessons.length > 0 ? (completedLessons / lessons.length) * 100 : 0;
  const totalDuration = lessons.reduce((acc, lesson) => acc + (lesson.duration_minutes || 0), 0);

  // Active paid enrollment check (either active enrollment + RPC check OR verified paid payments for this course)
  const isEnrolledActive =
    (enrollment?.status === "active" && paidAccess) || paidCoursePayments.length > 0;

  // Chapter-based installment access logic
  // Monthly installment: access expires at the end of each paid month
  const enrollmentExpired = !!(enrollment as any)?.expires_at
    && new Date((enrollment as any).expires_at).getTime() < Date.now();

  const paidPercentage = effectivePaidPercentage(
    enrollment?.status === "active" ? Number((enrollment as any)?.paid_percentage ?? 100) : 0,
    paidCoursePayments as any[],
  );

  // Preview-only chapters are free and don't consume the paid installment quota
  const previewOnlyChapters = chapters.filter(ch => {
    const chLessons = lessons.filter(l => (l as any).chapter_id === ch.id);
    return chLessons.length > 0 && chLessons.every(l => l.is_preview);
  });

  // Installments unlock whole chapters, balanced by lesson count (see lib/installmentAccess)
  const accessibleChapterIds = new Set([
    ...previewOnlyChapters.map(ch => ch.id),
    ...unlockedChapterIds(paidPercentage, chapters, lessons as any[], (enrollment as any)?.legacy_unlocked_chapters),
  ]);

  const chaptersWithContent = chapters.filter(ch => lessons.some(l => (l as any).chapter_id === ch.id));
  const totalChaptersCount = chaptersWithContent.length || 1;
  const accessibleChapterCount = Math.min(totalChaptersCount, accessibleChapterIds.size);

  const isQuestionsCourse = (course as any)?.category === 'questions';

  // Admin: free access to everything. Instructor: free access to own courses only.
  const hasStaffFreeAccess = role === 'admin'
    || (role === 'instructor' && !!user && !!(course as any)?.instructor_id && (course as any).instructor_id === user.id);

  const isChapterAccessible = (chapterId: string | null) => {
    if (hasStaffFreeAccess) return true;
    if (chapterId && previewOnlyChapters.some(ch => ch.id === chapterId)) return !!user;
    if (!isEnrolledActive) return false;
    if (enrollmentExpired) return false;

    if (paidPercentage >= 100) return true;
    if (!chapterId) return true; // lessons without chapters are always accessible
    if (isQuestionsCourse && lessons.length === 0 && chapters.length > 0) {
      const unlockedCount = Math.max(1, Math.ceil((paidPercentage / 100) * chapters.length));
      const chIndex = chapters.findIndex(ch => ch.id === chapterId);
      return chIndex >= 0 && chIndex < unlockedCount;
    }
    return accessibleChapterIds.has(chapterId);
  };

  const isLessonAccessible = (lesson: any, _index: number) => {
    if (lesson.is_preview) return !!user;
    if (hasStaffFreeAccess) return true;
    if (!isEnrolledActive) return false;
    if (enrollmentExpired) return false;
    if (paidPercentage >= 100) return true;

    return isChapterAccessible(lesson.chapter_id);
  };

  const getLessonProgressData = (lessonId: string) => {
    return lessonProgress.find((p) => p.lesson_id === lessonId);
  };

  // Group lessons by chapter
  const groupedContent = () => {
    const groups: { chapter: any | null; lessons: { lesson: any; globalIndex: number }[] }[] = [];
    const chapterMap = new Map<string, { lesson: any; globalIndex: number }[]>();
    const noChapter: { lesson: any; globalIndex: number }[] = [];

    lessons.forEach((lesson, globalIndex) => {
      const chId = (lesson as any).chapter_id;
      if (chId && chapters.some(c => c.id === chId)) {
        if (!chapterMap.has(chId)) chapterMap.set(chId, []);
        chapterMap.get(chId)!.push({ lesson, globalIndex });
      } else {
        noChapter.push({ lesson, globalIndex });
      }
    });

    chapters.forEach(ch => {
      groups.push({ chapter: ch, lessons: chapterMap.get(ch.id) || [] });
    });

    if (noChapter.length > 0) {
      groups.push({ chapter: null, lessons: noChapter });
    }

    return groups;
  };

  if (courseLoading) {
    return (
      <div className="dark theme-josoor min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="dark theme-josoor min-h-screen bg-background text-foreground flex flex-col items-center justify-center">
        <GraduationCap className="h-16 w-16 text-muted-foreground mb-4" />
        <h1 className="text-2xl font-bold mb-2">{isRTL ? "الدورة غير موجود" : "Course Not Found"}</h1>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/courses">{isRTL ? "العودة للدورات" : "Back to Courses"}</Link>
        </Button>
      </div>
    );
  }

  const groups = groupedContent();

  const seoTitle = shareTitle || (isRTL ? "تفاصيل الدورة" : "Course details");
  const seoDescription = ((isRTL ? (course as any)?.description_ar : (course as any)?.description) || (course as any)?.description || (isRTL ? `تعرّف على دورة ${seoTitle} على منصة جسوركم.` : `Learn more about ${seoTitle} on Josoorkom.`)).toString().slice(0, 155);
  const courseUrl = `https://josoorcom.com/courses/${(course as any)?.slug || (course as any)?.id || ""}`;
  const courseJsonLd = course ? {
    "@context": "https://schema.org",
    "@type": "Course",
    name: seoTitle,
    description: seoDescription,
    url: courseUrl,
    image: ((course as any)?.thumbnail_url || (course as any)?.image_url) || undefined,
    provider: { "@type": "EducationalOrganization", name: "جسوركم - Josoorkom", url: "https://josoorcom.com" },
    ...(instructor ? { instructor: { "@type": "Person", name: (instructor as any)?.full_name || (instructor as any)?.full_name_ar } } : {}),
  } : null;

  return (
    <>
    <Helmet>
      <title>{`${seoTitle} | ${isRTL ? "جسوركم" : "Josoorkom"}`}</title>
      <meta name="description" content={seoDescription} />
      <link rel="canonical" href={courseUrl} />
      <meta property="og:type" content="website" />
      <meta property="og:title" content={`${seoTitle} | ${isRTL ? "جسوركم" : "Josoorkom"}`} />
      <meta property="og:description" content={seoDescription} />
      <meta property="og:url" content={courseUrl} />
      {((course as any)?.thumbnail_url || (course as any)?.image_url) && <meta property="og:image" content={((course as any).thumbnail_url || (course as any).image_url)} />}
      {courseJsonLd && <script type="application/ld+json">{JSON.stringify(courseJsonLd)}</script>}
    </Helmet>
    <OnboardingTooltip />
    <div className={`dark theme-josoor min-h-screen bg-background text-foreground ${isRTL ? "rtl" : "ltr"}`} dir={isRTL ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="josoor-hero text-white py-12">
        <div className="container mx-auto px-4">
          <Button
            variant="ghost"
            size="sm"
            className="mb-4 text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10"
            onClick={() => navigate("/courses")}
          >
            {isRTL ? (
              <><ArrowRight className="h-4 w-4 ml-2" />العودة للدورات</>
            ) : (
              <><ArrowLeft className="h-4 w-4 mr-2" />Back to Courses</>
            )}
          </Button>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Course Info */}
            <div className="lg:col-span-2" data-onboarding="course-info">
              <div className="flex flex-wrap gap-2 mb-4">
                {course.is_featured && (
                  <Badge className="bg-yellow-500">
                    <Star className="h-3 w-3 mr-1" />{isRTL ? "مميز" : "Featured"}
                  </Badge>
                )}
                {(course.majors as any) && (
                  <Badge variant="secondary">
                    {isRTL ? (course.majors as any).name_ar : (course.majors as any).name}
                  </Badge>
                )}
              </div>

              <h1 className="text-3xl md:text-4xl font-bold mb-4">
                {isRTL ? course.title_ar : course.title}
              </h1>

              <p className="text-lg opacity-90 mb-6">
                {isRTL ? course.description_ar : course.description}
              </p>

              <div className="flex flex-wrap items-center gap-6 text-sm">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  <span>{course.duration_hours} {isRTL ? "ساعة" : "hours"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  <span>{lessons.length} {isRTL ? "درس" : "lessons"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Video className="h-5 w-5" />
                  <span>{totalDuration} {isRTL ? "دقيقة" : "min"}</span>
                </div>
                {avgRating && avgRating.count > 0 && (
                  <div className="flex items-center gap-2">
                    <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                    <span>{avgRating.avg.toFixed(1)} ({avgRating.count})</span>
                  </div>
                )}
              </div>
            </div>

            {/* Enrollment Card */}
            <div className="lg:col-span-1">
              <Card className="bg-card text-foreground sticky top-4 border-accent/25 shadow-gold" data-onboarding="course-enroll">
                {course.thumbnail_url ? (
                  <img src={course.thumbnail_url} alt={isRTL ? course.title_ar : course.title} className="w-full h-48 object-cover rounded-t-lg" />
                ) : (
                  <div className="w-full h-48 bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center rounded-t-lg">
                    <GraduationCap className="h-16 w-16 text-primary/40" />
                  </div>
                )}

                <CardContent className="pt-6">
                  <div className="flex items-baseline gap-2 mb-4">
                    <span className="text-3xl font-bold text-primary">{course.price} {isRTL ? "ر.س" : "SAR"}</span>
                    {course.original_price && course.original_price > (course.price || 0) && (
                      <span className="text-lg text-muted-foreground line-through">{course.original_price}</span>
                    )}
                  </div>

                  <InstallmentCountdown plan={monthlyPlan} isRTL={isRTL} className="mb-4" />

                  {/* Installment info */}
                  {isEnrolledActive && paidPercentage < 100 && (
                    <div className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                      <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                        {isRTL ? `المدفوع: ${paidPercentage}% - متاح ${accessibleChapterCount} من ${totalChaptersCount} فصل` : `Paid: ${paidPercentage}% - ${accessibleChapterCount} of ${totalChaptersCount} chapters available`}
                      </p>
                      <Button size="sm" className="mt-2 w-full" onClick={() => navigate(`/checkout/${courseUUID || id}`)}>
                        <CreditCard className="h-4 w-4 mr-2" />
                        {isRTL ? 'ادفع القسط التالي' : 'Pay Next Installment'}
                      </Button>
                    </div>
                  )}

                  {isEnrolledActive || hasStaffFreeAccess ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-green-600">
                        <CheckCircle className="h-5 w-5" />
                        <span className="font-medium">
                          {hasStaffFreeAccess && !isEnrolledActive
                            ? (isRTL ? (role === 'admin' ? 'وصول الأدمن الكامل' : 'وصول المعلم لدورتك') : 'Full access')
                            : (isRTL ? "أنت مشترك في هذه الدورة" : "You're enrolled")}
                        </span>
                      </div>
                      <div>
                        <div className="flex justify-between text-sm mb-2">
                          <span>{isRTL ? "التقدم" : "Progress"}</span>
                          <span>{completedLessons}/{lessons.length}</span>
                        </div>
                        <Progress value={progressPercent} className="h-2" />
                      </div>
                      {isQuestionsCourse ? (
                        <Button
                          className="w-full btn-gold font-bold"
                          size="lg"
                          onClick={() => {
                            document.getElementById('questions-course-hub')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                        >
                          <ClipboardList className="h-4 w-4 me-2" />
                          {isRTL ? "دخول بنك الأسئلة والامتحانات" : "Open Question Bank & Exams"}
                        </Button>
                      ) : lessons.length > 0 ? (
                        <Button className="w-full" size="lg" asChild>
                          <Link to={`/courses/${(course as any)?.slug || courseUUID || id}/lessons/${lessons[0].id}`}>
                            <Play className="h-4 w-4 mr-2" />{isRTL ? "متابعة التعلم" : "Continue Learning"}
                          </Link>
                        </Button>
                      ) : (
                        <Button className="w-full" size="lg" disabled variant="secondary">
                          {isRTL ? "لم تتم إضافة دروس بعد" : "No lessons available"}
                        </Button>
                      )}
                      {course?.instructor_id && isEnrolledActive && (
                        <Button variant="outline" className="w-full" onClick={() => setShowChat(true)}>
                          <MessageSquare className="h-4 w-4 me-2" />
                          {isRTL ? 'تواصل مع المعلم' : 'Contact Instructor'}
                        </Button>
                      )}
                    </div>
                  ) : (course?.price === 0 || course?.price === null) ? (
                    <Button className="w-full" size="lg" onClick={() => { if (!user) { navigate("/login"); return; } handleEnroll(); }} disabled={isEnrolling}>
                      <GraduationCap className="h-4 w-4 mr-2" />
                      {isEnrolling ? (isRTL ? "جاري التسجيل..." : "Enrolling...") : (isRTL ? "سجّل مجاناً" : "Enroll for Free")}
                    </Button>
                  ) : (
                    <div className="space-y-2">
                      <Button className="w-full" size="lg" onClick={() => { if (!user) { navigate("/login"); return; } navigate(`/checkout/${courseUUID || id}?installment=100`); }}>
                        <ShoppingCart className="h-4 w-4 mr-2" />{isRTL ? "اشتري الآن" : "Buy Now"}
                      </Button>
                      <Button variant="outline" className="w-full" onClick={() => { if (!user) { navigate("/login"); return; } navigate(`/checkout/${courseUUID || id}?installment=33`); }}>
                        <CreditCard className="h-4 w-4 me-2" />
                        {isRTL ? "الشراء بالتقسيط (ادفع 1/3)" : "Pay in installments (1/3)"}
                      </Button>
                      {(course as any)?.monthly_installment_enabled && (
                        <Button variant="outline" className="w-full" onClick={() => { if (!user) { navigate("/login"); return; } navigate(`/checkout/${courseUUID || id}?plan=monthly`); }}>
                          <Calendar className="h-4 w-4 me-2" />
                          {isRTL
                            ? `التقسيط على ${(course as any)?.monthly_installment_months || 3} أشهر`
                            : `${(course as any)?.monthly_installment_months || 3}-month plan`}
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Share options */}
                  <div className="mt-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="secondary" className="w-full">
                          <Share2 className="h-4 w-4 me-2" />
                          {isRTL ? "مشاركة الدورة" : "Share course"}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="center" className="w-56 bg-popover z-50">
                        <DropdownMenuLabel>{isRTL ? "مشاركة عبر" : "Share via"}</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleCopyCourseLink}>
                          <Link2 className="h-4 w-4 me-2" />{isRTL ? "نسخ الرابط" : "Copy link"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setShowQR(true)}>
                          <QrCode className="h-4 w-4 me-2" />{isRTL ? "باركود الدورة" : "Course QR code"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => openShare(`https://wa.me/?text=${shareTextEncoded}%20${shareUrlEncoded}`)}>
                          <MessageSquare className="h-4 w-4 me-2" />{isRTL ? "واتساب" : "WhatsApp"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openShare(`https://t.me/share/url?url=${shareUrlEncoded}&text=${shareTextEncoded}`)}>
                          <Send className="h-4 w-4 me-2" />{isRTL ? "تيليجرام" : "Telegram"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openShare(`https://twitter.com/intent/tweet?url=${shareUrlEncoded}&text=${shareTextEncoded}`)}>
                          <Share2 className="h-4 w-4 me-2" />X (Twitter)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openShare(`https://www.facebook.com/sharer/sharer.php?u=${shareUrlEncoded}`)}>
                          <Share2 className="h-4 w-4 me-2" />Facebook
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openShare(`mailto:?subject=${shareTextEncoded}&body=${shareUrlEncoded}`)}>
                          <Mail className="h-4 w-4 me-2" />{isRTL ? "بريد إلكتروني" : "Email"}
                        </DropdownMenuItem>
                        {typeof navigator !== 'undefined' && (navigator as any).share && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={handleNativeShare}>
                              <Share2 className="h-4 w-4 me-2" />{isRTL ? "خيارات المشاركة في جهازك" : "More options"}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Question-Bank Course Experience (Sections + Full-Screen Exams + Random Exam + Mistakes Flashcards) */}
            {(isQuestionsCourse || (lessons.length === 0 && quizzes.length > 0)) ? (
              <CourseQuestionsExperience
                courseId={courseUUID || id!}
                courseTitle={isRTL ? (course?.title_ar || course?.title || '') : (course?.title || course?.title_ar || '')}
                chapters={chapters}
                quizzes={quizzes}
                hasFullAccess={hasStaffFreeAccess || (isEnrolledActive && !enrollmentExpired && paidPercentage >= 100)}
                isChapterAccessible={isChapterAccessible}
                onRequestEnroll={() => {
                  if (!user) {
                    navigate('/login');
                    return;
                  }
                  if (course?.price === 0 || course?.price === null) {
                    handleEnroll();
                  } else {
                    navigate(`/checkout/${courseUUID || id}?installment=100`);
                  }
                }}
              />
            ) : (
            /* Course Content - grouped by chapters */
            <Card data-onboarding="course-content">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />{isRTL ? "محتوى الدورة" : "Course Content"}
                  {lessons.length > 0 && (
                    <Badge variant="secondary" className="text-xs ms-2">
                      {(() => {
                        const chaptersWithLessons = chapters.filter(ch => 
                          lessons.some(l => (l as any).chapter_id === ch.id)
                        ).length;
                        return chaptersWithLessons > 0 ? `${chaptersWithLessons} ${isRTL ? "فصل" : "chapters"} • ` : '';
                      })()}
                      {lessons.length} {isRTL ? "درس" : "lessons"}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {lessons.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">
                    {isRTL ? "لم تتم إضافة دروس بعد" : "No lessons added yet"}
                  </p>
                ) : (
                  <Accordion type="multiple" defaultValue={groups.filter(g => g.lessons.length > 0).map(g => g.chapter?.id || 'no-chapter')} className="w-full space-y-2">
                    {groups
                      .filter(group => group.lessons.length > 0)
                      .map((group) => {
                      const chapterLessonsCount = group.lessons.length;
                      const chapterCompletedCount = group.lessons.filter(({ lesson }) => getLessonProgressData(lesson.id)?.completed).length;
                      const chapterDuration = group.lessons.reduce((sum, { lesson }) => sum + (lesson.duration_minutes || 0), 0);
                      const chapterAccessible = isChapterAccessible(group.chapter?.id || null);

                      return (
                        <AccordionItem
                          key={group.chapter?.id || 'no-chapter'}
                          value={group.chapter?.id || 'no-chapter'}
                          className={`border rounded-lg px-1 overflow-hidden`}
                        >
                          <AccordionTrigger className="hover:no-underline py-4">
                            <div className="flex items-center gap-3 text-start w-full">
                              <div className={`flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${chapterAccessible ? 'bg-primary/10' : 'bg-muted'}`}>
                                {chapterAccessible ? (
                                  <FolderOpen className="h-5 w-5 text-primary" />
                                ) : (
                                  <Lock className="h-5 w-5 text-muted-foreground" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h3 className="font-semibold text-sm">
                                  {group.chapter
                                    ? (isRTL ? (group.chapter.title_ar || group.chapter.title) : (group.chapter.title || group.chapter.title_ar))
                                    : (isRTL ? 'دروس عامة' : 'General Lessons')}
                                </h3>
                                <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                                  <span>{chapterLessonsCount} {isRTL ? "درس" : "lessons"}</span>
                                  {chapterDuration > 0 && <span>{chapterDuration} {isRTL ? "دقيقة" : "min"}</span>}
                                  {isEnrolledActive && chapterCompletedCount > 0 && (
                                    <span className="text-green-600">{chapterCompletedCount}/{chapterLessonsCount} {isRTL ? "مكتمل" : "done"}</span>
                                  )}
                                  {!chapterAccessible && (
                                    <Badge variant="outline" className="text-xs text-amber-600 border-amber-300">
                                      <Lock className="h-3 w-3 mr-1" />
                                      {isRTL ? 'يتطلب دفع' : 'Requires Payment'}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="pb-3">
                            {/* Show pay button for locked chapters */}
                            {!chapterAccessible && isEnrolledActive && (
                              <div className="mx-3 mb-3 p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                                <p className="text-sm text-amber-800 dark:text-amber-200 mb-3">
                                  {isRTL 
                                    ? 'هذا الفصل مقفل. ادفع القسط التالي لفتحه.'
                                    : 'This chapter is locked. Pay the next installment to unlock it.'}
                                </p>
                                <Button size="sm" className="w-full" onClick={() => navigate(`/checkout/${courseUUID || id}`)}>
                                  <CreditCard className="h-4 w-4 mr-2" />
                                  {isRTL ? 'ادفع للمتابعة' : 'Pay to Continue'}
                                </Button>
                              </div>
                            )}
                            <div className="space-y-1 pt-1">
                              {group.lessons.map(({ lesson, globalIndex }) => {
                                const progress = getLessonProgressData(lesson.id);
                                const accessible = isLessonAccessible(lesson, globalIndex);
                                const title = getLessonTitle(lesson);

                                return (
                                  <div
                                    key={lesson.id}
                                    className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                                      accessible || (lesson.is_preview && !user) ? 'hover:bg-muted/60 cursor-pointer' : 'cursor-default'
                                    }`}
                                    onClick={() => {
                                      if (accessible) {
                                        navigate(`/courses/${courseUUID || id}/lessons/${lesson.id}`);
                                      } else if (!user) {
                                        if (lesson.is_preview) {
                                          toast.info(isRTL ? 'يرجى تسجيل الدخول أولاً لمشاهدة فيديو المعاينة المجاني' : 'Please log in first to watch the free preview video');
                                          navigate(`/login?redirect=${encodeURIComponent(`/courses/${courseUUID || id}/lessons/${lesson.id}`)}`);
                                        } else {
                                          toast.info(isRTL ? 'سجّل دخولك أولاً ثم اشترِ الدورة لمشاهدة هذا الدرس' : 'Please login and purchase the course to watch this lesson');
                                          navigate('/login');
                                        }
                                      } else if (!isEnrolledActive) {
                                        if (course?.price === 0 || course?.price === null) {
                                          handleEnroll();
                                        } else {
                                          toast.info(isRTL ? 'اشترِ الدورة لمشاهدة هذا الدرس' : 'Purchase the course to watch this lesson');
                                          navigate(`/checkout/${courseUUID || id}`);
                                        }
                                      } else if (isEnrolledActive) {
                                        navigate(`/checkout/${courseUUID || id}`);
                                      }
                                    }}
                                  >
                                    <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                                      progress?.completed ? "bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400" : "bg-muted text-muted-foreground"
                                    }`}>
                                      {progress?.completed ? <CheckCircle className="h-4 w-4" /> : globalIndex + 1}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-medium truncate">
                                          {title || (isRTL ? `الدرس ${globalIndex + 1}` : `Lesson ${globalIndex + 1}`)}
                                        </span>
                                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 bg-primary/10 text-primary">
                                          <Video className="h-2.5 w-2.5 me-0.5" />
                                          {isRTL ? "درس" : "Lesson"}
                                        </Badge>
                                        {lesson.is_preview && (
                                          <Badge variant="outline" className={`text-xs flex-shrink-0 ${!user ? 'text-amber-600 border-amber-300 dark:text-amber-400 dark:border-amber-700' : 'text-green-600 border-green-300 dark:text-green-400 dark:border-green-700'}`}>
                                            {isRTL ? "معاينة مجانية" : "Free Preview"}
                                            {!user && (
                                              <span className="text-[10px] opacity-80 ms-1 font-normal">
                                                ({isRTL ? "يلزم تسجيل الدخول" : "Login required"})
                                              </span>
                                            )}
                                          </Badge>
                                        )}
                                      </div>
                                      {lesson.duration_minutes > 0 && (
                                        <span className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                          <Video className="h-3 w-3" />{lesson.duration_minutes} {isRTL ? "دقيقة" : "min"}
                                        </span>
                                      )}
                                    </div>
                                    {accessible ? (
                                      <Play className="h-4 w-4 text-primary flex-shrink-0" />
                                    ) : lesson.is_preview && !user ? (
                                      <Lock className="h-4 w-4 text-amber-500 flex-shrink-0" />
                                    ) : (
                                      <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                    )}
                                  </div>
                                );
                              })}

                              {/* Chapter Files */}
                              {group.chapter && chapterFiles.filter((f: any) => f.chapter_id === group.chapter.id).map((file: any) => {
                                const fileAccessible = (isEnrolledActive && chapterAccessible) || hasStaffFreeAccess;
                                return (
                                  <div key={`file-${file.id}`} className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/60">
                                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                                      <FileText className="h-4 w-4 text-blue-600" />
                                    </div>
                                     <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-medium truncate">{isRTL ? file.title_ar : file.title}</span>
                                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                                          <FileText className="h-2.5 w-2.5 me-0.5" />
                                          {isRTL ? "ملف" : "File"}
                                        </Badge>
                                      </div>
                                     </div>
                                    {fileAccessible ? (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const signed = await getLessonFileUrl(file.file_url);
                                          if (!signed) {
                                            toast.error(isRTL ? 'لا تملك صلاحية الوصول لهذا الملف' : 'You do not have access to this file');
                                            return;
                                          }
                                          window.open(signed, '_blank', 'noopener,noreferrer');
                                        }}
                                      >
                                        <Download className="h-4 w-4 text-primary" />
                                      </button>
                                    ) : (
                                      <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                    )}
                                  </div>
                                );
                              })}

                              {/* Quizzes */}
                              {group.chapter && quizzes.filter((q: any) => q.chapter_id === group.chapter.id).map((quiz: any) => {
                                const quizAccessible = (isEnrolledActive && chapterAccessible) || hasStaffFreeAccess;
                                return (
                                  <div
                                    key={`quiz-${quiz.id}`}
                                    className={`flex items-center gap-3 p-3 rounded-lg hover:bg-muted/60 ${quizAccessible ? 'cursor-pointer' : ''}`}
                                    onClick={() => {
                                      if (!quizAccessible) return;
                                      if (quiz.quiz_type === 'pdf' && quiz.file_url) {
                                        getLessonFileUrl(quiz.file_url).then((signed) => {
                                          if (!signed) {
                                            toast.error(isRTL ? 'لا تملك صلاحية الوصول لهذا الملف' : 'You do not have access to this file');
                                            return;
                                          }
                                          window.open(signed, '_blank', 'noopener,noreferrer');
                                        });
                                      } else if (quiz.quiz_type === 'interactive') {
                                        navigate(`/quiz/${quiz.id}`);
                                      }
                                    }}
                                  >
                                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                                      <ClipboardList className="h-4 w-4 text-purple-600" />
                                    </div>
                                     <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-medium truncate">{isRTL ? quiz.title_ar : quiz.title}</span>
                                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 flex-shrink-0 bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                                          <ClipboardList className="h-2.5 w-2.5 me-0.5" />
                                          {isRTL ? "امتحان" : "Quiz"}
                                        </Badge>
                                      </div>
                                      <p className="text-xs text-muted-foreground">
                                        {quiz.quiz_type === 'pdf' ? 'PDF' : (isRTL ? 'كويز إلكتروني' : 'Interactive Quiz')}
                                      </p>
                                     </div>
                                    {quizAccessible ? (
                                      <ClipboardList className="h-4 w-4 text-primary flex-shrink-0" />
                                    ) : (
                                      <Lock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                  </Accordion>
                )}
              </CardContent>
            </Card>
            )}

            {/* Reviews Section */}
            <CourseReviews courseId={courseUUID || id!} isRTL={isRTL} />

            {/* Course Community & Group Chat */}
            {(isEnrolledActive || hasStaffFreeAccess) && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {isRTL ? "مجتمع وقروب الدورة التفاعلي 💬" : "Course Community & Group Chat"}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {isRTL
                        ? "شات مباشر، مشاركة الصور والمستندات، واستطلاعات الرأي مع معلم الدورة والزملاء"
                        : "Live group chat, media sharing, and polls with instructor and classmates"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/courses/${courseUUID || id}/community`)}
                    className="ms-auto gap-1.5 text-xs text-primary border-primary/20 hover:bg-primary/5 shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>{isRTL ? "عرض في صفحة كاملة" : "Full Page"}</span>
                  </Button>
                </div>

                <CourseCommunityChat
                  courseId={courseUUID || id!}
                  courseTitle={course?.title_ar || course?.title || ""}
                  instructorId={course?.instructor_id}
                  instructorName={instructor?.full_name_ar || instructor?.full_name}
                  thumbnailUrl={course?.thumbnail_url}
                />
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-6">
            {/* Instructor Card */}
            {instructor && (
              <Card data-onboarding="course-instructor">
                <CardHeader>
                  <CardTitle className="text-lg">{isRTL ? "المدرس" : "Instructor"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                      {instructor.avatar_url ? (
                        <img src={instructor.avatar_url} alt={instructor.full_name || ""} className="w-full h-full rounded-full object-cover" />
                      ) : (
                        <GraduationCap className="h-8 w-8 text-primary" />
                      )}
                    </div>
                    <div>
                      <p className="font-semibold">{isRTL ? instructor.full_name_ar || instructor.full_name : instructor.full_name}</p>
                      <p className="text-sm text-muted-foreground">{isRTL ? "مدرس" : "Instructor"}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Enhanced Course Details Card */}
            <CourseDetailsCard
              course={course}
              lessons={lessons}
              chaptersCount={chapters.length}
              attachmentsCount={attachmentsCount}
              totalDuration={totalDuration}
            />
          </div>
        </div>
      </div>

      {/* Enrollment Dialog */}
      <Dialog open={showEnrollDialog} onOpenChange={setShowEnrollDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isRTL ? "تأكيد الاشتراك" : "Confirm Enrollment"}</DialogTitle>
            <DialogDescription>
              {isRTL ? `هل تريد الاشتراك في "${course.title_ar}"؟` : `Do you want to enroll in "${course.title}"?`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex justify-between items-center">
              <span>{isRTL ? "سعر الدورة" : "Course Price"}</span>
              <span className="font-bold text-lg">{course.price} {isRTL ? "ر.س" : "SAR"}</span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEnrollDialog(false)}>{isRTL ? "إلغاء" : "Cancel"}</Button>
            <Button onClick={confirmEnroll} disabled={isEnrolling}>
              {isEnrolling ? (isRTL ? "جاري الاشتراك..." : "Enrolling...") : (isRTL ? "تأكيد الاشتراك" : "Confirm Enrollment")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Course Chat */}
      {course?.instructor_id && (
        <CourseChat
          open={showChat}
          onOpenChange={setShowChat}
          courseId={courseUUID || id!}
          instructorId={course.instructor_id}
          courseName={isRTL ? course.title_ar : course.title}
        />
      )}

      {/* Course QR code & link */}
      {courseUUID && (
        <CourseQRCode
          open={showQR}
          onOpenChange={setShowQR}
          courseId={courseUUID}
          courseTitle={shareTitle}
          slug={(course as any)?.slug || undefined}
        />
      )}
    </div>
    </>
  );
};

export default CourseDetails;
