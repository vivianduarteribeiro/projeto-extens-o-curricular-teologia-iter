import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, Download } from "lucide-react";
import { paymentMethodMap, type PaymentMethod } from "@/types/enrollment";
import { exportToCsv } from "@/lib/exportCsv";
import { usePagination } from "@/hooks/usePagination";
import { TablePagination } from "@/components/TablePagination";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const formatDate = (d: string) => new Date(d).toLocaleDateString("pt-BR");

interface PaymentRow {
  id: string;
  installment_id: string;
  user_id: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  paid_by: string;
  notes: string | null;
  created_at: string;
  installments: {
    installment_number: number;
    enrollments: { course_name: string } | null;
  } | null;
  profiles: { full_name: string } | null;
  paid_by_profile: { full_name: string } | null;
}

export default function PaymentHistoryPage() {
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ["admin-payment-history"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payments")
        .select(`
          *,
          installments!inner(installment_number, enrollments!inner(course_name)),
          profiles!payments_user_id_fkey(full_name),
          paid_by_profile:profiles!payments_paid_by_fkey(full_name)
        `)
        .order("payment_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as PaymentRow[];
    },
  });

  const allFiltered = payments.filter((p) => {
    const matchesMethod = methodFilter === "all" || p.payment_method === methodFilter;
    const term = search.toLowerCase();
    const matchesSearch =
      !term ||
      p.profiles?.full_name?.toLowerCase().includes(term) ||
      p.installments?.enrollments?.course_name?.toLowerCase().includes(term);
    return matchesMethod && matchesSearch;
  });

  const pagination = usePagination(allFiltered);
  const filtered = pagination.paginatedItems;

  const totalAmount = allFiltered.reduce((s, p) => s + Number(p.amount), 0);

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-bold text-foreground">Histórico de Pagamentos</h1>

      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">Total Filtrado</p>
          <p className="text-2xl font-bold text-success">{formatCurrency(totalAmount)}</p>
          <p className="text-xs text-muted-foreground">{allFiltered.length} registro(s)</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg">Pagamentos</CardTitle>
              <Button size="sm" variant="outline" onClick={() => {
                const headers = ["Aluno", "Curso", "Parcela", "Valor", "Forma", "Data Pgto", "Registrado por", "Obs."];
                const rows = allFiltered.map(p => [
                  p.profiles?.full_name ?? "",
                  p.installments?.enrollments?.course_name ?? "",
                  String(p.installments?.installment_number ?? ""),
                  String(p.amount),
                  paymentMethodMap[p.payment_method as PaymentMethod] ?? p.payment_method,
                  formatDate(p.payment_date),
                  p.paid_by_profile?.full_name ?? "",
                  p.notes ?? "",
                ]);
                exportToCsv("pagamentos.csv", headers, rows);
              }}>
                <Download className="mr-1 h-3 w-3" /> CSV
              </Button>
            </div>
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
              <Select value={methodFilter} onValueChange={setMethodFilter}>
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Forma" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {(Object.entries(paymentMethodMap) as [PaymentMethod, string][]).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {allFiltered.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum pagamento encontrado.</p>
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
                        <TableHead>Parcela</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Forma</TableHead>
                        <TableHead>Data Pgto</TableHead>
                        <TableHead>Registrado por</TableHead>
                        <TableHead>Obs.</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">{p.profiles?.full_name ?? "—"}</TableCell>
                          <TableCell>{p.installments?.enrollments?.course_name ?? "—"}</TableCell>
                          <TableCell>{p.installments?.installment_number ?? "—"}</TableCell>
                          <TableCell>{formatCurrency(Number(p.amount))}</TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {paymentMethodMap[p.payment_method as PaymentMethod] ?? p.payment_method}
                            </Badge>
                          </TableCell>
                          <TableCell>{formatDate(p.payment_date)}</TableCell>
                          <TableCell>{p.paid_by_profile?.full_name ?? "—"}</TableCell>
                          <TableCell className="max-w-[200px] truncate text-muted-foreground text-xs">{p.notes ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {filtered.map((p) => (
                  <Card key={p.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-start">
                        <span className="font-medium text-foreground">{p.profiles?.full_name ?? "—"}</span>
                        <Badge variant="outline">
                          {paymentMethodMap[p.payment_method as PaymentMethod] ?? p.payment_method}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Curso</span>
                        <span className="text-sm">{p.installments?.enrollments?.course_name ?? "—"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Parcela</span>
                        <span className="text-sm">{p.installments?.installment_number ?? "—"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Valor</span>
                        <span className="text-sm font-medium">{formatCurrency(Number(p.amount))}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Data</span>
                        <span className="text-sm">{formatDate(p.payment_date)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Por</span>
                        <span className="text-sm">{p.paid_by_profile?.full_name ?? "—"}</span>
                      </div>
                      {p.notes && (
                        <p className="text-xs text-muted-foreground">{p.notes}</p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>

              <TablePagination {...pagination} onPageChange={pagination.setCurrentPage} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
