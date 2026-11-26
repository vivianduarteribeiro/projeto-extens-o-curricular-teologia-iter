import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, CheckCircle2, XCircle, ClipboardList, Clock } from "lucide-react";
import { applicationStatusMap, type ApplicationStatus } from "@/types/enrollment";
import { logAdminAction } from "@/services/audit";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

interface ApplicationRow {
  id: string;
  user_id: string;
  course_id: string;
  status: string;
  created_at: string;
  expires_at: string | null;
  profiles: { full_name: string; email: string } | null;
  courses: { name: string } | null;
}

export default function ApplicationsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [confirmAction, setConfirmAction] = useState<{ type: "approve" | "reject"; app: ApplicationRow } | null>(null);

  const { data: applications = [], isLoading } = useQuery({
    queryKey: ["admin-applications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("*, profiles!applications_user_id_fkey(full_name, email), courses!applications_course_id_fkey(name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ApplicationRow[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-applications"] });

  const approveMutation = useMutation({
    mutationFn: async (app: ApplicationRow) => {
      const { data, error } = await supabase.rpc("approve_application", {
        p_application_id: app.id,
        p_admin_id: user!.id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({ title: "Solicitação aprovada", description: "Parcelas geradas. O aluno será matriculado após pagar a 1ª parcela." });
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao aprovar", description: err.message, variant: "destructive" });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (app: ApplicationRow) => {
      const { error } = await supabase
        .from("applications")
        .update({ status: "REJECTED" })
        .eq("id", app.id);
      if (error) throw error;
      await logAdminAction({
        action: "application_rejected",
        entity: "applications",
        entityId: app.id,
        oldValue: { status: app.status },
        newValue: { status: "REJECTED" },
      });
    },
    onSuccess: () => {
      toast({ title: "Solicitação rejeitada" });
      invalidate();
    },
    onError: (err: Error) => {
      toast({ title: "Erro ao rejeitar", description: err.message, variant: "destructive" });
    },
  });

  const handleConfirm = () => {
    if (!confirmAction) return;
    if (confirmAction.type === "approve") approveMutation.mutate(confirmAction.app);
    else rejectMutation.mutate(confirmAction.app);
    setConfirmAction(null);
  };

  const filtered = applications.filter((a) => {
    const matchesStatus = statusFilter === "all" || a.status === statusFilter;
    const term = search.toLowerCase();
    const matchesSearch =
      !term ||
      a.courses?.name?.toLowerCase().includes(term) ||
      a.profiles?.full_name?.toLowerCase().includes(term) ||
      a.profiles?.email?.toLowerCase().includes(term);
    return matchesStatus && matchesSearch;
  });

  const formatDate = (d: string) => new Date(d).toLocaleDateString("pt-BR");

  const counts = {
    pending: applications.filter((a) => a.status === "PENDING_REVIEW").length,
    awaitingPayment: applications.filter((a) => a.status === "APPROVED_PENDING_PAYMENT").length,
    enrolled: applications.filter((a) => a.status === "ENROLLED").length,
    rejected: applications.filter((a) => a.status === "REJECTED").length,
  };

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const renderActions = (a: ApplicationRow) => {
    const isPending = a.status === "PENDING_REVIEW";
    if (!isPending) return null;
    return (
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          className="text-success border-success/30 hover:bg-success/10"
          onClick={() => setConfirmAction({ type: "approve", app: a })}
        >
          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
          Aprovar
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="text-destructive border-destructive/30 hover:bg-destructive/10"
          onClick={() => setConfirmAction({ type: "reject", app: a })}
        >
          <XCircle className="mr-1 h-3.5 w-3.5" />
          Rejeitar
        </Button>
      </div>
    );
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-foreground">Pré-Matrículas</h1>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <ClipboardList className="h-8 w-8 text-warning" />
            <div>
              <p className="text-2xl font-bold">{counts.pending}</p>
              <p className="text-xs text-muted-foreground">Em Análise</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Clock className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-bold">{counts.awaitingPayment}</p>
              <p className="text-xs text-muted-foreground">Aguard. Pagamento</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <CheckCircle2 className="h-8 w-8 text-success" />
            <div>
              <p className="text-2xl font-bold">{counts.enrolled}</p>
              <p className="text-xs text-muted-foreground">Matriculados</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <XCircle className="h-8 w-8 text-destructive" />
            <div>
              <p className="text-2xl font-bold">{counts.rejected}</p>
              <p className="text-xs text-muted-foreground">Rejeitadas</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-lg">Solicitações</CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                 <Input
                  placeholder="Buscar aluno ou curso..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 w-full sm:w-64"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                   <SelectItem value="all">Todos</SelectItem>
                   <SelectItem value="PENDING_REVIEW">Em Análise</SelectItem>
                   <SelectItem value="APPROVED_PENDING_PAYMENT">Aguard. Pagamento</SelectItem>
                   <SelectItem value="ENROLLED">Matriculado</SelectItem>
                   <SelectItem value="REJECTED">Rejeitada</SelectItem>
                   <SelectItem value="CANCELLED">Cancelada</SelectItem>
                 </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhuma solicitação encontrada.</p>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Aluno</TableHead>
                        <TableHead>Curso</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((a) => {
                        const status = applicationStatusMap[a.status as ApplicationStatus];
                        return (
                          <TableRow key={a.id}>
                            <TableCell>
                              <div>
                                <p className="font-medium">{a.profiles?.full_name ?? "—"}</p>
                                <p className="text-xs text-muted-foreground">{a.profiles?.email}</p>
                              </div>
                            </TableCell>
                            <TableCell>{a.courses?.name ?? "—"}</TableCell>
                            <TableCell>{formatDate(a.created_at)}</TableCell>
                            <TableCell>
                              {status ? (
                                <Badge variant="outline" className={status.className}>{status.label}</Badge>
                              ) : (
                                <Badge variant="outline">{a.status}</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {renderActions(a)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {filtered.map((a) => {
                  const status = applicationStatusMap[a.status as ApplicationStatus];
                  return (
                    <Card key={a.id}>
                      <CardContent className="p-4 space-y-2">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-foreground">{a.profiles?.full_name ?? "—"}</p>
                            <p className="text-xs text-muted-foreground">{a.profiles?.email}</p>
                          </div>
                          {status ? (
                            <Badge variant="outline" className={status.className}>{status.label}</Badge>
                          ) : (
                            <Badge variant="outline">{a.status}</Badge>
                          )}
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Curso</span>
                          <span className="text-sm font-medium">{a.courses?.name ?? "—"}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Data</span>
                          <span className="text-sm">{formatDate(a.created_at)}</span>
                        </div>
                        <div className="flex gap-1 mt-2">
                          {renderActions(a)}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Approve/Reject confirmation */}
      <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "approve" ? "Aprovar solicitação?" : "Rejeitar solicitação?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "approve"
                ? `A solicitação de ${confirmAction.app.profiles?.full_name ?? "o aluno"} será aprovada e as parcelas serão geradas. A matrícula só será efetivada após o pagamento da 1ª parcela.`
                : `A solicitação de ${confirmAction?.app.profiles?.full_name ?? "o aluno"} será rejeitada.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm}>
              {confirmAction?.type === "approve" ? "Aprovar" : "Rejeitar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
