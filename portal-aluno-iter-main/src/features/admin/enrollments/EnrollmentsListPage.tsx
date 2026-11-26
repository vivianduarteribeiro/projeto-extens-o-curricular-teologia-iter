import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, Eye, Download } from "lucide-react";
import { enrollmentStatusMap, type EnrollmentStatus } from "@/types/enrollment";
import { exportToCsv } from "@/lib/exportCsv";
import { usePagination } from "@/hooks/usePagination";
import { TablePagination } from "@/components/TablePagination";

interface EnrollmentRow {
  id: string;
  user_id: string;
  course_name: string;
  enrollment_date: string;
  status: string;
  total_installments: number;
  installment_value: number;
  created_at: string;
  profiles: { full_name: string; email: string } | null;
}

export default function EnrollmentsListPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: enrollments = [], isLoading } = useQuery({
    queryKey: ["admin-enrollments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("*, profiles!enrollments_user_id_fkey(full_name, email)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as EnrollmentRow[];
    },
  });

  const allFiltered = enrollments.filter((e) => {
    const matchesStatus = statusFilter === "all" || e.status === statusFilter;
    const term = search.toLowerCase();
    const matchesSearch =
      !term ||
      e.course_name.toLowerCase().includes(term) ||
      e.profiles?.full_name?.toLowerCase().includes(term) ||
      e.profiles?.email?.toLowerCase().includes(term);
    return matchesStatus && matchesSearch;
  });

  const pagination = usePagination(allFiltered);
  const filtered = pagination.paginatedItems;

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR");

  const formatCurrency = (v: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold text-foreground">Matrículas</h1>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg">Lista de Matrículas</CardTitle>
              <Button size="sm" variant="outline" onClick={() => {
                const headers = ["Aluno", "E-mail", "Curso", "Data", "Parcelas", "Valor", "Status"];
                const rows = allFiltered.map(e => [
                  e.profiles?.full_name ?? "", e.profiles?.email ?? "", e.course_name,
                  new Date(e.enrollment_date).toLocaleDateString("pt-BR"),
                  String(e.total_installments), String(e.installment_value), e.status,
                ]);
                exportToCsv("matriculas.csv", headers, rows);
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
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="ativa">Ativa</SelectItem>
                  <SelectItem value="trancada">Trancada</SelectItem>
                  <SelectItem value="cancelada">Cancelada</SelectItem>
                  <SelectItem value="concluida">Concluída</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {allFiltered.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhuma matrícula encontrada.</p>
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
                        <TableHead>Parcelas</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-12" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((e) => {
                        const status = enrollmentStatusMap[e.status as EnrollmentStatus];
                        return (
                          <TableRow key={e.id}>
                            <TableCell>
                              <div>
                                <p className="font-medium">{e.profiles?.full_name ?? "—"}</p>
                                <p className="text-xs text-muted-foreground">{e.profiles?.email}</p>
                              </div>
                            </TableCell>
                            <TableCell>{e.course_name}</TableCell>
                            <TableCell>{formatDate(e.enrollment_date)}</TableCell>
                            <TableCell>{e.total_installments}x</TableCell>
                            <TableCell>{formatCurrency(e.installment_value)}</TableCell>
                            <TableCell>
                              {status ? (
                                <Badge variant="outline" className={status.className}>{status.label}</Badge>
                              ) : (
                                <Badge variant="outline">{e.status}</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <Button size="icon" variant="ghost" onClick={() => navigate(`/admin/enrollments/${e.id}`)}>
                                <Eye className="h-4 w-4" />
                              </Button>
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
                {filtered.map((e) => {
                  const status = enrollmentStatusMap[e.status as EnrollmentStatus];
                  return (
                    <Card key={e.id}>
                      <CardContent className="p-4 space-y-2">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-foreground">{e.profiles?.full_name ?? "—"}</p>
                            <p className="text-xs text-muted-foreground">{e.profiles?.email}</p>
                          </div>
                          {status ? (
                            <Badge variant="outline" className={status.className}>{status.label}</Badge>
                          ) : (
                            <Badge variant="outline">{e.status}</Badge>
                          )}
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Curso</span>
                          <span className="text-sm font-medium">{e.course_name}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Data</span>
                          <span className="text-sm">{formatDate(e.enrollment_date)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Parcelas</span>
                          <span className="text-sm">{e.total_installments}x {formatCurrency(e.installment_value)}</span>
                        </div>
                        <Button size="sm" variant="outline" className="w-full mt-2" onClick={() => navigate(`/admin/enrollments/${e.id}`)}>
                          <Eye className="h-3.5 w-3.5 mr-1" /> Ver Detalhes
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <TablePagination {...pagination} onPageChange={pagination.setCurrentPage} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
