import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowLeft,
  Plus,
  FileSpreadsheet,
  ClipboardList,
  Trash2,
  ExternalLink,
  HelpCircle,
  CheckCircle2,
  Edit,
} from 'lucide-react';
import { toast } from 'sonner';
import { QuizEditor } from './QuizEditor';
import { Link } from 'react-router-dom';

interface QuestionCourseSectionManagerProps {
  courseId: string;
  courseTitle: string;
  chapterId: string;
  chapterTitle: string;
  canDelete?: boolean;
  onBack: () => void;
}

export const QuestionCourseSectionManager = ({
  courseId,
  courseTitle,
  chapterId,
  chapterTitle,
  canDelete = true,
  onBack,
}: QuestionCourseSectionManagerProps) => {
  const { language, dir } = useLanguage();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();

  const [quizEditorOpen, setQuizEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'manual' | 'excel'>('manual');
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);

  const { data: exams = [], isLoading } = useQuery({
    queryKey: ['section-electronic-exams', chapterId],
    queryFn: async () => {
      const { data: quizzes, error } = await supabase
        .from('quizzes' as any)
        .select('*')
        .eq('chapter_id', chapterId)
        .eq('quiz_type', 'interactive')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) throw error;
      const list = (quizzes as any[]) || [];
      if (list.length === 0) return [];

      const quizIds = list.map((q) => q.id);
      const { data: qRows } = await supabase
        .from('quiz_questions' as any)
        .select('id, quiz_id')
        .in('quiz_id', quizIds);

      const counts: Record<string, number> = {};
      ((qRows as any[]) || []).forEach((r) => {
        counts[r.quiz_id] = (counts[r.quiz_id] || 0) + 1;
      });

      return list.map((q) => ({
        ...q,
        questionsCount: counts[q.id] || 0,
      }));
    },
  });

  const deleteExamMutation = useMutation({
    mutationFn: async (quizId: string) => {
      const { error } = await supabase.from('quizzes' as any).delete().eq('id', quizId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['section-electronic-exams', chapterId] });
      queryClient.invalidateQueries({ queryKey: ['chapter-exam-counts', courseId] });
      toast.success(isRTL ? 'تم حذف الامتحان بنجاح' : 'Exam deleted');
    },
    onError: () => {
      toast.error(isRTL ? 'تعذر حذف الامتحان' : 'Failed to delete exam');
    },
  });

  const openEditor = (mode: 'manual' | 'excel', quizIdToEdit: string | null = null) => {
    setEditingQuizId(quizIdToEdit);
    setEditorMode(mode);
    setQuizEditorOpen(true);
  };

  return (
    <div className="space-y-6" dir={dir}>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={onBack} className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            {isRTL ? 'رجوع للأقسام' : 'Back to Sections'}
          </Button>
          <div>
            <p className="text-xs text-muted-foreground">
              {courseTitle} • {isRTL ? 'امتحانات القسم الإلكترونية' : 'Section Electronic Exams'}
            </p>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-primary" />
              {chapterTitle}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => openEditor('excel')}
            className="gap-2 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {isRTL ? 'إضافة امتحان من ملف إكسل' : 'Import Exam from Excel'}
          </Button>
          <Button
            onClick={() => openEditor('manual')}
            className="btn-gold gap-2 font-bold"
          >
            <Plus className="w-4 h-4" />
            {isRTL ? 'إضافة امتحان إلكتروني (يدوي)' : 'Add Electronic Exam (Manual)'}
          </Button>
        </div>
      </div>

      {/* Info Banner */}
      <Card className="border-primary/25 bg-primary/5">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
            <span>
              {isRTL
                ? 'هذه الدورة من نوع «دورات الأسئلة» — جميع الامتحانات هنا إلكترونية تفاعلية، ويمكن للطلاب دخولها بوضع ملء الشاشة أو توليد امتحان عشوائي من الأقسام ومراجعة أغلاطهم.'
                : 'This is a Questions Course — all exams here are interactive electronic exams supporting full-screen mode, random section exams, and mistakes review.'}
            </span>
          </div>
          <Badge variant="secondary" className="font-bold">
            {exams.length} {isRTL ? 'امتحان إلكتروني' : 'exams'}
          </Badge>
        </CardContent>
      </Card>

      {/* Exams List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : exams.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="py-14 text-center space-y-4">
            <HelpCircle className="w-14 h-14 mx-auto text-muted-foreground/35" />
            <div>
              <h3 className="text-lg font-bold">
                {isRTL ? 'لا توجد امتحانات إلكترونية في هذا القسم بعد' : 'No electronic exams in this section yet'}
              </h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
                {isRTL
                  ? 'أضف امتحاناً إلكترونياً يدوياً سؤالاً بسؤال، أو ارفع ملف إكسل جاهز ليتم تحويله تلقائياً إلى امتحان تفاعلي.'
                  : 'Create an interactive exam manually or upload an Excel spreadsheet to auto-convert it.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button onClick={() => openEditor('manual')} className="btn-gold gap-2">
                <Plus className="w-4 h-4" />
                {isRTL ? 'إضافة يدوية' : 'Add Manually'}
              </Button>
              <Button variant="outline" onClick={() => openEditor('excel')} className="gap-2 border-emerald-500/40">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                {isRTL ? 'رفع من ملف Excel' : 'Upload Excel File'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {exams.map((exam: any, index: number) => (
            <Card key={exam.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-primary/15 text-primary font-black flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base truncate">
                      {isRTL ? exam.title_ar || exam.title : exam.title || exam.title_ar}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <Badge variant="secondary" className="text-xs gap-1">
                        <HelpCircle className="w-3 h-3" />
                        {exam.questionsCount} {isRTL ? 'سؤال' : 'questions'}
                      </Badge>
                      <Badge variant="outline" className="text-xs border-emerald-500/40 text-emerald-600 bg-emerald-500/5">
                        {isRTL ? 'امتحان إلكتروني تفاعلي' : 'Interactive Electronic Exam'}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    className="gap-1.5 font-bold"
                    onClick={() => openEditor('manual', exam.id)}
                  >
                    <Edit className="w-3.5 h-3.5" />
                    {isRTL ? 'تعديل الأسئلة' : 'Edit Questions'}
                  </Button>
                  <Button variant="outline" size="sm" asChild className="gap-1.5">
                    <Link to={`/quiz/${exam.id}`}>
                      <ExternalLink className="w-3.5 h-3.5" />
                      {isRTL ? 'معاينة الامتحان' : 'Preview Exam'}
                    </Link>
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10"
                      disabled={deleteExamMutation.isPending}
                      onClick={() => deleteExamMutation.mutate(exam.id)}
                      title={isRTL ? 'حذف الامتحان' : 'Delete Exam'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Electronic-Only Exam Editor (Create & Edit, Manual + Excel) */}
      <QuizEditor
        open={quizEditorOpen}
        onOpenChange={(open) => {
          setQuizEditorOpen(open);
          if (!open) setEditingQuizId(null);
        }}
        chapterId={chapterId}
        courseId={courseId}
        initialMode={editorMode}
        quizId={editingQuizId}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['section-electronic-exams', chapterId] });
          queryClient.invalidateQueries({ queryKey: ['chapter-exam-counts', courseId] });
        }}
      />
    </div>
  );
};
