import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TeacherCardEditor } from '@/components/teachers/TeacherCardEditor';

/** Teacher dashboard: the teacher edits the card shown for them on the home page. */
export function MyTeacherCard() {
  const { user, profile } = useAuth();
  if (!user) return null;
  return (
    <Card dir="rtl">
      <CardHeader>
        <CardTitle>بطاقتي التعريفية</CardTitle>
        <CardDescription>
          هذه البطاقة تعرّف الطلاب عليك في الصفحة الرئيسية. أضف صورتك ونبذة قصيرة والمواد التي تدرّسها.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TeacherCardEditor
          instructorId={user.id}
          profile={profile as { full_name?: string | null; full_name_ar?: string | null; avatar_url?: string | null; specialty?: string | null } | undefined}
        />
      </CardContent>
    </Card>
  );
}
