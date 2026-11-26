import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Search, CheckCircle, Download, FileText, Eye, XCircle, Percent, Undo2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { paymentStatusMap, type PaymentStatus, paymentMethodMap, type PaymentMethod } from "@/types/enrollment";
import { exportToCsv } from "@/lib/exportCsv";
import { usePagination } from "@/hooks/usePagination";
import { TablePagination } from "@/components/TablePagination";
import BulkPaymentDialog from "./BulkPaymentDialog";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const formatDate = (d: string) => new Date(d).toLocaleDateString("pt-BR");

interface InstallmentRow {
  id: string;
  enrollment_id: string;
  user_id: string;
  installment_number: number;
  due_date: string;
  amount: number;
  status: string;
  paid_at: string | null;
  enrollments: { course_name: string } | null;
  profiles: { full_name: string; email: string; ra: string | null } | null;
}

interface ReceiptRow {
  id: string;
  installment_id: string;
  user_id: string;
  file_path: string;
  payment_date: string | null;
  payment_method: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  profiles: { full_name: string } | null;
}

interface StudentFinancialRow {
  enrollment_id: string;
  user_name: string;
  email: string;
  ra: string;
  course_name: string;
  installments: InstallmentRow[];
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
}

export default function InstallmentsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [confirmInstallment, setConfirmInstallment] = useState<InstallmentRow | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PIX");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [paymentNotes, setPaymentNotes] = useState("");

  const [reviewReceipt, setReviewReceipt] = useState<ReceiptRow | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);

  const [payConfirmOpen, setPayConfirmOpen] = useState(false);
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);

  // Revert states
  const [revertInstallment, setRevertInstallment] = useState<InstallmentRow | null>(null);
  const [revertReason, setRevertReason] = useState("");
  const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);

  // Master→Detail state
  const [selectedStudent, setSelectedStudent] = useState<StudentFinancialRow | null>(null);

  const { data: installments = [], isLoading } = useQuery({
    queryKey: ["admin-installments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installments")
        .select("*, enrollments!installments_enrollment_id_fkey(course_name), profiles!installments_user_id_fkey(full_name, email, ra)")
        .order("due_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as InstallmentRow[];
    },
  });

  const { data: pendingReceipts = [] } = useQuery({
    queryKey: ["admin-pending-receipts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_receipts")
        .select("*, profiles!payment_receipts_user_id_fkey(full_name)")
        .eq("status", "pending_review")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as ReceiptRow[];
    },
  });

  const receiptByInstallment = new Map(pendingReceipts.map((r) => [r.installment_id, r]));

  // --- Group by enrollment ---
  const grouped = useMemo<StudentFinancialRow[]>(() => {
    const map = new Map<string, StudentFinancialRow>();
    installments.forEach((i) => {
      if (!map.has(i.enrollment_id)) {
        map.set(i.enrollment_id, {
          enrollment_id: i.enrollment_id,
          user_name: i.profiles?.full_name ?? "—",
          email: i.profiles?.email ?? "",
          ra: i.profiles?.ra ?? "—",
          course_name: i.enrollments?.course_name ?? "—",
          installments: [],
          totalCount: 0,
          paidCount: 0,
          pendingCount: 0,
          overdueCount: 0,
        });
      }
      const row = map.get(i.enrollment_id)!;
      row.installments.push(i);
      row.totalCount++;
      if (i.status === "pago") row.paidCount++;
      else if (i.status === "pendente") row.pendingCount++;
      else if (i.status === "atrasado") row.overdueCount++;
    });
    return Array.from(map.values());
  }, [installments]);

  // --- Filter grouped rows ---
  const allFiltered = grouped.filter((row) => {
    const term = search.toLowerCase();
    const matchesSearch =
      !term ||
      row.user_name.toLowerCase().includes(term) ||
      row.ra.toLowerCase().includes(term) ||
      row.email.toLowerCase().includes(term) ||
      row.course_name.toLowerCase().includes(term);

    const matchesStatus =
      statusFilter === "all" ||
      row.installments.some((i) => i.status === statusFilter);

    return matchesSearch && matchesStatus;
  });

  // --- Mutations (unchanged) ---
  const markPaidMutation = useMutation({
    mutationFn: async ({ installmentId, method, date, notes }: { installmentId: string; method: PaymentMethod; date: string; notes: string }) => {
      const { error } = await supabase.rpc("confirm_installment_payment", {
        p_installment_id: installmentId,
        p_payment_method: method,
        p_payment_date: date,
        p_notes: notes || null,
        p_admin_id: (await supabase.auth.getUser()).data.user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pagamento registrado com sucesso.");
      queryClient.invalidateQueries({ queryKey: ["admin-installments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-receipts"] });
      setConfirmInstallment(null);
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao registrar pagamento."),
  });

  const approveReceiptMutation = useMutation({
    mutationFn: async (receipt: ReceiptRow) => {
      const adminId = (await supabase.auth.getUser()).data.user!.id;
      const { error: rpcError } = await supabase.rpc("confirm_installment_payment", {
        p_installment_id: receipt.installment_id,
        p_payment_method: receipt.payment_method || "PIX",
        p_payment_date: receipt.payment_date || new Date().toISOString().split("T")[0],
        p_notes: "Aprovado via comprovante",
        p_admin_id: adminId,
      });
      if (rpcError) throw rpcError;
      const { error: updateError } = await supabase
        .from("payment_receipts")
        .update({ status: "approved", reviewed_by: adminId })
        .eq("id", receipt.id);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      toast.success("Comprovante aprovado e pagamento registrado.");
      queryClient.invalidateQueries({ queryKey: ["admin-installments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-receipts"] });
      setReviewReceipt(null);
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao aprovar comprovante."),
  });

  const rejectReceiptMutation = useMutation({
    mutationFn: async ({ receiptId, reason }: { receiptId: string; reason: string }) => {
      const adminId = (await supabase.auth.getUser()).data.user!.id;
      const { error } = await supabase
        .from("payment_receipts")
        .update({ status: "rejected", reviewed_by: adminId, rejection_reason: reason })
        .eq("id", receiptId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Comprovante rejeitado.");
      queryClient.invalidateQueries({ queryKey: ["admin-pending-receipts"] });
      setReviewReceipt(null);
      setRejectionReason("");
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao rejeitar comprovante."),
  });

  const revertPaymentMutation = useMutation({
    mutationFn: async ({ installmentId, reason }: { installmentId: string; reason: string }) => {
      const { error } = await supabase.rpc("revert_installment_payment", {
        p_installment_id: installmentId,
        p_admin_id: (await supabase.auth.getUser()).data.user!.id,
        p_reason: reason,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pagamento revertido com sucesso.");
      queryClient.invalidateQueries({ queryKey: ["admin-installments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-receipts"] });
      setRevertInstallment(null);
      setRevertReason("");
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao reverter pagamento."),
  });

  const handleViewFile = async (filePath: string) => {
    const { data } = await supabase.storage.from("documents").createSignedUrl(filePath, 300);
    if (data?.signedUrl) {
      window.open(data.signedUrl, "_blank");
    } else {
      toast.error("Erro ao gerar link do arquivo.");
    }
  };

  // --- Summary totals (from full list) ---
  const totalPaid = installments.filter((i) => i.status === "pago").reduce((s, i) => s + Number(i.amount), 0);
  const totalPending = installments.filter((i) => i.status === "pendente").reduce((s, i) => s + Number(i.amount), 0);
  const totalOverdue = installments.filter((i) => i.status === "atrasado").reduce((s, i) => s + Number(i.amount), 0);

  // --- Pagination on grouped rows ---
  const pagination = usePagination(allFiltered);
  const paginatedRows = pagination.paginatedItems;

  // --- Bulk selection helpers (works inside detail dialog) ---
  // --- Sequential payment helpers ---
  const canPayInstallment = (inst: InstallmentRow) => {
    if (inst.status !== "pendente" && inst.status !== "atrasado") return false;
    if (!selectedStudent) return false;
    const hasPrevUnpaid = selectedStudent.installments.some(
      (i) => i.installment_number < inst.installment_number && !["pago", "cancelado", "suspenso"].includes(i.status)
    );
    return !hasPrevUnpaid;
  };

  const canRevertInstallment = (inst: InstallmentRow) => {
    if (inst.status !== "pago") return false;
    if (!selectedStudent) return false;
    const hasLaterPaid = selectedStudent.installments.some(
      (i) => i.installment_number > inst.installment_number && i.status === "pago"
    );
    return !hasLaterPaid;
  };

  const canSelect = (i: InstallmentRow) => i.status === "pendente" || i.status === "atrasado";

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const detailInstallments = selectedStudent?.installments ?? [];
  const selectableInDetail = detailInstallments.filter(canSelect);
  const allDetailSelected = selectableInDetail.length > 0 && selectableInDetail.every((i) => selectedIds.has(i.id));

  const toggleSelectAllDetail = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allDetailSelected) {
        selectableInDetail.forEach((i) => next.delete(i.id));
      } else {
        selectableInDetail.forEach((i) => next.add(i.id));
      }
      return next;
    });
  };

  const selectedInstallments = installments.filter((i) => selectedIds.has(i.id));
  const selectedTotal = selectedInstallments.reduce((s, i) => s + Number(i.amount), 0);

  const handleOpenBulkDialog = () => {
    if (selectedInstallments.length === 0) {
      toast.error("Selecione ao menos uma parcela.");
      return;
    }
    setBulkDialogOpen(true);
  };

  // --- Confirmation handlers ---
  const handlePayClick = () => setPayConfirmOpen(true);

  const handlePayConfirm = () => {
    if (confirmInstallment) {
      markPaidMutation.mutate({
        installmentId: confirmInstallment.id,
        method: paymentMethod,
        date: paymentDate,
        notes: paymentNotes,
      });
    }
    setPayConfirmOpen(false);
  };

  const handleApproveClick = () => setApproveConfirmOpen(true);

  const handleApproveConfirm = () => {
    if (reviewReceipt) {
      approveReceiptMutation.mutate(reviewReceipt);
    }
    setApproveConfirmOpen(false);
  };

  const handleRevertClick = () => setRevertConfirmOpen(true);

  const handleRevertConfirm = () => {
    if (revertInstallment && revertReason.trim()) {
      revertPaymentMutation.mutate({
        installmentId: revertInstallment.id,
        reason: revertReason,
      });
    }
    setRevertConfirmOpen(false);
  };

  // --- Render action buttons for an installment ---
  const renderInstallmentActions = (i: InstallmentRow) => {
    const isPendingOrOverdue = i.status === "pendente" || i.status === "atrasado";
    const canPay = canPayInstallment(i);
    const canRevert = canRevertInstallment(i);
    const pendingReceipt = receiptByInstallment.get(i.id);
    return (
      <TooltipProvider>
        <div className="flex items-center gap-1">
          {pendingReceipt && (
            <Button size="sm" variant="outline" className="text-primary border-primary/30" onClick={() => {
              setRejectionReason("");
              setReviewReceipt(pendingReceipt);
            }}>
              <Eye className="mr-1 h-3 w-3" /> Revisar
            </Button>
          )}
          {isPendingOrOverdue && !pendingReceipt && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button size="sm" variant="outline" disabled={!canPay} onClick={() => {
                    setPaymentMethod("PIX");
                    setPaymentDate(new Date().toISOString().split("T")[0]);
                    setPaymentNotes("");
                    setConfirmInstallment(i);
                  }}>
                    <CheckCircle className="mr-1 h-3 w-3" /> Pagar
                  </Button>
                </span>
              </TooltipTrigger>
              {!canPay && (
                <TooltipContent>Pague as parcelas anteriores primeiro</TooltipContent>
              )}
            </Tooltip>
          )}
          {i.status === "pago" && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button size="sm" variant="destructive" disabled={!canRevert} onClick={() => {
                    setRevertReason("");
                    setRevertInstallment(i);
                  }}>
                    <Undo2 className="mr-1 h-3 w-3" /> Reverter
                  </Button>
                </span>
              </TooltipTrigger>
              {!canRevert && (
                <TooltipContent>Reverta as parcelas posteriores primeiro</TooltipContent>
              )}
            </Tooltip>
          )}
        </div>
      </TooltipProvider>
    );
  };

  // --- Status financeiro badge ---
  const renderFinancialStatus = (row: StudentFinancialRow) => {
    if (row.overdueCount > 0) {
      return <Badge variant="outline" className="border-destructive/40 bg-destructive/10 text-destructive">{row.overdueCount} atrasada{row.overdueCount > 1 ? "s" : ""}</Badge>;
    }
    if (row.pendingCount > 0) {
      return <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">{row.pendingCount} pendente{row.pendingCount > 1 ? "s" : ""}</Badge>;
    }
    if (row.paidCount === row.totalCount) {
      return <Badge variant="outline" className="border-success/40 bg-success/10 text-success">Quitado</Badge>;
    }
    return <Badge variant="outline">—</Badge>;
  };

  const openDetails = (row: StudentFinancialRow) => {
    setSelectedIds(new Set());
    setSelectedStudent(row);
  };

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-foreground">Parcelas</h1>

      {pendingReceipts.length > 0 && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              <p className="text-sm font-medium text-foreground">
                {pendingReceipts.length} comprovante{pendingReceipts.length > 1 ? "s" : ""} pendente{pendingReceipts.length > 1 ? "s" : ""} de análise
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Recebido</p>
            <p className="text-2xl font-bold text-success">{formatCurrency(totalPaid)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Pendente</p>
            <p className="text-2xl font-bold text-warning">{formatCurrency(totalPending)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Em Atraso</p>
            <p className="text-2xl font-bold text-destructive">{formatCurrency(totalOverdue)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Master list card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg">Parcelas por Aluno</CardTitle>
              <Button size="sm" variant="outline" onClick={() => {
                const headers = ["Aluno", "E-mail", "RA", "Curso", "Parcela", "Vencimento", "Valor", "Status", "Pago em"];
                const rows = installments.map(i => [
                  i.profiles?.full_name ?? "", i.profiles?.email ?? "", i.profiles?.ra ?? "",
                  i.enrollments?.course_name ?? "",
                  String(i.installment_number), formatDate(i.due_date),
                  String(i.amount), i.status, i.paid_at ? formatDate(i.paid_at) : "",
                ]);
                exportToCsv("parcelas.csv", headers, rows);
              }}>
                <Download className="mr-1 h-3 w-3" /> CSV
              </Button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar aluno, RA ou curso..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 w-full sm:w-64"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="atrasado">Atrasado</SelectItem>
                  <SelectItem value="suspenso">Suspenso</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {allFiltered.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum registro encontrado.</p>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Aluno</TableHead>
                        <TableHead>RA</TableHead>
                        <TableHead>Curso</TableHead>
                        <TableHead>Parcelas</TableHead>
                        <TableHead>Status Financeiro</TableHead>
                        <TableHead className="w-12" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedRows.map((row) => (
                        <TableRow key={row.enrollment_id}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{row.user_name}</p>
                              <p className="text-xs text-muted-foreground">{row.email}</p>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{row.ra}</TableCell>
                          <TableCell>{row.course_name}</TableCell>
                          <TableCell>{row.paidCount}/{row.totalCount}</TableCell>
                          <TableCell>{renderFinancialStatus(row)}</TableCell>
                          <TableCell>
                            <Button size="icon" variant="ghost" onClick={() => openDetails(row)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {paginatedRows.map((row) => (
                  <Card key={row.enrollment_id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-medium text-foreground">{row.user_name}</p>
                          <p className="text-xs text-muted-foreground">{row.email}</p>
                        </div>
                        {renderFinancialStatus(row)}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">RA</span>
                        <span className="text-sm">{row.ra}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Curso</span>
                        <span className="text-sm font-medium">{row.course_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Parcelas</span>
                        <span className="text-sm">{row.paidCount}/{row.totalCount}</span>
                      </div>
                      <Button size="sm" variant="outline" className="w-full mt-2" onClick={() => openDetails(row)}>
                        <Eye className="h-3.5 w-3.5 mr-1" /> Ver Parcelas
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <TablePagination {...pagination} onPageChange={pagination.setCurrentPage} />
            </>
          )}
        </CardContent>
      </Card>

      {/* ====== DETAIL DIALOG ====== */}
      <Dialog open={!!selectedStudent} onOpenChange={() => { setSelectedStudent(null); setSelectedIds(new Set()); }}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedStudent?.user_name}</DialogTitle>
            <DialogDescription>
              RA: {selectedStudent?.ra} — {selectedStudent?.course_name}
            </DialogDescription>
          </DialogHeader>

          {selectedStudent && (
            <>
              {/* Summary inside dialog */}
              <div className="grid gap-3 grid-cols-3 text-center">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Pagas</p>
                  <p className="text-lg font-bold text-success">{selectedStudent.paidCount}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Pendentes</p>
                  <p className="text-lg font-bold text-warning">{selectedStudent.pendingCount}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Atrasadas</p>
                  <p className="text-lg font-bold text-destructive">{selectedStudent.overdueCount}</p>
                </div>
              </div>

              {/* Bulk selection bar inside dialog */}
              {selectedIds.size > 0 && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-accent bg-accent/10 p-3">
                  <div className="flex items-center gap-2">
                    <Percent className="h-4 w-4 text-accent-foreground" />
                    <p className="text-sm font-medium">
                      {selectedIds.size} parcela(s) — {formatCurrency(selectedTotal)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSelectedIds(new Set())}>Limpar</Button>
                    <Button size="sm" onClick={handleOpenBulkDialog}>
                      <Percent className="mr-1 h-3 w-3" /> Pagar com desconto
                    </Button>
                  </div>
                </div>
              )}

              {/* Desktop table inside dialog */}
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          {selectableInDetail.length > 0 && (
                            <Checkbox
                              checked={allDetailSelected}
                              onCheckedChange={toggleSelectAllDetail}
                              aria-label="Selecionar todas"
                            />
                          )}
                        </TableHead>
                        <TableHead>Parcela</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Pago em</TableHead>
                        <TableHead className="w-32" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailInstallments.map((i) => {
                        const ps = paymentStatusMap[i.status as PaymentStatus];
                        const isOverdue = i.status === "atrasado";
                        return (
                          <TableRow
                            key={i.id}
                            className={
                              selectedIds.has(i.id) ? "bg-accent/10" : isOverdue ? "bg-destructive/5" : ""
                            }
                          >
                            <TableCell>
                              {(i.status === "pendente" || i.status === "atrasado") ? (
                                <Checkbox
                                  checked={selectedIds.has(i.id)}
                                  onCheckedChange={() => toggleSelect(i.id)}
                                  disabled={!canSelect(i)}
                                />
                              ) : (
                                <span className="block w-4" />
                              )}
                            </TableCell>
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
                            <TableCell>{renderInstallmentActions(i)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards inside dialog */}
              <div className="space-y-3 md:hidden">
                {detailInstallments.map((i) => {
                  const ps = paymentStatusMap[i.status as PaymentStatus];
                  
                  const isOverdue = i.status === "atrasado";
                  return (
                    <Card key={i.id} className={isOverdue && !selectedIds.has(i.id) ? "border-destructive/30 bg-destructive/5" : selectedIds.has(i.id) ? "border-accent bg-accent/5" : ""}>
                      <CardContent className="p-4 space-y-2">
                        <div className="flex justify-between items-start">
                          <div className="flex items-start gap-2">
                            {(i.status === "pendente" || i.status === "atrasado") && (
                              <Checkbox
                                checked={selectedIds.has(i.id)}
                                onCheckedChange={() => toggleSelect(i.id)}
                                className="mt-0.5"
                                disabled={!canSelect(i)}
                              />
                            )}
                            <p className="font-medium text-foreground">Parcela {i.installment_number}</p>
                          </div>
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
                        {i.paid_at && (
                          <div className="flex justify-between">
                            <span className="text-sm text-muted-foreground">Pago em</span>
                            <span className="text-sm">{formatDate(i.paid_at)}</span>
                          </div>
                        )}
                        <div className="mt-2">{renderInstallmentActions(i)}</div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Payment Dialog */}
      <Dialog open={!!confirmInstallment} onOpenChange={() => setConfirmInstallment(null)}>
        <DialogContent className="max-w-lg w-full">
          <DialogHeader>
            <DialogTitle>Confirmar Pagamento Manual</DialogTitle>
            <DialogDescription>
              Parcela {confirmInstallment?.installment_number} — {confirmInstallment?.profiles?.full_name ?? "Aluno"} — {confirmInstallment ? formatCurrency(Number(confirmInstallment.amount)) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Forma de Pagamento</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.entries(paymentMethodMap) as [PaymentMethod, string][]).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Data do Pagamento</Label>
              <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Observações (opcional)</Label>
              <Textarea value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} placeholder="Ex: Pagamento recebido na secretaria..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmInstallment(null)}>Cancelar</Button>
            <Button onClick={handlePayClick} disabled={markPaidMutation.isPending}>
              {markPaidMutation.isPending ? "Registrando..." : "Confirmar Pagamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pay Confirmation AlertDialog */}
      <AlertDialog open={payConfirmOpen} onOpenChange={setPayConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar pagamento</AlertDialogTitle>
            <AlertDialogDescription>
              Você está confirmando pagamento de <strong>{confirmInstallment?.profiles?.full_name ?? "Aluno"}</strong>, parcela #{confirmInstallment?.installment_number} no valor de {confirmInstallment ? formatCurrency(Number(confirmInstallment.amount)) : ""}. Deseja confirmar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handlePayConfirm}>Confirmar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Receipt Review Dialog */}
      <Dialog open={!!reviewReceipt} onOpenChange={() => setReviewReceipt(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Revisar Comprovante</DialogTitle>
            <DialogDescription>
              {reviewReceipt?.profiles?.full_name ?? "Aluno"} — Enviado em {reviewReceipt ? formatDate(reviewReceipt.created_at) : ""}
            </DialogDescription>
          </DialogHeader>
          {reviewReceipt && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Método informado</p>
                  <p className="font-medium">{reviewReceipt.payment_method || "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Data informada</p>
                  <p className="font-medium">{reviewReceipt.payment_date ? formatDate(reviewReceipt.payment_date) : "—"}</p>
                </div>
              </div>
              <Button variant="outline" className="w-full" onClick={() => handleViewFile(reviewReceipt.file_path)}>
                <Eye className="mr-2 h-4 w-4" /> Visualizar Comprovante
              </Button>
              <div className="space-y-2">
                <Label>Motivo da rejeição (se aplicável)</Label>
                <Textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Informe o motivo caso rejeite o comprovante..."
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button
              variant="destructive"
              onClick={() => reviewReceipt && rejectReceiptMutation.mutate({ receiptId: reviewReceipt.id, reason: rejectionReason })}
              disabled={rejectReceiptMutation.isPending || !rejectionReason.trim()}
            >
              <XCircle className="mr-1 h-4 w-4" />
              {rejectReceiptMutation.isPending ? "Rejeitando..." : "Rejeitar"}
            </Button>
            <Button onClick={handleApproveClick} disabled={approveReceiptMutation.isPending}>
              <CheckCircle className="mr-1 h-4 w-4" />
              {approveReceiptMutation.isPending ? "Aprovando..." : "Aprovar Pagamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve Confirmation AlertDialog */}
      <AlertDialog open={approveConfirmOpen} onOpenChange={setApproveConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar aprovação</AlertDialogTitle>
            <AlertDialogDescription>
              Você está confirmando pagamento de <strong>{reviewReceipt?.profiles?.full_name ?? "Aluno"}</strong>. Deseja confirmar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleApproveConfirm}>Confirmar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Revert Reason Dialog */}
      <Dialog open={!!revertInstallment} onOpenChange={() => { setRevertInstallment(null); setRevertReason(""); }}>
        <DialogContent className="max-w-lg w-full">
          <DialogHeader>
            <DialogTitle>Reverter Pagamento</DialogTitle>
            <DialogDescription>
              Parcela {revertInstallment?.installment_number} — {revertInstallment?.profiles?.full_name ?? "Aluno"} — {revertInstallment ? formatCurrency(Number(revertInstallment.amount)) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Motivo da reversão *</Label>
              <Textarea
                value={revertReason}
                onChange={(e) => setRevertReason(e.target.value)}
                placeholder="Ex: Pagamento registrado no aluno errado..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRevertInstallment(null); setRevertReason(""); }}>Cancelar</Button>
            <Button variant="destructive" onClick={handleRevertClick} disabled={!revertReason.trim() || revertPaymentMutation.isPending}>
              <Undo2 className="mr-1 h-4 w-4" />
              {revertPaymentMutation.isPending ? "Revertendo..." : "Reverter Pagamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revert Confirmation AlertDialog */}
      <AlertDialog open={revertConfirmOpen} onOpenChange={setRevertConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar reversão</AlertDialogTitle>
            <AlertDialogDescription>
              Você está revertendo o pagamento da parcela <strong>#{revertInstallment?.installment_number}</strong> de <strong>{revertInstallment?.profiles?.full_name ?? "Aluno"}</strong>. Essa ação irá desfazer o pagamento. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevertConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Confirmar Reversão</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Payment Dialog */}
      <BulkPaymentDialog
        open={bulkDialogOpen}
        onOpenChange={(open) => {
          setBulkDialogOpen(open);
          if (!open) setSelectedIds(new Set());
        }}
        selectedInstallments={selectedInstallments}
      />
    </div>
  );
}
