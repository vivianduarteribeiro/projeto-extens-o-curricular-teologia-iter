import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { logAdminAction } from "@/services/audit";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ArrowLeft, Lock, Unlock, XCircle } from "lucide-react";
import { enrollmentStatusMap, paymentStatusMap, type EnrollmentStatus, type PaymentStatus } from "@/types/enrollment";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const formatDate = (d: string) => new Date(d).toLocaleDateString("pt-BR");

export default function EnrollmentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionDialog, setActionDialog] = useState<"lock" | "unlock" | "cancel" | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const { data: enrollment, isLoading: loadingEnrollment } = useQuery({
    queryKey: ["admin-enrollment", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*, profiles!enrollments_user_id_fkey(full_name, email, phone, ra)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as any;
    },
    enabled: !!id,
  });

  const { data: installments = [], isLoading: loadingInstallments } = useQuery({
    queryKey: ["admin-enrollment-installments", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installments")
        .select("*")
        .eq("enrollment_id", id!)
        .order("installment_number", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!id,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-enrollment", id] });
    queryClient.invalidateQueries({ queryKey: ["admin-enrollment-installments", id] });
    queryClient.invalidateQueries({ queryKey: ["admin-enrollments"] });
  };

  const lockMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("enrollments")
        .update({ status: "trancada", locked_at: new Date().toISOString() })
        .eq("id", id!);
      if (error) throw error;

      // Suspend future pending installments
      const futureIds = installments
        .filter((i: any) => i.status === "pendente" && new Date(i.due_date) >= new Date())
        .map((i: any) => i.id);

      if (futureIds.length > 0) {
        await supabase
          .from("installments")
          .update({ status: "suspenso", suspended_at: new Date().toISOString() })
          .in("id", futureIds);
      }

      await logAdminAction({ action: "LOCK_ENROLLMENT", entity: "enrollments", entityId: id });
    },
    onSuccess: () => {
      toast.success("Matrícula trancada com sucesso.");
      invalidate();
      setActionDialog(null);
    },
    onError: () => toast.error("Erro ao trancar matrícula."),
  });

  const unlockMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("enrollments")
        .update({ status: "ativa", locked_at: null })
        .eq("id", id!);
      if (error) throw error;

      // Reactivate suspended installments and recalculate due dates
      const suspended = installments
        .filter((i: any) => i.status === "suspenso")
        .sort((a: any, b: any) => a.installment_number - b.installment_number);

      const today = new Date();
      for (let idx = 0; idx < suspended.length; idx++) {
        const newDate = new Date(today);
        newDate.setMonth(newDate.getMonth() + idx + 1);
        await supabase
          .from("installments")
          .update({ status: "pendente", suspended_at: null, due_date: newDate.toISOString().split("T")[0] })
          .eq("id", suspended[idx].id);
      }

      await logAdminAction({ action: "UNLOCK_ENROLLMENT", entity: "enrollments", entityId: id });
    },
    onSuccess: () => {
      toast.success("Matrícula reativada com sucesso.");
      invalidate();
      setActionDialog(null);
    },
    onError: () => toast.error("Erro ao reativar matrícula."),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("enrollments")
        .update({
          status: "cancelada",
          canceled_at: new Date().toISOString(),
          canceled_by: user?.id ?? null,
          cancel_reason: cancelReason || null,
        })
        .eq("id", id!);
      if (error) throw error;

      // Cancel all non-paid installments
      const toCancel = installments
        .filter((i: any) => i.status !== "pago")
        .map((i: any) => i.id);

      if (toCancel.length > 0) {
        await supabase
          .from("installments")
          .update({ status: "cancelado" })
          .in("id", toCancel);
      }

      // Atualizar application correspondente para CANCELLED
      if (enrollment.course_id) {
        await supabase
          .from("applications")
          .update({ status: "CANCELLED" })
          .eq("user_id", enrollment.user_id)
          .eq("course_id", enrollment.course_id)
          .eq("status", "APPROVED_PENDING_PAYMENT");
      }

      await logAdminAction({
        action: "CANCEL_ENROLLMENT",
        entity: "enrollments",
        entityId: id,
        newValue: { reason: cancelReason } as any,
      });
    },
    onSuccess: () => {
      toast.success("Matrícula cancelada.");
      invalidate();
      setActionDialog(null);
      setCancelReason("");
    },
    onError: () => toast.error("Erro ao cancelar matrícula."),
  });

  if (loadingEnrollment || loadingInstallments) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!enrollment) {
    return <p className="p-6 text-muted-foreground">Matrícula não encontrada.</p>;
  }

  const status = enrollmentStatusMap[enrollment.status as EnrollmentStatus];
  const isActive = enrollment.status === "ativa";
  const isLocked = enrollment.status === "trancada";
  const isPendingPayment = enrollment.status === "pendente_pagamento";

  const paid = installments.filter((i: any) => i.status === "pago");
  const totalPaid = paid.reduce((s: number, i: any) => s + Number(i.amount), 0);
  const totalValue = enrollment.total_installments * Number(enrollment.installment_value);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/admin/enrollments")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-2xl font-bold text-foreground">Detalhes da Matrícula</h1>
      </div>

      {/* Enrollment Info */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Dados do Aluno</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><span className="text-muted-foreground">Nome:</span> {enrollment.profiles?.full_name}</p>
            {enrollment.profiles?.ra && (
              <p><span className="text-muted-foreground">RA:</span> <span className="font-mono">{enrollment.profiles.ra}</span></p>
            )}
            <p><span className="text-muted-foreground">Email:</span> {enrollment.profiles?.email}</p>
            <p><span className="text-muted-foreground">Telefone:</span> {enrollment.profiles?.phone ?? "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Matrícula</CardTitle>
              {status && <Badge variant="outline" className={status.className}>{status.label}</Badge>}
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><span className="text-muted-foreground">Curso:</span> {enrollment.course_name}</p>
            <p><span className="text-muted-foreground">Data:</span> {formatDate(enrollment.enrollment_date)}</p>
            <p><span className="text-muted-foreground">Valor total:</span> {formatCurrency(totalValue)}</p>
            <p><span className="text-muted-foreground">Pago:</span> {formatCurrency(totalPaid)} ({paid.length}/{enrollment.total_installments})</p>
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      {(isActive || isLocked || isPendingPayment) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Ações</CardTitle>
            <CardDescription>Gerencie o status desta matrícula</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {isActive && (
              <Button variant="outline" onClick={() => setActionDialog("lock")}>
                <Lock className="mr-2 h-4 w-4" /> Trancar
              </Button>
            )}
            {isLocked && (
              <Button variant="outline" onClick={() => setActionDialog("unlock")}>
                <Unlock className="mr-2 h-4 w-4" /> Reativar
              </Button>
            )}
            <Button variant="destructive" onClick={() => setActionDialog("cancel")}>
              <XCircle className="mr-2 h-4 w-4" /> Cancelar
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Installments */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Parcelas</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Pago em</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {installments.map((i: any) => {
                  const ps = paymentStatusMap[i.status as PaymentStatus];
                  return (
                    <TableRow key={i.id}>
                      <TableCell>{i.installment_number}</TableCell>
                      <TableCell>{formatDate(i.due_date)}</TableCell>
                      <TableCell>{formatCurrency(Number(i.amount))}</TableCell>
                      <TableCell>
                        {ps ? (
                          <Badge variant="outline" className={ps.className}>{ps.label}</Badge>
                        ) : (
                          <Badge variant="outline">{i.status}</Badge>
                        )}
                      </TableCell>
                      <TableCell>{i.paid_at ? formatDate(i.paid_at) : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {installments.map((i: any) => {
              const ps = paymentStatusMap[i.status as PaymentStatus];
              return (
                <Card key={i.id}>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-medium text-foreground">Parcela #{i.installment_number}</span>
                      {ps ? (
                        <Badge variant="outline" className={ps.className}>{ps.label}</Badge>
                      ) : (
                        <Badge variant="outline">{i.status}</Badge>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Vencimento</span>
                      <span className="text-sm">{formatDate(i.due_date)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Valor</span>
                      <span className="text-sm font-medium">{formatCurrency(Number(i.amount))}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Pago em</span>
                      <span className="text-sm">{i.paid_at ? formatDate(i.paid_at) : "—"}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Dialogs */}
      <Dialog open={actionDialog === "lock"} onOpenChange={() => setActionDialog(null)}>
        <DialogContent className="max-w-md w-full">
          <DialogHeader>
            <DialogTitle>Trancar Matrícula</DialogTitle>
            <DialogDescription>
              Parcelas futuras pendentes serão suspensas. Confirma o trancamento?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(null)}>Cancelar</Button>
            <Button onClick={() => lockMutation.mutate()} disabled={lockMutation.isPending}>
              {lockMutation.isPending ? "Trancando..." : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={actionDialog === "unlock"} onOpenChange={() => setActionDialog(null)}>
        <DialogContent className="max-w-md w-full">
          <DialogHeader>
            <DialogTitle>Reativar Matrícula</DialogTitle>
            <DialogDescription>
              Parcelas suspensas serão reativadas com novas datas. Confirma a reativação?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(null)}>Cancelar</Button>
            <Button onClick={() => unlockMutation.mutate()} disabled={unlockMutation.isPending}>
              {unlockMutation.isPending ? "Reativando..." : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={actionDialog === "cancel"} onOpenChange={() => setActionDialog(null)}>
        <DialogContent className="max-w-md w-full">
          <DialogHeader>
            <DialogTitle>Cancelar Matrícula</DialogTitle>
            <DialogDescription>
              Esta ação é irreversível. Todas as parcelas não pagas serão canceladas.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Textarea
              placeholder="Motivo do cancelamento (opcional)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(null)}>Voltar</Button>
            <Button variant="destructive" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>
              {cancelMutation.isPending ? "Cancelando..." : "Confirmar Cancelamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
