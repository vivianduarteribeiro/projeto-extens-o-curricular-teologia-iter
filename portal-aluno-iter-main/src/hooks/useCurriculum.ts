import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type DisciplineStatus = "a cursar" | "em andamento" | "concluída";

export interface CurriculumDiscipline {
  id: string;
  name: string;
  workload: number;
  status: DisciplineStatus;
  grade: number | null;
}

export interface CurriculumPeriod {
  number: number;
  label: string;
  disciplines: CurriculumDiscipline[];
}

export interface CurriculumSummary {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  percentComplete: number;
}

export interface CurriculumCourse {
  courseId: string;
  courseName: string;
  enrollmentId: string;
  periods: CurriculumPeriod[];
  summary: CurriculumSummary;
}

export function useCurriculum() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["curriculum", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<{ courses: CurriculumCourse[]; periods: CurriculumPeriod[]; summary: CurriculumSummary }> => {
      // 1. Get ALL active enrollments
      const { data: enrollments, error: enrollError } = await supabase
        .from("enrollments")
        .select("id, course_id, course_name")
        .eq("user_id", user!.id)
        .in("status", ["ativa", "pendente_pagamento"]);

      if (enrollError) throw enrollError;
      if (!enrollments || enrollments.length === 0) {
        const empty = { total: 0, completed: 0, inProgress: 0, pending: 0, percentComplete: 0 };
        return { courses: [], periods: [], summary: empty };
      }

      const courseIds = enrollments
        .map((e) => e.course_id)
        .filter((id): id is string => !!id);

      if (courseIds.length === 0) {
        const empty = { total: 0, completed: 0, inProgress: 0, pending: 0, percentComplete: 0 };
        return { courses: [], periods: [], summary: empty };
      }

      // 2. Fetch course disciplines for ALL courses
      const { data: courseDisciplines, error: cdError } = await supabase
        .from("course_disciplines")
        .select("course_id, period, disciplines(id, name, workload)")
        .in("course_id", courseIds)
        .order("period");

      if (cdError) throw cdError;
      if (!courseDisciplines) {
        const empty = { total: 0, completed: 0, inProgress: 0, pending: 0, percentComplete: 0 };
        return { courses: [], periods: [], summary: empty };
      }

      // 3. Fetch student progress for ALL enrollments
      const enrollmentIds = enrollments.map((e) => e.id);
      const { data: progressRows, error: progressError } = await supabase
        .from("student_disciplines")
        .select("discipline_id, enrollment_id, status, grade")
        .in("enrollment_id", enrollmentIds);

      if (progressError) throw progressError;

      // Map: enrollmentId -> disciplineId -> progress
      const progressMap = new Map<string, Map<string, { status: DisciplineStatus; grade: number | null }>>();
      for (const row of progressRows ?? []) {
        if (!progressMap.has(row.enrollment_id)) {
          progressMap.set(row.enrollment_id, new Map());
        }
        progressMap.get(row.enrollment_id)!.set(row.discipline_id, {
          status: row.status as DisciplineStatus,
          grade: row.grade,
        });
      }

      // 4. Build per-course curriculum
      const courses: CurriculumCourse[] = [];
      let globalTotal = 0, globalCompleted = 0, globalInProgress = 0;

      for (const enrollment of enrollments) {
        if (!enrollment.course_id) continue;

        const courseDiscs = courseDisciplines.filter((cd) => cd.course_id === enrollment.course_id);
        const enrollProgress = progressMap.get(enrollment.id) ?? new Map();

        const periodsMap = new Map<number, CurriculumDiscipline[]>();
        let total = 0, completed = 0, inProgress = 0;

        for (const row of courseDiscs) {
          const disc = row.disciplines as unknown as { id: string; name: string; workload: number } | null;
          if (!disc) continue;

          total++;
          const progress = enrollProgress.get(disc.id);
          const status: DisciplineStatus = progress?.status ?? "a cursar";
          if (status === "concluída") completed++;
          if (status === "em andamento") inProgress++;

          if (!periodsMap.has(row.period)) {
            periodsMap.set(row.period, []);
          }
          periodsMap.get(row.period)!.push({
            id: disc.id,
            name: disc.name,
            workload: disc.workload,
            status,
            grade: progress?.grade ?? null,
          });
        }

        const periods = Array.from(periodsMap.entries())
          .sort(([a], [b]) => a - b)
          .map(([num, disciplines]) => ({
            number: num,
            label: `${num}º Período`,
            disciplines,
          }));

        const pending = total - completed - inProgress;

        courses.push({
          courseId: enrollment.course_id,
          courseName: enrollment.course_name,
          enrollmentId: enrollment.id,
          periods,
          summary: {
            total,
            completed,
            inProgress,
            pending,
            percentComplete: total > 0 ? Math.round((completed / total) * 100) : 0,
          },
        });

        globalTotal += total;
        globalCompleted += completed;
        globalInProgress += inProgress;
      }

      const globalPending = globalTotal - globalCompleted - globalInProgress;

      // Backward compat: flatten first course periods
      const firstCourse = courses[0];
      return {
        courses,
        periods: firstCourse?.periods ?? [],
        summary: {
          total: globalTotal,
          completed: globalCompleted,
          inProgress: globalInProgress,
          pending: globalPending,
          percentComplete: globalTotal > 0 ? Math.round((globalCompleted / globalTotal) * 100) : 0,
        },
      };
    },
  });
}
