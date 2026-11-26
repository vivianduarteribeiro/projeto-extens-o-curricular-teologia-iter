import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { paymentMethodMap, type PaymentMethod } from "@/types/enrollment";
import { CheckCircle } from "lucide-react";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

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
  profiles: { full_name: string } | null;
}

interface BulkPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedInstallments: InstallmentRow[];
}

export default function BulkPaymentDialog({ open, onOpenChange, selectedInstallments }: BulkPaymentDialogProps) {
  const queryClient = useQueryClient();
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PIX");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [paymentNotes, setPaymentNotes] = useState("");

  const totalOriginal = selectedInstallments.reduce((s, i) => s + Number(i.amount), 0);
  const totalWithDiscount = totalOriginal * (1 - discountPercent / 100);
  const totalSaved = totalOriginal - totalWithDiscount;

  const bulkPayMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("confirm_bulk_payment", {
        p_installment_ids: selectedInstallments.map((i) => i.id),
        p_discount_percent: discountPercent,
        p_payment_method: paymentMethod,
        p_payment_date: paymentDate,
        p_notes: paymentNotes || null,
        p_admin_id: (await supabase.auth.getUser()).data.user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(
        `${selectedInstallments.length} parcela(s) paga(s) com sucesso${discountPercent > 0 ? ` (${discountPercent}% de desconto)` : ""}.`
      );
      queryClient.invalidateQueries({ queryKey: ["admin-installments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-pending-receipts"] });
      onOpenChange(false);
      resetForm();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao processar pagamento em lote."),
  });

  const resetForm = () => {
    setDiscountPercent(0);
    setPaymentMethod("PIX");
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setPaymentNotes("");
  };

  const studentName = selectedInstallments[0]?.profiles?.full_name ?? "Aluno";
  const courseName = selectedInstallments[0]?.enrollments?.course_name ?? "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-full">
        <DialogHeader>
          <DialogTitle>Pagamento em Lote com Desconto</DialogTitle>
          <DialogDescription>
            {studentName}{courseName ? ` — ${courseName}` : ""} — {selectedInstallments.length} parcela(s) selecionada(s)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Summary */}
          <div className="rounded-lg border bg-muted/50 p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Parcelas selecionadas</span>
              <span className="font-medium">
                {selectedInstallments.map((i) => `#${i.installment_number}`).join(", ")}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Valor original total</span>
              <span className="font-medium">{formatCurrency(totalOriginal)}</span>
            </div>
            {discountPercent > 0 && (
              <>
                <div className="flex justify-between text-sm text-destructive">
                  <span>Desconto ({discountPercent}%)</span>
                  <span>- {formatCurrency(totalSaved)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold border-t pt-2">
                  <span>Valor com desconto</span>
                  <span className="text-primary">{formatCurrency(totalWithDiscount)}</span>
                </div>
              </>
            )}
          </div>

          {/* Discount slider */}
          <div className="space-y-3">
            <Label>Desconto: {discountPercent}%</Label>
            <Slider
              value={[discountPercent]}
              onValueChange={([v]) => setDiscountPercent(v)}
              min={0}
              max={50}
              step={1}
              className="w-full"
            />
            <div className="flex gap-2">
              {[0, 5, 10, 15, 20].map((v) => (
                <Button
                  key={v}
                  size="sm"
                  variant={discountPercent === v ? "default" : "outline"}
                  onClick={() => setDiscountPercent(v)}
                  className="text-xs"
                >
                  {v}%
                </Button>
              ))}
            </div>
          </div>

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
            <Textarea value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} placeholder="Ex: Pagamento antecipado com desconto..." />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button
            onClick={() => bulkPayMutation.mutate()}
            disabled={bulkPayMutation.isPending || selectedInstallments.length === 0}
          >
            <CheckCircle className="mr-1 h-4 w-4" />
            {bulkPayMutation.isPending
              ? "Processando..."
              : `Confirmar ${formatCurrency(totalWithDiscount)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
