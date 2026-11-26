import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface TeacherData {
  id: string;
  name: string;
  initials: string;
  degree: string;
  bio: string;
  disciplines: string[];
}

function getInitials(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function useTeachers() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["teachers", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<TeacherData[]> => {
      // 1. Get ALL active enrollments → course_ids
      const { data: enrollments, error: enrollError } = await supabase
        .from("enrollments")
        .select("course_id")
        .eq("user_id", user!.id)
        .in("status", ["ativa", "pendente_pagamento"]);

      if (enrollError) throw enrollError;
      if (!enrollments || enrollments.length === 0) return [];

      const courseIds = enrollments
        .map((e) => e.course_id)
        .filter((id): id is string => !!id);

      if (courseIds.length === 0) return [];

      // 2. Get discipline IDs for ALL courses
      const { data: courseDiscs, error: cdError } = await supabase
        .from("course_disciplines")
        .select("discipline_id")
        .in("course_id", courseIds);

      if (cdError) throw cdError;
      if (!courseDiscs || courseDiscs.length === 0) return [];

      const disciplineIds = [...new Set(courseDiscs.map((cd) => cd.discipline_id))];

      // 3. Nested select: teacher_disciplines → teachers + disciplines
      const { data, error } = await supabase
        .from("teacher_disciplines")
        .select("disciplines(name), teachers(id, name, degree, bio)")
        .in("discipline_id", disciplineIds);

      if (error) throw error;
      if (!data) return [];

      // 4. Group by teacher
      const teacherMap = new Map<string, TeacherData>();

      for (const row of data) {
        const teacher = row.teachers as unknown as { id: string; name: string; degree: string | null; bio: string | null } | null;
        const discipline = row.disciplines as unknown as { name: string } | null;
        if (!teacher) continue;

        if (!teacherMap.has(teacher.id)) {
          teacherMap.set(teacher.id, {
            id: teacher.id,
            name: teacher.name,
            initials: getInitials(teacher.name),
            degree: teacher.degree || "",
            bio: teacher.bio || "",
            disciplines: [],
          });
        }

        if (discipline?.name) {
          const existing = teacherMap.get(teacher.id)!;
          if (!existing.disciplines.includes(discipline.name)) {
            existing.disciplines.push(discipline.name);
          }
        }
      }

      return Array.from(teacherMap.values());
    },
  });
}
