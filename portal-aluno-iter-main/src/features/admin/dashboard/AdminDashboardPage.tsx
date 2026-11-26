import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Lock, XCircle, DollarSign, Clock, AlertTriangle, Bell, FileText, GraduationCap, Receipt } from "lucide-react";
import { useAdminNotifications } from "@/hooks/useAdminNotifications";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface DashboardStats {
  activeEnrollments: number;
  lockedEnrollments: number;
  canceledEnrollments: number;
  totalRevenue: number;
  pendingRevenue: number;
  overdueInstallments: number;
}

function useDashboardStats() {
  return useQuery({
    queryKey: ["admin-dashboard-stats"],
    queryFn: async (): Promise<DashboardStats> => {
      const [enrollments, paidInstallments, pendingInstallments, overdueInstallments] =
        await Promise.all([
          supabase.from("enrollments").select("status"),
          supabase.from("installments").select("amount").eq("status", "pago"),
          supabase.from("installments").select("amount").eq("status", "pendente"),
          supabase.from("installments").select("id").eq("status", "atrasado"),
        ]);

      const statuses = enrollments.data ?? [];
      const paid = paidInstallments.data ?? [];
      const pending = pendingInstallments.data ?? [];

      return {
        activeEnrollments: statuses.filter((e) => e.status === "ativa").length,
        lockedEnrollments: statuses.filter((e) => e.status === "trancada").length,
        canceledEnrollments: statuses.filter((e) => e.status === "cancelada").length,
        totalRevenue: paid.reduce((sum, i) => sum + Number(i.amount), 0),
        pendingRevenue: pending.reduce((sum, i) => sum + Number(i.amount), 0),
        overdueInstallments: overdueInstallments.data?.length ?? 0,
      };
    },
  });
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const notifIconMap: Record<string, React.ElementType> = {
  new_application: FileText,
  new_enrollment: GraduationCap,
  payment_received: DollarSign,
  payment_receipt: Receipt,
};

export default function AdminDashboardPage() {
  const { data: stats, isLoading } = useDashboardStats();
  const { notifications } = useAdminNotifications();

  const recentNotifications = notifications.slice(0, 5);

  const cards = [
    { label: "Matrículas Ativas", value: stats?.activeEnrollments ?? 0, icon: Users, color: "text-emerald-600" },
    { label: "Trancadas", value: stats?.lockedEnrollments ?? 0, icon: Lock, color: "text-amber-600" },
    { label: "Canceladas", value: stats?.canceledEnrollments ?? 0, icon: XCircle, color: "text-destructive" },
    { label: "Receita Recebida", value: formatCurrency(stats?.totalRevenue ?? 0), icon: DollarSign, color: "text-emerald-600" },
    { label: "Receita Pendente", value: formatCurrency(stats?.pendingRevenue ?? 0), icon: Clock, color: "text-amber-600" },
    { label: "Parcelas Atrasadas", value: stats?.overdueInstallments ?? 0, icon: AlertTriangle, color: "text-destructive" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">Dashboard Administrativo</h1>

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.label}
              </CardTitle>
              <card.icon className={`h-5 w-5 ${card.color}`} />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-8 w-24 animate-pulse rounded bg-muted" />
              ) : (
                <p className="text-2xl font-bold text-foreground">{card.value}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent Notifications Card */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-3">
          <Bell className="h-5 w-5 text-primary" />
          <CardTitle className="text-base font-semibold">Notificações Recentes</CardTitle>
        </CardHeader>
        <CardContent>
          {recentNotifications.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Nenhuma notificação recente
            </p>
          ) : (
            <div className="space-y-3">
              {recentNotifications.map((notif) => {
                const Icon = notifIconMap[notif.type] || Bell;
                return (
                  <div
                    key={notif.id}
                    className={`flex items-start gap-3 p-2 rounded-md ${!notif.read ? "bg-primary/5" : ""}`}
                  >
                    <div className={`mt-0.5 rounded-full p-1.5 ${!notif.read ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${!notif.read ? "font-semibold" : ""}`}>
                        {notif.title}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {notif.message}
                      </p>
                    </div>
                    <span className="text-[11px] text-muted-foreground/70 whitespace-nowrap shrink-0">
                      {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true, locale: ptBR })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
