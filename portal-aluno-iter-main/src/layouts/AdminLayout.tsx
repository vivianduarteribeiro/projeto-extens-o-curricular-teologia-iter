import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AdminSidebar } from "@/components/AdminSidebar";
import { useAuth } from "@/hooks/useAuth";
import { useAdminNotifications } from "@/hooks/useAdminNotifications";
import { Bell, FileText, GraduationCap, DollarSign, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const notifIconMap: Record<string, React.ElementType> = {
  new_application: FileText,
  new_enrollment: GraduationCap,
  payment_received: DollarSign,
  payment_receipt: Receipt,
};

const notifRouteMap: Record<string, string> = {
  new_application: "/admin/applications",
  new_enrollment: "/admin/enrollments",
  payment_received: "/admin/financial/installments",
  payment_receipt: "/admin/financial/installments",
};

export default function AdminLayout() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { notifications, unreadCount, markRead, markAllRead, requestPermission } = useAdminNotifications();

  // Request browser notification permission on first admin visit
  useEffect(() => {
    requestPermission();
  }, [requestPermission]);

  const recentNotifications = notifications.slice(0, 8);

  const handleNotificationClick = (notif: typeof notifications[0]) => {
    if (!notif.read) markRead(notif.id);
    const route = notifRouteMap[notif.type];
    if (route) navigate(route);
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AdminSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between border-b bg-background px-4">
            <SidebarTrigger className="ml-1" />
            <div className="flex items-center gap-3">
              {/* Notification Bell */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative">
                    <Bell className="h-5 w-5" />
                    {unreadCount > 0 && (
                      <Badge
                        variant="destructive"
                        className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 text-[10px] flex items-center justify-center rounded-full"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </Badge>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 max-h-[420px] overflow-y-auto">
                  <DropdownMenuLabel className="flex items-center justify-between">
                    <span>Notificações</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={(e) => { e.preventDefault(); markAllRead(); }}
                        className="text-xs text-primary hover:underline font-normal"
                      >
                        Marcar todas como lidas
                      </button>
                    )}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {recentNotifications.length === 0 ? (
                    <div className="py-6 text-center text-sm text-muted-foreground">
                      Nenhuma notificação
                    </div>
                  ) : (
                    recentNotifications.map((notif) => {
                      const Icon = notifIconMap[notif.type] || Bell;
                      return (
                        <DropdownMenuItem
                          key={notif.id}
                          onClick={() => handleNotificationClick(notif)}
                          className={`flex items-start gap-3 p-3 cursor-pointer ${!notif.read ? "bg-primary/5" : ""}`}
                        >
                          <div className={`mt-0.5 rounded-full p-1.5 ${!notif.read ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm leading-tight ${!notif.read ? "font-semibold" : ""}`}>
                              {notif.title}
                            </p>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              {notif.message}
                            </p>
                            <p className="text-[11px] text-muted-foreground/70 mt-1">
                              {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true, locale: ptBR })}
                            </p>
                          </div>
                          {!notif.read && (
                            <div className="h-2 w-2 rounded-full bg-primary mt-1.5 shrink-0" />
                          )}
                        </DropdownMenuItem>
                      );
                    })
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <span className="text-sm text-muted-foreground">
                {profile?.full_name || "Admin"}
              </span>
            </div>
          </header>
          <main className="flex-1 p-4 md:p-6 bg-muted/30 overflow-x-hidden">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
