// Loads what the lesson page uses to lock lessons and applies the same rule on the server,
// so a video URL is only handed out for a lesson the student's page shows as unlocked.
// Call it AFTER the course-level check (user_has_course_access) for non-staff users.
import { canWatchLesson } from "./lessonAccess.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;

export async function checkLessonGate(
  admin: Admin,
  userId: string,
  lesson: { id: string; course_id: string; chapter_id?: string | null; is_preview?: boolean | null },
): Promise<{ allowed: boolean; reason?: "expired" | "locked_chapter" }> {
  if (lesson.is_preview) return { allowed: true };

  const [{ data: enrollment }, { data: paidPayments }] = await Promise.all([
    admin
      .from("enrollments")
      .select("status, paid_percentage, legacy_unlocked_chapters, expires_at")
      .eq("user_id", userId)
      .eq("course_id", lesson.course_id)
      .maybeSingle(),
    admin
      .from("payments")
      .select("installment_plan")
      .eq("user_id", userId)
      .eq("course_id", lesson.course_id)
      .eq("status", "paid"),
  ]);

  // Monthly plans: access ends when the paid month ends (same as the lesson page).
  if (enrollment?.expires_at && new Date(enrollment.expires_at).getTime() < Date.now()) {
    return { allowed: false, reason: "expired" };
  }

  // Lessons outside a chapter follow the lesson page: open once the course is open.
  if (!lesson.chapter_id) return { allowed: true };

  const [{ data: chapters }, { data: lessons }] = await Promise.all([
    admin.from("chapters").select("id, sort_order").eq("course_id", lesson.course_id),
    admin.from("lessons").select("id, chapter_id, is_preview").eq("course_id", lesson.course_id),
  ]);

  const allowed = canWatchLesson({
    lesson,
    enrollment,
    paidPayments: paidPayments || [],
    chapters: chapters || [],
    lessons: lessons || [],
  });
  return allowed ? { allowed } : { allowed, reason: "locked_chapter" };
}
