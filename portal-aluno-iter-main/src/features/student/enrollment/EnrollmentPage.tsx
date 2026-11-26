import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { GraduationCap, DollarSign, Clock, FileSearch, ExternalLink } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useEnrollments, useFinancialSummary } from "@/hooks/useFinancialData";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { enrollmentStatusMap, applicationStatusMap, type EnrollmentStatus, type ApplicationStatus } from "@/types/enrollment";
import CourseSelectionPage from "./CourseSelectionPage";

const formatCurrency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatDate = (dateStr: string) => {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("pt-BR");
};

const EnrollmentPage = () => {
  const { user } = useAuth();
  const { data: enrollments = [], isLoading: enrollLoading } = useEnrollments();

  // Fetch online_class_url for courses linked to enrollments
  const { data: courseUrls = {} } = useQuery({
    queryKey: ["course-online-urls", enrollments.map((e) => e.course_id)],
    enabled: enrollments.some((e) => e.course_id && (e.modality === "online" || e.modality === "hibrido")),
    queryFn: async () => {
      const courseIds = enrollments.filter((e) => e.course_id).map((e) => e.course_id!);
      if (courseIds.length === 0) return {};
      const map: Record<string, string | null> = {};
      await Promise.all(
        courseIds.map(async (id) => {
          const { data, error } = await supabase.rpc("get_course_class_url" as any, { p_course_id: id });
          if (error) throw error;
          map[id] = (data as string | null) ?? null;
        })
      );
      return map;
    },
  });
  const { totalPaid, totalPending, totalOverdue, nextDue, paid, pending, overdue, isLoading: finLoading } = useFinancialSummary();

  // Fetch ALL pending/approved applications
  const { data: applications = [], isLoading: appLoading } = useQuery({
    queryKey: ["my-applications-all"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("*, courses!applications_course_id_fkey(name)")
        .eq("user_id", user!.id)
        .in("status", ["PENDING_REVIEW", "APPROVED_PENDING_PAYMENT"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as { id: string; status: string; created_at: string; courses: { name: string } | null }[];
    },
  });

  const isLoading = enrollLoading || appLoading;

  if (isLoading || (finLoading && enrollments.length > 0)) {
    return (
      <div className="space-y-6 max-w-5xl">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }

  const hasContent = enrollments.length > 0 || applications.length > 0;

  // Filter installments by enrollment for per-course summaries
  const getEnrollmentInstallments = (enrollmentId: string) => {
    const all = [...paid, ...pending, ...overdue];
    return all.filter((i) => i.enrollment_id === enrollmentId);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Minha Matrícula</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {hasContent
            ? "Informações detalhadas sobre suas matrículas e situação financeira."
            : "Você ainda não possui matrícula. Escolha um curso abaixo para iniciar sua solicitação."}
        </p>
      </div>

      {/* Active and pending-payment enrollments */}
      {enrollments.map((enrollment) => {
        const enrollInst = getEnrollmentInstallments(enrollment.id);
        const ePaid = enrollInst.filter((i) => i.status === "pago");
        const ePending = enrollInst.filter((i) => i.status === "pendente");
        const eOverdue = enrollInst.filter((i) => i.status === "atrasado");
        const eTotalPaid = ePaid.reduce((s, i) => s + Number(i.amount), 0);
        const eTotalPending = ePending.reduce((s, i) => s + Number(i.amount), 0);
        const eTotalOverdue = eOverdue.reduce((s, i) => s + Number(i.amount), 0);
        const eNextDue = [...ePending, ...eOverdue].sort(
          (a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
        )[0] ?? null;

        if (enrollment.status === "pendente_pagamento") {
          return (
            <Card key={enrollment.id} className="max-w-lg">
              <CardHeader className="flex flex-row items-center gap-2 pb-3">
                <DollarSign className="h-5 w-5 text-primary" />
                <CardTitle className="text-base">Aprovado — Aguardando Pagamento</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Curso</span>
                  <span className="font-medium text-foreground">{enrollment.course_name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Data de Ingresso</span>
                  <span className="font-medium text-foreground">{formatDate(enrollment.enrollment_date)}</span>
                </div>
                <div className="flex justify-between text-sm items-center">
                  <span className="text-muted-foreground">Status</span>
                  <Badge variant="outline" className={enrollmentStatusMap.pendente_pagamento.className}>
                    {enrollmentStatusMap.pendente_pagamento.label}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Parcelas</span>
                  <span className="font-medium text-foreground">{enrollment.total_installments}x de {formatCurrency(enrollment.installment_value)}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-2 border-t pt-3">
                  Sua solicitação foi aprovada! Acesse a página de <strong>Pagamentos</strong> para pagar a 1ª parcela e efetivar sua matrícula.
                </p>
              </CardContent>
            </Card>
          );
        }

        // Active enrollment
        return (
          <div key={enrollment.id} className="space-y-4">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 pb-3">
                  <GraduationCap className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">Dados da Matrícula</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Curso</span>
                    <span className="font-medium text-foreground">{enrollment.course_name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Modalidade</span>
                    <span className="font-medium text-foreground">Presencial</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Data de Ingresso</span>
                    <span className="font-medium text-foreground">{formatDate(enrollment.enrollment_date)}</span>
                  </div>
                  <div className="flex justify-between text-sm items-center">
                    <span className="text-muted-foreground">Status</span>
                    <Badge className={enrollmentStatusMap[enrollment.status as EnrollmentStatus]?.className}>
                      {enrollmentStatusMap[enrollment.status as EnrollmentStatus]?.label ?? enrollment.status}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total de Parcelas</span>
                    <span className="font-medium text-foreground">{enrollment.total_installments}x de {formatCurrency(enrollment.installment_value)}</span>
                  </div>
                  {enrollment.course_id && (enrollment.modality === "online" || enrollment.modality === "hibrido") && courseUrls[enrollment.course_id] && (
                    <div className="border-t pt-3 mt-3">
                      <Button asChild className="w-full">
                        <a href={courseUrls[enrollment.course_id]!} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-4 w-4 mr-2" />
                          Acessar Aulas Online
                        </a>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center gap-2 pb-3">
                  <DollarSign className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">Resumo Financeiro</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total Pago</span>
                    <span className="font-medium text-success">{formatCurrency(eTotalPaid)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Pendente</span>
                    <span className="font-medium text-warning">{formatCurrency(eTotalPending)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Atrasado</span>
                    <span className="font-medium text-destructive">{formatCurrency(eTotalOverdue)}</span>
                  </div>
                  <div className="border-t pt-2 mt-2 flex justify-between text-sm">
                    <span className="text-muted-foreground">Parcelas</span>
                    <span className="text-foreground">
                      <span className="text-success">{ePaid.length}</span> /
                      <span className="text-warning"> {ePending.length}</span> /
                      <span className="text-destructive"> {eOverdue.length}</span>
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center gap-2 pb-3">
                  <Clock className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">Próximo Vencimento</CardTitle>
                </CardHeader>
                <CardContent>
                  {eNextDue ? (
                    <div className="space-y-2">
                      <p className="text-2xl font-bold text-foreground">{formatDate(eNextDue.due_date)}</p>
                      <p className="text-sm text-muted-foreground">
                        Parcela {eNextDue.installment_number} — {formatCurrency(Number(eNextDue.amount))}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhuma parcela pendente.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        );
      })}

      {/* Pending applications */}
      {applications.map((application) => {
        const statusInfo = applicationStatusMap[application.status as ApplicationStatus];
        const isApproved = application.status === "APPROVED_PENDING_PAYMENT";

        return (
          <Card key={application.id} className="max-w-lg">
            <CardHeader className="flex flex-row items-center gap-2 pb-3">
              {isApproved ? (
                <DollarSign className="h-5 w-5 text-primary" />
              ) : (
                <FileSearch className="h-5 w-5 text-warning" />
              )}
              <CardTitle className="text-base">
                {isApproved ? "Aprovado — Aguardando Pagamento" : "Solicitação em Análise"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Curso</span>
                <span className="font-medium text-foreground">{application.courses?.name ?? "—"}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Data da Solicitação</span>
                <span className="font-medium text-foreground">
                  {new Date(application.created_at).toLocaleDateString("pt-BR")}
                </span>
              </div>
              <div className="flex justify-between text-sm items-center">
                <span className="text-muted-foreground">Status</span>
                {statusInfo && (
                  <Badge variant="outline" className={statusInfo.className}>{statusInfo.label}</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-2 border-t pt-3">
                {isApproved
                  ? "Sua solicitação foi aprovada! Acesse a página de Pagamentos para pagar a 1ª parcela e efetivar sua matrícula."
                  : "Sua solicitação está sendo analisada pela coordenação. Você será notificado quando houver uma atualização."}
              </p>
            </CardContent>
          </Card>
        );
      })}

      {/* Separator before course catalog */}
      {hasContent && <Separator className="my-6" />}

      <div>
        <h2 className="text-xl font-semibold text-foreground">
          {hasContent ? "Outros cursos disponíveis" : "Cursos disponíveis"}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Explore outros cursos e solicite uma nova matrícula.
        </p>
      </div>
      <CourseSelectionPage />
    </div>
  );
};

export default EnrollmentPage;
