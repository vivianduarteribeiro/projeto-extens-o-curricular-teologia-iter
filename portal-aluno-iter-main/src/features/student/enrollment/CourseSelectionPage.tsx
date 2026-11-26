import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { GraduationCap, Clock, DollarSign, BookOpen, MapPin, Monitor, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { useState } from "react";

const formatCurrency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Course {
  id: string;
  name: string;
  description: string | null;
  total_workload: number;
  total_value: number;
  total_installments: number;
  modality: string;
}

const modalityMap: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  presencial: { label: "Presencial", icon: MapPin, className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" },
  online: { label: "Online", icon: Monitor, className: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200" },
  hibrido: { label: "Híbrido", icon: RefreshCw, className: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200" },
};

export default function CourseSelectionPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);

  const { data: courses = [], isLoading } = useQuery({
    queryKey: ["available-courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, name, description, total_workload, total_value, total_installments, modality")
        .order("name");
      if (error) throw error;
      return data as Course[];
    },
  });

  // Check for existing active applications to prevent duplicates
  const { data: existingApps = [] } = useQuery({
    queryKey: ["my-active-applications"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("course_id, status")
        .eq("user_id", user!.id)
        .in("status", ["PENDING_REVIEW", "APPROVED_PENDING_PAYMENT", "ENROLLED"]);
      if (error) throw error;
      return data;
    },
  });

  // Check for active enrollments to block already-enrolled courses
  const { data: activeEnrollments = [] } = useQuery({
    queryKey: ["my-active-enrollments"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("course_id")
        .eq("user_id", user!.id)
        .eq("status", "ativa");
      if (error) throw error;
      return data;
    },
  });

  const enrolledCourseIds = new Set(
    activeEnrollments.filter((e) => e.course_id).map((e) => e.course_id as string)
  );
  const applicationCourseIds = new Set(existingApps.map((a) => a.course_id));
  const blockedCourseIds = new Set([...enrolledCourseIds, ...applicationCourseIds]);

  const applyMutation = useMutation({
    mutationFn: async (course: Course) => {
      const { error } = await supabase.from("applications").insert({
        user_id: user!.id,
        course_id: course.id,
        status: "PENDING_REVIEW",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Solicitação enviada!", description: "Sua pré-matrícula foi enviada para análise." });
      queryClient.invalidateQueries({ queryKey: ["my-active-applications"] });
      queryClient.invalidateQueries({ queryKey: ["my-application"] });
      setSelectedCourse(null);
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao solicitar", description: err.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }

  if (courses.length === 0) {
    return (
      <div className="text-center py-12">
        <GraduationCap className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground">Nenhum curso disponível no momento.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Cursos Disponíveis</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Escolha um curso para solicitar sua matrícula.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {courses.map((course) => {
          const isBlocked = blockedCourseIds.has(course.id);
          return (
            <Card key={course.id} className="flex flex-col">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-primary" />
                  {course.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                {(() => {
                  const mod = modalityMap[course.modality] || modalityMap.presencial;
                  const ModIcon = mod.icon;
                  return (
                    <Badge variant="outline" className={mod.className}>
                      <ModIcon className="h-3 w-3 mr-1" />{mod.label}
                    </Badge>
                  );
                })()}
                {course.description && (
                  <p className="text-sm text-muted-foreground">{course.description}</p>
                )}
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{course.total_workload}h</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{course.total_installments} parcelas</span>
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5 text-muted-foreground">
                    <DollarSign className="h-3.5 w-3.5" />
                    <span>
                      {formatCurrency(course.total_value)} ({formatCurrency(course.total_value / course.total_installments)}/mês)
                    </span>
                  </div>
                </div>
                <Button
                  className="w-full mt-2"
                  disabled={isBlocked || applyMutation.isPending}
                  onClick={() => setSelectedCourse(course)}
                >
                  {enrolledCourseIds.has(course.id)
                    ? "Já matriculado"
                    : applicationCourseIds.has(course.id)
                    ? "Solicitação já enviada"
                    : "Solicitar Matrícula"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <AlertDialog open={!!selectedCourse} onOpenChange={(open) => !open && setSelectedCourse(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar solicitação de matrícula?</AlertDialogTitle>
            <AlertDialogDescription>
              Você está solicitando matrícula no curso <strong>{selectedCourse?.name}</strong>.
              Sua solicitação será analisada pela coordenação.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => selectedCourse && applyMutation.mutate(selectedCourse)}
              disabled={applyMutation.isPending}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
