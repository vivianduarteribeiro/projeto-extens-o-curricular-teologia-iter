import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle, Clock, AlertTriangle, DollarSign, Calendar, Bell, Megaphone, Info } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useEnrollments, useFinancialSummary } from "@/hooks/useFinancialData";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { enrollmentStatusMap, applicationStatusMap, type EnrollmentStatus, type ApplicationStatus } from "@/types/enrollment";
import { Link } from "react-router-dom";

const formatCurrency = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatDate = (dateStr: string) => {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("pt-BR");
};

const typeIcons: Record<string, React.ReactNode> = {
  info: <Info className="h-4 w-4 text-primary mt-0.5 shrink-0" />,
  warning: <AlertTriangle className="h-4 w-4 text-warning mt-0.5 shrink-0" />,
  urgent: <Bell className="h-4 w-4 text-destructive mt-0.5 shrink-0" />,
};

const AnnouncementsSection = () => {
  const { announcements, isLoading } = useAnnouncements();

  if (isLoading) return (
    <Card>
      <CardHeader><CardTitle className="text-base">Avisos Institucionais</CardTitle></CardHeader>
      <CardContent><Skeleton className="h-16 w-full" /></CardContent>
    </Card>
  );

  if (!announcements?.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Avisos Institucionais</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {announcements.map((a) => (
          <div key={a.id} className="flex items-start gap-3 rounded-md border p-3">
            {typeIcons[a.type] || typeIcons.info}
            <div>
              <p className="text-sm font-medium text-foreground">{a.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{a.content}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

const DashboardPage = () => {
  const { user, profile } = useAuth();
  const { data: enrollments = [], isLoading: enrollLoading } = useEnrollments();
  const { paid, pending, overdue, totalPaid, nextDue, isLoading: finLoading } = useFinancialSummary();
  const { totalCount: announcementsCount, isLoading: announcementsCountLoading } = useAnnouncements();

  // Fetch applications when no enrollments
  const { data: applications = [], isLoading: appLoading } = useQuery({
    queryKey: ["my-applications-dashboard"],
    enabled: !!user && enrollments.length === 0 && !enrollLoading,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("status, courses!applications_course_id_fkey(name)")
        .eq("user_id", user!.id)
        .in("status", ["PENDING_REVIEW", "APPROVED_PENDING_PAYMENT"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as { status: string; courses: { name: string } | null }[];
    },
  });

  const firstName = profile?.full_name?.split(" ")[0] || "Aluno";
  const isLoading = enrollLoading || finLoading;

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">Bem-vindo ao seu portal acadêmico, {firstName}.</p>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {/* Status Matrícula */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Status da Matrícula</CardTitle>
            <CheckCircle className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            {isLoading || appLoading ? (
              <Skeleton className="h-6 w-24" />
            ) : enrollments.length > 0 ? (
              <div className="space-y-2">
                {enrollments.map((enrollment) => (
                  <div key={enrollment.id}>
                    <Badge className={enrollmentStatusMap[enrollment.status as EnrollmentStatus]?.className}>
                      {enrollmentStatusMap[enrollment.status as EnrollmentStatus]?.label}
                    </Badge>
                    <p className="text-xs text-muted-foreground mt-0.5">{enrollment.course_name}</p>
                  </div>
                ))}
              </div>
            ) : applications.length > 0 ? (
              <div className="space-y-2">
                {applications.map((app, idx) => (
                  <div key={idx}>
                    <Badge variant="outline" className={applicationStatusMap[app.status as ApplicationStatus]?.className}>
                      {applicationStatusMap[app.status as ApplicationStatus]?.label}
                    </Badge>
                    <p className="text-xs text-muted-foreground mt-0.5">{app.courses?.name}</p>
                  </div>
                ))}
              </div>
            ) : (
              <Link to="/aluno/matricula" className="text-sm text-primary hover:underline font-medium">
                Solicitar Matrícula →
              </Link>
            )}
          </CardContent>
        </Card>

        {/* Resumo Financeiro */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Resumo Financeiro</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-28" />
            ) : enrollments.length > 0 ? (
              <>
                <p className="text-2xl font-bold text-foreground">{formatCurrency(totalPaid)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  <span className="text-success">{paid.length} pagas</span> · <span className="text-warning">{pending.length} pendente</span> · <span className="text-destructive">{overdue.length} atrasada</span>
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>

        {/* Próximo Vencimento */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Próximo Vencimento</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-28" />
            ) : nextDue ? (
              <>
                <p className="text-2xl font-bold text-foreground">{formatDate(nextDue.due_date)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {nextDue.course_name && <span className="font-medium">{nextDue.course_name} · </span>}
                  Parcela {nextDue.installment_number} — {formatCurrency(Number(nextDue.amount))}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma parcela pendente</p>
            )}
          </CardContent>
        </Card>

        {/* Avisos */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avisos</CardTitle>
            <Bell className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {announcementsCountLoading ? (
              <Skeleton className="h-8 w-10" />
            ) : (
              <p className="text-2xl font-bold text-foreground">{announcementsCount}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {announcementsCount === 1 ? "Nova notificação" : "Novas notificações"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Avisos Section */}
      <AnnouncementsSection />
    </div>
  );
};

export default DashboardPage;
