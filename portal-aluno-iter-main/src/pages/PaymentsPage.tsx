import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useFinancialSummary, type Installment } from "@/hooks/useFinancialData";
import { useAuth } from "@/hooks/useAuth";
import { paymentStatusMap, type PaymentStatus } from "@/types/enrollment";
import { toast } from "sonner";
import { Copy, Upload, CheckCircle, XCircle, Clock } from "lucide-react";

const formatCurrency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatDate = (dateStr: string) => {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("pt-BR");
};

type ReceiptStatus = "pending_review" | "approved" | "rejected";

interface Receipt {
  id: string;
  installment_id: string;
  status: ReceiptStatus;
  rejection_reason: string | null;
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "application/pdf"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const PaymentsPage = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { installments, totalPaid, totalPending, totalOverdue, isLoading } = useFinancialSummary();

  const [selectedInstallment, setSelectedInstallment] = useState<Installment | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>("PIX");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Group installments by course
  const groupedByCourse = useMemo(() => {
    const map = new Map<string, { courseName: string; installments: Installment[] }>();
    for (const inst of installments) {
      const key = inst.enrollment_id;
      if (!map.has(key)) {
        map.set(key, { courseName: inst.course_name || "Curso", installments: [] });
      }
      map.get(key)!.installments.push(inst);
    }
    return Array.from(map.values()).filter((g) => g.installments.length > 0);
  }, [installments]);

