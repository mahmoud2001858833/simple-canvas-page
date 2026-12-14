import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ArrowLeft, Plus, Edit, Trash2, GripVertical, FolderOpen, BookOpen, Video, ClipboardList 
} from 'lucide-react';
import { toast } from 'sonner';
import { InstructorLessons } from './InstructorLessons';
import { QuestionCourseSectionManager } from '@/components/dashboard/QuestionCourseSectionManager';

interface InstructorChaptersProps {
  courseId: string;
  courseTitle: string;
  isQuestionsCourse?: boolean;
  onBack: () => void;
}

export const InstructorChapters = ({ courseId, courseTitle, isQuestionsCourse: isQuestionsProp, onBack }: InstructorChaptersProps) => {
  const { dir, language } = useLanguage();
  const isRTL = language === 'ar';
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<any>(null);
  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [selectedChapter, setSelectedChapter] = useState<{ id: string; title: string } | null>(null);

  // Auto-detect course category if prop not explicitly passed
  const { data: courseMeta } = useQuery({
    queryKey: ['course-category-meta', courseId],
    enabled: isQuestionsProp === undefined,
    queryFn: async () => {
      const { data } = await supabase.from('courses').select('category').eq('id', courseId).maybeSingle();
      return data;
    },
  });
  const isQuestionsCourse = isQuestionsProp ?? ((courseMeta as any)?.category === 'questions');

  const t = isRTL ? {
    back: 'رجوع للدورات',
    chaptersFor: isQuestionsCourse ? 'أقسام دورة الأسئلة:' : 'فصول:',
    newChapter: isQuestionsCourse ? 'إضافة قسم جديد' : 'فصل جديد',
    editChapter: isQuestionsCourse ? 'تعديل القسم' : 'تعديل الفصل',
    titleEn: 'العنوان (إنجليزي)',
    titleAr: 'العنوان (عربي)',
    save: 'حفظ',
    cancel: 'إلغاء',
    noChapters: isQuestionsCourse ? 'لا توجد أقسام بعد' : 'لا توجد فصول بعد',
    chapterCreated: isQuestionsCourse ? 'تم إنشاء القسم' : 'تم إنشاء الفصل',
    chapterUpdated: isQuestionsCourse ? 'تم تحديث القسم' : 'تم تحديث الفصل',
    chapterDeleted: isQuestionsCourse ? 'تم حذف القسم' : 'تم حذف الفصل',
    lessons: isQuestionsCourse ? 'امتحان إلكتروني' : 'درس',
    manageLessons: isQuestionsCourse ? 'إدارة الامتحانات' : 'إدارة الدروس',
    createFirst: isQuestionsCourse ? 'أنشئ قسماً ثم أضف بداخله امتحانات إلكترونية (يدوياً أو من ملف إكسل)' : 'أنشئ فصلاً لتنظيم دروس الدورة',
  } : {
    back: 'Back to Courses',
    chaptersFor: isQuestionsCourse ? 'Question Bank Sections:' : 'Chapters for:',
    newChapter: isQuestionsCourse ? 'Add Section' : 'New Chapter',
    editChapter: isQuestionsCourse ? 'Edit Section' : 'Edit Chapter',
    titleEn: 'Title (English)',
    titleAr: 'Title (Arabic)',
    save: 'Save',
    cancel: 'Cancel',
    noChapters: isQuestionsCourse ? 'No sections yet' : 'No chapters yet',
    chapterCreated: isQuestionsCourse ? 'Section created' : 'Chapter created',
    chapterUpdated: isQuestionsCourse ? 'Section updated' : 'Chapter updated',
    chapterDeleted: isQuestionsCourse ? 'Section deleted' : 'Chapter deleted',
    lessons: isQuestionsCourse ? 'exams' : 'lessons',
    manageLessons: isQuestionsCourse ? 'Manage Exams' : 'Manage Lessons',
    createFirst: isQuestionsCourse ? 'Create a section, then add electronic exams (manually or from Excel)' : 'Create a chapter to organize your course lessons',
  };

  const { data: chapters = [], isLoading } = useQuery({
    queryKey: ['chapters', courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('chapters')
        .select('*')
        .eq('course_id', courseId)
        .order('sort_order');
      if (error) throw error;
      return data;
    },
  });

  // Get lesson counts per chapter and unassigned lessons
  const { data: lessonCountsData = { counts: {}, unassignedCount: 0 } } = useQuery({
    queryKey: ['chapter-lesson-counts', courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lessons')
        .select('chapter_id')
        .eq('course_id', courseId);
      if (error) throw error;
      const counts: Record<string, number> = {};
      let unassigned = 0;
      (data || []).forEach(l => {
        if (l.chapter_id) {
          counts[l.chapter_id] = (counts[l.chapter_id] || 0) + 1;
        } else {
          unassigned++;
        }
      });
      return { counts, unassignedCount: unassigned };
    },
  });

  const { data: examCounts = {} } = useQuery({
    queryKey: ['chapter-exam-counts', courseId],
    enabled: isQuestionsCourse,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('quizzes' as any)
        .select('chapter_id')
        .eq('course_id', courseId)
        .eq('quiz_type', 'interactive');
      if (error) throw error;
      const counts: Record<string, number> = {};
      ((data as any[]) || []).forEach((q) => {
        if (q.chapter_id) counts[q.chapter_id] = (counts[q.chapter_id] || 0) + 1;
      });
      return counts;
    },
  });

  const lessonCounts = isQuestionsCourse ? examCounts : lessonCountsData.counts;
  const unassignedCount = isQuestionsCourse ? 0 : lessonCountsData.unassignedCount;

  const createMutation = useMutation({
    mutationFn: async () => {
      const maxOrder = chapters.length ? Math.max(...chapters.map(c => c.sort_order)) : 0;
      const { data, error } = await supabase.from('chapters').insert({
        course_id: courseId,
        title: title.trim() || titleAr.trim(),
        title_ar: titleAr.trim() || title.trim(),
        sort_order: maxOrder + 1,
      }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['chapters', courseId] });
      toast.success(t.chapterCreated);
      const newTitle = isRTL ? (data.title_ar || data.title) : (data.title || data.title_ar);
      resetForm();
      // Navigate to lessons page for the new chapter
      setSelectedChapter({ id: data.id, title: newTitle });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('chapters')
        .update({ title, title_ar: titleAr })
        .eq('id', editingChapter.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chapters', courseId] });
      toast.success(t.chapterUpdated);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('lessons').update({ chapter_id: null }).eq('chapter_id', id);
      const { error } = await supabase.from('chapters').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chapters', courseId] });
      queryClient.invalidateQueries({ queryKey: ['chapter-lesson-counts', courseId] });
      toast.success(t.chapterDeleted);
    },
  });

  const resetForm = () => {
    setTitle('');
    setTitleAr('');
    setEditingChapter(null);
    setIsDialogOpen(false);
  };

  const handleEdit = (chapter: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingChapter(chapter);
    setTitle(chapter.title);
    setTitleAr(chapter.title_ar);
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (editingChapter) {
      updateMutation.mutate();
    } else {
      createMutation.mutate();
    }
  };

  // If a chapter/section is selected, show electronic exams (for questions course) or lessons (for normal course)
  if (selectedChapter) {
    if (isQuestionsCourse) {
      return (
        <QuestionCourseSectionManager
          courseId={courseId}
          courseTitle={courseTitle}
          chapterId={selectedChapter.id}
          chapterTitle={selectedChapter.title}
          canDelete={true}
          onBack={() => setSelectedChapter(null)}
        />
      );
    }
    return (
      <InstructorLessons
        courseId={courseId}
        courseTitle={courseTitle}
        chapterId={selectedChapter.id}
        chapterTitle={selectedChapter.title}
        onBack={() => setSelectedChapter(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 me-2" />{t.back}
          </Button>
          <div>
            <p className="text-sm text-muted-foreground">{t.chaptersFor}</p>
            <h1 className="text-xl font-bold">{courseTitle}</h1>
          </div>
        </div>
        <Button onClick={() => { resetForm(); setIsDialogOpen(true); }} className="btn-gold">
          <Plus className="w-4 h-4 me-2" />{t.newChapter}
        </Button>
      </div>

      {/* Chapters List */}
      <div className="space-y-3">
        {isLoading ? (
          Array(3).fill(0).map((_, i) => (
            <div key={i} className="card-premium p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="w-6 h-6" />
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-5 w-20 ms-auto" />
              </div>
            </div>
          ))
        ) : (
          <>
            {chapters.length === 0 && unassignedCount === 0 && (
              <div className="text-center py-16 text-muted-foreground">
                <FolderOpen className="w-16 h-16 mx-auto mb-4 opacity-30" />
                <p className="text-lg font-medium">{t.noChapters}</p>
                <p className="text-sm mt-1">{t.createFirst}</p>
              </div>
            )}

            {chapters.map((chapter, index) => {
              const count = lessonCounts[chapter.id] || 0;
              const chapterTitle = isRTL ? (chapter.title_ar || chapter.title) : (chapter.title || chapter.title_ar);
              return (
                <div
                  key={chapter.id}
                  className="card-premium p-4 flex items-center gap-4 group cursor-pointer hover:shadow-md transition-shadow"
                  onClick={() => setSelectedChapter({ id: chapter.id, title: chapterTitle })}
                >
                  <GripVertical className="w-5 h-5 text-muted-foreground cursor-grab opacity-50 group-hover:opacity-100" />
                  <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-medium text-primary">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate">{chapterTitle}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="outline" className="text-xs">
                        {isQuestionsCourse ? <ClipboardList className="w-3 h-3 me-1" /> : <BookOpen className="w-3 h-3 me-1" />}
                        {count} {t.lessons}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" onClick={(e) => handleEdit(chapter, e)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    {/* Delete restricted to admins per platform policy */}
                  </div>
                </div>
              );
            })}

            {unassignedCount > 0 && (
              <div
                className="card-premium p-4 flex items-center gap-4 group cursor-pointer hover:shadow-md transition-shadow border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20"
                onClick={() => setSelectedChapter({ id: '', title: isRTL ? 'الدروس العامة (غير مربوطة بفصل)' : 'General Lessons (Unassigned)' })}
              >
                <div className="w-8 h-8 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <Video className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold truncate text-amber-900 dark:text-amber-200">
                    {isRTL ? 'الدروس العامة (غير مربوطة بفصل)' : 'General Lessons (Unassigned)'}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-xs border-amber-400 text-amber-700 dark:text-amber-300">
                      <BookOpen className="w-3 h-3 me-1" />
                      {unassignedCount} {t.lessons}
                    </Badge>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingChapter ? t.editChapter : t.newChapter}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t.titleEn}</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t.titleAr}</Label>
              <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} dir="rtl" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={resetForm}>{t.cancel}</Button>
              <Button onClick={handleSubmit} className="btn-gold" disabled={createMutation.isPending || updateMutation.isPending}>
                {t.save}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
