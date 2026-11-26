import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { logAdminAction } from "@/services/audit";
import { useAuth } from "@/hooks/useAuth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, GraduationCap, BookOpen, Pencil } from "lucide-react";

type DisciplineStatus = "a cursar" | "em andamento" | "concluída";

const statusMap: Record<DisciplineStatus, { label: string; variant: "secondary" | "default" | "outline" }> = {
  "a cursar": { label: "A Cursar", variant: "secondary" },
  "em andamento": { label: "Em Andamento", variant: "default" },
  "concluída": { label: "Concluída", variant: "outline" },
};

interface StudentEnrollment {
  id: string;
  user_id: string;
  course_name: string;
  course_id: string | null;
  status: string;
  profiles: { full_name: string; email: string; ra: string | null } | null;
}

interface StudentDisciplineRow {
  id: string;
  discipline_id: string;
  status: string;
  grade: number | null;
  completed_at: string | null;
  disciplines: { name: string; workload: number } | null;
}

interface EditState {
  open: boolean;
  record: StudentDisciplineRow | null;
  enrollmentId: string;
  userId: string;
  newStatus: DisciplineStatus;
  newGrade: string;
}

export default function AcademicProgressPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedEnrollment, setSelectedEnrollment] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [edit, setEdit] = useState<EditState>({
    open: false,
    record: null,
    enrollmentId: "",
    userId: "",
    newStatus: "a cursar",
    newGrade: "",
  });

  // Fetch active enrollments with student profiles
  const { data: enrollments = [], isLoading: loadingEnrollments } = useQuery({
    queryKey: ["admin-enrollments-progress"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("id, user_id, course_name, course_id, status")
        .eq("status", "ativa")
        .order("course_name");
      if (error) throw error;

      // Fetch profiles for these users
      const userIds = [...new Set((data ?? []).map((e) => e.user_id))];
      if (userIds.length === 0) return [];

      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, full_name, email, ra")
        .in("user_id", userIds);

      const profileMap = new Map((profiles ?? []).map((p) => [p.user_id, p]));

      return (data ?? []).map((e) => ({
        ...e,
        profiles: profileMap.get(e.user_id) ?? null,
      })) as StudentEnrollment[];
    },
  });

  // Fetch disciplines for selected enrollment
  const selectedEnrollmentData = enrollments.find((e) => e.id === selectedEnrollment);

  const { data: disciplines = [], isLoading: loadingDisciplines } = useQuery({
    queryKey: ["admin-student-disciplines", selectedEnrollment, selectedEnrollmentData?.course_id],
    queryFn: async () => {
      if (!selectedEnrollment || !selectedEnrollmentData?.course_id) return [];

      // Get course disciplines
      const { data: courseDisciplines, error: cdError } = await supabase
        .from("course_disciplines")
        .select("discipline_id, period, disciplines(id, name, workload)")
        .eq("course_id", selectedEnrollmentData.course_id)
        .order("period");
      if (cdError) throw cdError;

      // Get student progress
      const { data: studentProgress, error: spError } = await supabase
        .from("student_disciplines")
        .select("id, discipline_id, status, grade, completed_at")
        .eq("enrollment_id", selectedEnrollment)
        .eq("user_id", selectedEnrollmentData.user_id);
      if (spError) throw spError;

      const progressMap = new Map(
        (studentProgress ?? []).map((sp) => [sp.discipline_id, sp])
      );

      return (courseDisciplines ?? []).map((cd) => {
        const disc = cd.disciplines as unknown as { id: string; name: string; workload: number };
        const progress = progressMap.get(cd.discipline_id);
        return {
          discipline_id: cd.discipline_id,
          period: cd.period,
          name: disc?.name ?? "—",
          workload: disc?.workload ?? 0,
          progress_id: progress?.id ?? null,
          status: (progress?.status ?? "a cursar") as DisciplineStatus,
          grade: progress?.grade ?? null,
          completed_at: progress?.completed_at ?? null,
        };
      });
    },
    enabled: !!selectedEnrollment && !!selectedEnrollmentData?.course_id,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!edit.record && !edit.enrollmentId) return;

      const progressId = (edit.record as any)?.id ?? null;
      const disciplineId = edit.record
        ? edit.record.discipline_id
        : "";
      const grade = edit.newGrade !== "" ? parseFloat(edit.newGrade) : null;
      const completedAt = edit.newStatus === "concluída" ? new Date().toISOString() : null;

      // We need the actual discipline_id from the disciplines list
      const discData = disciplines.find(
        (d) => d.progress_id === progressId || d.discipline_id === disciplineId
      );
      if (!discData) throw new Error("Disciplina não encontrada");

      if (discData.progress_id) {
        // Update existing
        const { error } = await supabase
          .from("student_disciplines")
          .update({
            status: edit.newStatus,
            grade,
            completed_at: completedAt,
          })
          .eq("id", discData.progress_id);
        if (error) throw error;
      } else {
        // Insert new
        const { error } = await supabase
          .from("student_disciplines")
          .insert({
            user_id: edit.userId,
            enrollment_id: edit.enrollmentId,
            discipline_id: discData.discipline_id,
            status: edit.newStatus,
            grade,
            completed_at: completedAt,
          });
        if (error) throw error;
      }

      await logAdminAction({
        action: "update_progress",
        entity: "student_disciplines",
        entityId: discData.discipline_id,
        oldValue: { status: discData.status, grade: discData.grade },
        newValue: { status: edit.newStatus, grade },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-student-disciplines", selectedEnrollment] });
      toast.success("Progresso atualizado com sucesso");
      setEdit((prev) => ({ ...prev, open: false }));
    },
    onError: (err: any) => {
      toast.error("Erro ao atualizar: " + err.message);
    },
  });

  const filteredEnrollments = enrollments.filter(
    (e) =>
      e.profiles?.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.course_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedByPeriod = disciplines.reduce<Record<number, typeof disciplines>>((acc, d) => {
    (acc[d.period] ??= []).push(d);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Progresso Acadêmico</h1>
        <p className="text-muted-foreground">
          Gerencie o status e notas das disciplinas dos alunos
        </p>
      </div>

      {/* Enrollment selector */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            Selecionar Aluno
          </CardTitle>
          <CardDescription>Escolha uma matrícula ativa para gerenciar o progresso</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome ou curso..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>

          {loadingEnrollments ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredEnrollments.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Nenhuma matrícula ativa encontrada.
            </p>
          ) : (
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {filteredEnrollments.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSelectedEnrollment(e.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${
                    selectedEnrollment === e.id
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  <div className="font-medium text-foreground">
                    {e.profiles?.full_name ?? "Sem nome"}
                    {e.profiles?.ra && <span className="ml-2 text-xs font-mono text-muted-foreground">RA: {e.profiles.ra}</span>}
                  </div>
                  <div className="text-sm text-muted-foreground">{e.course_name}</div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Disciplines table */}
      {selectedEnrollment && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Disciplinas — {selectedEnrollmentData?.profiles?.full_name}
            </CardTitle>
            <CardDescription>{selectedEnrollmentData?.course_name}</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingDisciplines ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : disciplines.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Nenhuma disciplina vinculada a este curso.
              </p>
            ) : (
              Object.entries(groupedByPeriod)
                .sort(([a], [b]) => Number(a) - Number(b))
                .map(([period, discs]) => (
                  <div key={period} className="mb-6">
                    <h3 className="text-sm font-semibold text-muted-foreground mb-2">
                      {Number(period)}º Período
                    </h3>
                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Disciplina</TableHead>
                            <TableHead className="w-24 text-center">Carga (h)</TableHead>
                            <TableHead className="w-32 text-center">Status</TableHead>
                            <TableHead className="w-20 text-center">Nota</TableHead>
                            <TableHead className="w-16 text-center">Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {discs.map((d) => {
                            const s = statusMap[d.status];
                            return (
                              <TableRow key={d.discipline_id}>
                                <TableCell className="font-medium">{d.name}</TableCell>
                                <TableCell className="text-center">{d.workload}</TableCell>
                                <TableCell className="text-center">
                                  <Badge variant={s.variant}>{s.label}</Badge>
                                </TableCell>
                                <TableCell className="text-center">
                                  {d.grade !== null ? d.grade.toFixed(1) : "—"}
                                </TableCell>
                                <TableCell className="text-center">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                      setEdit({
                                        open: true,
                                        record: d.progress_id
                                          ? ({
                                              id: d.progress_id,
                                              discipline_id: d.discipline_id,
                                              status: d.status,
                                              grade: d.grade,
                                              completed_at: d.completed_at,
                                              disciplines: { name: d.name, workload: d.workload },
                                            } as StudentDisciplineRow)
                                          : null,
                                        enrollmentId: selectedEnrollment!,
                                        userId: selectedEnrollmentData!.user_id,
                                        newStatus: d.status,
                                        newGrade: d.grade !== null ? String(d.grade) : "",
                                      })
                                    }
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Mobile cards */}
                    <div className="space-y-3 md:hidden">
                      {discs.map((d) => {
                        const s = statusMap[d.status];
                        return (
                          <Card key={d.discipline_id}>
                            <CardContent className="p-4 space-y-2">
                              <div className="flex justify-between items-center">
                                <span className="font-medium text-foreground">{d.name}</span>
                                <Badge variant={s.variant}>{s.label}</Badge>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-sm text-muted-foreground">Carga horária</span>
                                <span className="text-sm">{d.workload}h</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-sm text-muted-foreground">Nota</span>
                                <span className="text-sm font-medium">{d.grade !== null ? d.grade.toFixed(1) : "—"}</span>
                              </div>
                              <Button
                                variant="outline"
                                className="w-full mt-2"
                                onClick={() =>
                                  setEdit({
                                    open: true,
                                    record: d.progress_id
                                      ? ({
                                          id: d.progress_id,
                                          discipline_id: d.discipline_id,
                                          status: d.status,
                                          grade: d.grade,
                                          completed_at: d.completed_at,
                                          disciplines: { name: d.name, workload: d.workload },
                                        } as StudentDisciplineRow)
                                      : null,
                                    enrollmentId: selectedEnrollment!,
                                    userId: selectedEnrollmentData!.user_id,
                                    newStatus: d.status,
                                    newGrade: d.grade !== null ? String(d.grade) : "",
                                  })
                                }
                              >
                                <Pencil className="mr-2 h-4 w-4" /> Editar
                              </Button>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Edit dialog */}
      <Dialog open={edit.open} onOpenChange={(open) => setEdit((prev) => ({ ...prev, open }))}>
        <DialogContent className="max-w-md w-full">
          <DialogHeader>
            <DialogTitle>Editar Progresso</DialogTitle>
            <DialogDescription>
              {edit.record?.disciplines?.name ?? "Disciplina"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={edit.newStatus}
                onValueChange={(v) => setEdit((prev) => ({ ...prev, newStatus: v as DisciplineStatus }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="a cursar">A Cursar</SelectItem>
                  <SelectItem value="em andamento">Em Andamento</SelectItem>
                  <SelectItem value="concluída">Concluída</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Nota (0-10)</Label>
              <Input
                type="number"
                min={0}
                max={10}
                step={0.1}
                placeholder="Ex: 8.5"
                value={edit.newGrade}
                onChange={(e) => setEdit((prev) => ({ ...prev, newGrade: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit((prev) => ({ ...prev, open: false }))}>
              Cancelar
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