  // Fetch receipts for all installments
  const { data: receipts = [] } = useQuery({
    queryKey: ["student-receipts", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_receipts")
        .select("id, installment_id, status, rejection_reason")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []) as Receipt[];
    },
    enabled: !!user,
  });

  const receiptMap = new Map(receipts.map((r) => [r.installment_id, r]));

  const isInstallmentPayable = (inst: Installment, receipt: Receipt | undefined) => {
    if (inst.status === "pago") return false;
    if (receipt && receipt.status !== "rejected") return false;
    return true;
  };

  const hasUnpaidPrevious = (inst: Installment, allInGroup: Installment[]) => {
    const firstUnpaid = allInGroup.find(
      (i) =>
        i.installment_number < inst.installment_number &&
        !["pago", "cancelado", "suspenso"].includes(i.status)
    );
    return firstUnpaid || null;
  };

  const handleBlockedClick = (inst: Installment, blocker: Installment) => {
    toast.error(
      `Para pagar a parcela ${inst.installment_number}, pague primeiro a parcela ${blocker.installment_number}, ou entre em contato com a diretoria para pagar a parcela de sua escolha.`
    );
  };

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file || !selectedInstallment || !user) throw new Error("Dados incompletos");
      if (selectedInstallment.status === "pago") throw new Error("Parcela já está paga.");
      if (!ACCEPTED_TYPES.includes(file.type)) throw new Error("Formato inválido. Use JPG, PNG ou PDF.");
      if (file.size > MAX_FILE_SIZE) throw new Error("Arquivo maior que 5MB.");

      const receiptId = crypto.randomUUID();
      const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
      const filePath = `receipts/${user.id}/${selectedInstallment.id}/${receiptId}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("documents")
        .upload(filePath, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const existing = receiptMap.get(selectedInstallment.id);
      if (existing && existing.status === "rejected") {
        await supabase.from("payment_receipts").delete().eq("id", existing.id);
      }

      const { error: insertError } = await supabase.from("payment_receipts").insert({
        id: receiptId,
        installment_id: selectedInstallment.id,
        user_id: user.id,
        file_path: filePath,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        status: "pending_review",
      });
      if (insertError) throw insertError;
    },
    onSuccess: () => {
      toast.success("Comprovante enviado com sucesso! Aguarde a análise da secretaria.");
      queryClient.invalidateQueries({ queryKey: ["student-receipts"] });
      setSelectedInstallment(null);
      setFile(null);
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao enviar comprovante."),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (f && !ACCEPTED_TYPES.includes(f.type)) {
      toast.error("Formato inválido. Use JPG, PNG ou PDF.");
      return;
    }
    if (f && f.size > MAX_FILE_SIZE) {
      toast.error("Arquivo maior que 5MB.");
      return;
    }
    setFile(f);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copiado!");
  };

  const openModal = (inst: Installment) => {
    setPaymentMethod("PIX");
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setFile(null);
    setSelectedInstallment(inst);
  };

  const getReceiptBadge = (receipt: Receipt | undefined) => {
    if (!receipt) return null;
    if (receipt.status === "pending_review") {
      return (
        <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
          <Clock className="mr-1 h-3 w-3" /> Em Análise
        </Badge>
      );
    }
    if (receipt.status === "approved") {
      return (
        <Badge variant="outline" className="bg-success/10 text-success border-success/20">
          <CheckCircle className="mr-1 h-3 w-3" /> Aprovado
        </Badge>
      );
    }
    if (receipt.status === "rejected") {
      return (
        <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">
          <XCircle className="mr-1 h-3 w-3" /> Rejeitado
        </Badge>
      );
    }
    return null;
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (installments.length === 0) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pagamentos</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Nenhuma parcela encontrada. Entre em contato com a secretaria.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Pagamentos</h1>
        <p className="text-sm text-muted-foreground mt-1">Acompanhe suas parcelas e realize pagamentos pendentes.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Pago</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-success">{formatCurrency(totalPaid)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pendente</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-warning">{formatCurrency(totalPending)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Atrasado</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-destructive">{formatCurrency(totalOverdue)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Grouped by course */}
      {groupedByCourse.map((group) => (
        <Card key={group.courseName}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{group.courseName}</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {/* Desktop table */}
            <div className="hidden md:block">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-20">Parcela</TableHead>
                      <TableHead>Vencimento</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Comprovante</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.installments.map((p) => {
                      const receipt = receiptMap.get(p.id);
                      const payable = isInstallmentPayable(p, receipt);
                      const blocker = hasUnpaidPrevious(p, group.installments);
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">{p.installment_number}</TableCell>
                          <TableCell>{formatDate(p.due_date)}</TableCell>
                          <TableCell>{formatCurrency(Number(p.amount))}</TableCell>
                          <TableCell>
                            <Badge className={paymentStatusMap[p.status as PaymentStatus]?.className}>
                              {paymentStatusMap[p.status as PaymentStatus]?.label ?? p.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{getReceiptBadge(receipt)}</TableCell>
                          <TableCell className="text-right">
                            {payable ? (
                              <Button
                                size="sm"
                                variant={blocker ? "outline" : "destructive"}
                                className="text-xs font-medium"
                                onClick={() => blocker ? handleBlockedClick(p, blocker) : openModal(p)}
                              >
                                Pagar
                              </Button>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 p-4 md:hidden">
              {group.installments.map((p) => {
                const receipt = receiptMap.get(p.id);
                const payable = isInstallmentPayable(p, receipt);
                const blocker = hasUnpaidPrevious(p, group.installments);
                return (
                  <Card key={p.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-foreground">Parcela {p.installment_number}</span>
                        <Badge className={paymentStatusMap[p.status as PaymentStatus]?.className}>
                          {paymentStatusMap[p.status as PaymentStatus]?.label ?? p.status}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Vencimento</span>
                        <span className="text-sm">{formatDate(p.due_date)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Valor</span>
                        <span className="text-sm font-medium">{formatCurrency(Number(p.amount))}</span>
                      </div>
                      {receipt && (
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Comprovante</span>
                          {getReceiptBadge(receipt)}
                        </div>
                      )}
                      {payable ? (
                        <Button
                          size="sm"
                          variant={blocker ? "outline" : "destructive"}
                          className="w-full mt-2"
                          onClick={() => blocker ? handleBlockedClick(p, blocker) : openModal(p)}
                        >
                          Efetuar Pagamento
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Payment Modal */}
      <Dialog open={!!selectedInstallment} onOpenChange={() => setSelectedInstallment(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Efetuar Pagamento</DialogTitle>
            <DialogDescription>Realize o pagamento e envie o comprovante para validação.</DialogDescription>
          </DialogHeader>

          {selectedInstallment && (
            <div className="space-y-5">
              <div className="rounded-lg border p-4 space-y-1">
                {selectedInstallment.course_name && (
                  <p className="text-xs font-semibold text-primary uppercase tracking-wider">
                    {selectedInstallment.course_name}
                  </p>
                )}
                <p className="text-sm font-medium text-muted-foreground">
                  Parcela #{selectedInstallment.installment_number}
                </p>
                <p className="text-2xl font-bold text-foreground">
                  {formatCurrency(Number(selectedInstallment.amount))}
                </p>
                <p className="text-sm text-muted-foreground">Vencimento: {formatDate(selectedInstallment.due_date)}</p>
              </div>

              {receiptMap.get(selectedInstallment.id)?.status === "rejected" && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="text-sm font-medium text-destructive">Comprovante anterior rejeitado</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {receiptMap.get(selectedInstallment.id)?.rejection_reason || "Sem motivo informado."}
                  </p>
                </div>
              )}

              <Separator />

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">Instruções de Pagamento</h3>

                <div className="rounded-lg border p-3 space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">PIX</p>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Chave: teologiabasico80@gmail.com</p>
                      <p className="text-xs text-muted-foreground">Nome: IGREJA E. RESTAURADA</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => copyToClipboard("teologiabasico80@gmail.com")}>
                      <Copy className="h-3 w-3 mr-1" /> Copiar
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border p-3 space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Transferência Bancária
                  </p>
                  <p className="text-sm">Banco: Itaú</p>
                  <p className="text-sm">8793</p>
                  <p className="text-sm">Conta: 21342-5</p>
                  <p className="text-xs text-muted-foreground">Titular: IGREJA E. RESTAURADA</p>
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-foreground">Enviar Comprovante</h3>
                <p className="text-xs text-muted-foreground">
                  Após realizar o pagamento, envie o comprovante para validação da secretaria.
                </p>

                <div className="space-y-2">
                  <Label>Forma de Pagamento</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PIX">PIX</SelectItem>
                      <SelectItem value="TRANSFERENCIA">Transferência</SelectItem>
                      <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Data do Pagamento</Label>
                  <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                </div>

                <div className="space-y-2">
                  <Label>Comprovante</Label>
                  <div
                    className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                    {file ? (
                      <p className="text-sm font-medium text-foreground">{file.name}</p>
                    ) : (
                      <>
                        <p className="text-sm text-muted-foreground">Clique para escolher arquivo</p>
                        <p className="text-xs text-muted-foreground mt-1">JPG, PNG ou PDF — máx 5MB</p>
                      </>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedInstallment(null)}>
              Cancelar
            </Button>
            <Button onClick={() => uploadMutation.mutate()} disabled={!file || uploadMutation.isPending}>
              {uploadMutation.isPending ? "Enviando..." : "Enviar Comprovante"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PaymentsPage;
