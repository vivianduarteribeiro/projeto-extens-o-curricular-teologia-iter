import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string | null;
  course_name: string;
  enrollment_date: string;
  status: string;
  modality: string | null;
  total_installments: number;
  installment_value: number;
}

export interface Installment {
  id: string;
  enrollment_id: string;
  user_id: string;
  installment_number: number;
  due_date: string;
  amount: number;
  status: "pago" | "pendente" | "atrasado";
  paid_at: string | null;
  course_name?: string;
}

/** Returns ALL enrollments for the current user */
export function useEnrollments() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["enrollments", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as Enrollment[]) ?? [];
    },
    enabled: !!user,
  });
}

/** Returns the most recent enrollment (backward compat) */
export function useEnrollment() {
  const { data: enrollments, isLoading, ...rest } = useEnrollments();
  return {
    data: enrollments?.[0] ?? null,
    isLoading,
    ...rest,
  };
}

export function useInstallments(enrollmentId?: string) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["installments", user?.id, enrollmentId],
    queryFn: async () => {
      let query = supabase
        .from("installments")
        .select("*, enrollments!inner(course_name)")
        .eq("user_id", user!.id)
        .neq("status", "cancelado")
        .order("installment_number", { ascending: true });

      if (enrollmentId) {
        query = query.eq("enrollment_id", enrollmentId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (
        (data ?? []).map((row: any) => ({
          ...row,
          course_name: row.enrollments?.course_name ?? "",
          enrollments: undefined,
        })) as Installment[]
      );
    },
    enabled: !!user,
  });
}

export function useFinancialSummary() {
  const { data: installments = [], isLoading } = useInstallments();

  const paid = installments.filter((i) => i.status === "pago");
  const pending = installments.filter((i) => i.status === "pendente");
  const overdue = installments.filter((i) => i.status === "atrasado");

  const totalPaid = paid.reduce((sum, i) => sum + Number(i.amount), 0);
  const totalPending = pending.reduce((sum, i) => sum + Number(i.amount), 0);
  const totalOverdue = overdue.reduce((sum, i) => sum + Number(i.amount), 0);

  const nextDue = [...pending, ...overdue].sort(
    (a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
  )[0] ?? null;

  return {
    installments,
    paid,
    pending,
    overdue,
    totalPaid,
    totalPending,
    totalOverdue,
    nextDue,
    isLoading,
  };
}
