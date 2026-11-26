import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ChartContainer, ChartTooltip, ChartTooltipContent,
} from "@/components/ui/chart";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell, ResponsiveContainer,
} from "recharts";
import { DollarSign, TrendingUp, AlertTriangle, CheckCircle, Download, Users } from "lucide-react";
import { paymentMethodMap, type PaymentMethod } from "@/types/enrollment";
import { exportToCsv } from "@/lib/exportCsv";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function FinancialReportsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-financial-reports"],
    queryFn: async () => {
      const { data: installments, error: instErr } = await supabase
        .from("installments")
        .select("status, amount, due_date, paid_at, user_id, profiles!installments_user_id_fkey(full_name)");
      if (instErr) throw instErr;

      const { data: payments, error: payErr } = await supabase
        .from("payments")
        .select("amount, payment_method, payment_date");
      if (payErr) throw payErr;

      let totalReceived = 0;
      let totalPending = 0;
      let totalOverdue = 0;
      let totalSuspended = 0;
      const byMonth: Record<string, { received: number; pending: number }> = {};
      const now = new Date();
      const overdueByStudent: Record<string, { name: string; total: number; count: number }> = {};

      for (const inst of installments || []) {
        if (inst.status === "cancelado") continue;
        const month = inst.due_date.substring(0, 7);
        if (!byMonth[month]) byMonth[month] = { received: 0, pending: 0 };

        if (inst.status === "pago") {
          totalReceived += Number(inst.amount);
          byMonth[month].received += Number(inst.amount);
        } else if (inst.status === "pendente" || inst.status === "atrasado") {
          const due = new Date(inst.due_date);
          const isOverdue = due < now;
          if (isOverdue) {
            totalOverdue += Number(inst.amount);
            if (!overdueByStudent[inst.user_id]) {
              overdueByStudent[inst.user_id] = {
                name: (inst.profiles as any)?.full_name ?? "—",
                total: 0,
                count: 0,
              };
            }
            overdueByStudent[inst.user_id].total += Number(inst.amount);
            overdueByStudent[inst.user_id].count += 1;
          } else {
            totalPending += Number(inst.amount);
          }
          byMonth[month].pending += Number(inst.amount);
        } else if (inst.status === "suspenso") {
          totalSuspended += Number(inst.amount);
        }
      }

      const monthlyData = Object.entries(byMonth)
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-6)
        .map(([month, vals]) => ({
          month: new Date(month + "-01").toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }),
          received: vals.received,
          pending: vals.pending,
        }));

      const pieData = [
        { name: "Recebido", value: totalReceived, color: "hsl(var(--chart-1))" },
        { name: "Pendente", value: totalPending, color: "hsl(var(--chart-2))" },
        { name: "Atrasado", value: totalOverdue, color: "hsl(var(--chart-3))" },
        { name: "Suspenso", value: totalSuspended, color: "hsl(var(--chart-4))" },
      ].filter((d) => d.value > 0);

      const totalRealized = (payments || []).reduce((s, p) => s + Number(p.amount), 0);

      const byMethod: Record<string, number> = {};
      for (const p of payments || []) {
        const m = p.payment_method;
        byMethod[m] = (byMethod[m] || 0) + Number(p.amount);
      }
      const methodColors = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))"];
      const methodPieData = Object.entries(byMethod).map(([method, value], i) => ({
        name: paymentMethodMap[method as PaymentMethod] ?? method,
        value,
        color: methodColors[i % methodColors.length],
      }));

      const overdueStudents = Object.values(overdueByStudent)
        .sort((a, b) => b.total - a.total)
        .slice(0, 20);

      return {
        totalReceived, totalPending, totalOverdue, totalSuspended,
        totalRealized, totalPredicted: totalPending + totalOverdue,
        monthlyData, pieData, methodPieData, overdueStudents,
      };
    },
  });

  if (isLoading) return <p className="text-muted-foreground p-6">Carregando relatórios...</p>;
  if (!data) return null;

  const cards = [
    { label: "Receita Realizada", value: fmt(data.totalRealized), icon: CheckCircle, color: "text-success" },
    { label: "Receita Prevista", value: fmt(data.totalPredicted), icon: TrendingUp, color: "text-warning" },
    { label: "Atrasado", value: fmt(data.totalOverdue), icon: AlertTriangle, color: "text-destructive" },
    { label: "Suspenso", value: fmt(data.totalSuspended), icon: DollarSign, color: "text-muted-foreground" },
  ];

  const chartConfig = {
    received: { label: "Recebido", color: "hsl(var(--chart-1))" },
    pending: { label: "Pendente", color: "hsl(var(--chart-2))" },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Relatórios Financeiros</h1>
          <p className="text-muted-foreground">Visão consolidada da saúde financeira</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => {
          const headers = ["Aluno", "Parcelas em Atraso", "Total em Atraso"];
          const rows = data.overdueStudents.map(s => [s.name, String(s.count), String(s.total)]);
          exportToCsv("inadimplentes.csv", headers, rows);
        }}>
          <Download className="mr-1 h-3 w-3" /> CSV Inadimplentes
        </Button>
      </div>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-4 md:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{c.label}</p>
                  <p className="text-2xl font-bold text-foreground">{c.value}</p>
                </div>
                <c.icon className={`h-8 w-8 ${c.color}`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Receita por Mês (últimos 6 meses)</CardTitle></CardHeader>
          <CardContent>
            {data.monthlyData.length > 0 ? (
              <ChartContainer config={chartConfig} className="h-[250px] md:h-[300px] [&_.recharts-wrapper]:!aspect-auto">
                <BarChart data={data.monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} interval={0} />
                  <YAxis tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} width={45} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="received" fill="var(--color-received)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pending" fill="var(--color-pending)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            ) : (
              <p className="text-muted-foreground text-center py-12">Sem dados para exibir</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Distribuição por Status</CardTitle></CardHeader>
          <CardContent>
            {data.pieData.length > 0 ? (
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={4} dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} style={{ fontSize: 11 }}>
                      {data.pieData.map((entry, index) => (
                        <Cell key={index} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-12">Sem dados para exibir</p>
            )}
          </CardContent>
        </Card>
      </div>

      {data.methodPieData.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Receita por Forma de Pagamento</CardTitle></CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.methodPieData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={4} dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} style={{ fontSize: 11 }}>
                    {data.methodPieData.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {data.overdueStudents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-destructive" />
              Alunos Inadimplentes ({data.overdueStudents.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Desktop table */}
            <div className="hidden md:block">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Aluno</TableHead>
                      <TableHead>Parcelas em Atraso</TableHead>
                      <TableHead>Total em Atraso</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.overdueStudents.map((s, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell>{s.count}</TableCell>
                        <TableCell className="text-destructive font-medium">{fmt(s.total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {data.overdueStudents.map((s, i) => (
                <Card key={i}>
                  <CardContent className="p-4 space-y-2">
                    <span className="font-medium text-foreground">{s.name}</span>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Parcelas em atraso</span>
                      <span className="text-sm font-medium">{s.count}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Total em atraso</span>
                      <span className="text-sm font-medium text-destructive">{fmt(s.total)}</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
