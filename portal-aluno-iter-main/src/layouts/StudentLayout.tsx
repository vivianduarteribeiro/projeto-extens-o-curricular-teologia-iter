import { Outlet, useNavigate } from "react-router-dom";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { StudentSidebar } from "@/components/StudentSidebar";
import { Bell, LogOut, UserCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useEnrollments } from "@/hooks/useFinancialData";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function StudentLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { data: enrollments = [] } = useEnrollments();
  const { announcements, unreadCount, markAllAsRead } = useAnnouncements();

  // Dynamic status badge
  const hasActive = enrollments.some((e) => e.status === "ativa");
  const hasPending = enrollments.some((e) => e.status === "pendente_pagamento");

  const statusBadge = hasActive
    ? { label: "Matriculado", className: "border-success text-success" }
    : hasPending
      ? { label: "Pendente Pagamento", className: "border-warning text-warning" }
      : null;

  const initials = profile?.full_name
    ? profile.full_name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "A";

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <StudentSidebar />
        <div className="flex-1 flex flex-col">
          {/* Topbar */}
          <header className="h-14 flex items-center justify-between border-b bg-background px-4">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <div className="flex items-center gap-4">
              {/* Notifications */}
              <DropdownMenu onOpenChange={(open) => {
                if (open && unreadCount > 0) markAllAsRead();
              }}>
                <DropdownMenuTrigger asChild>
                  <button className="relative text-muted-foreground hover:text-foreground">
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                  <DropdownMenuLabel>Avisos ({announcements.length})</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {announcements.length === 0 ? (
                    <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                      Nenhum aviso no momento
                    </div>
                  ) : (
                    announcements.map((a) => (
                      <DropdownMenuItem key={a.id} className="flex flex-col items-start gap-1 cursor-default">
                        <span className="font-medium text-sm">{a.title}</span>
                        <span className="text-xs text-muted-foreground line-clamp-2">{a.content}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {format(new Date(a.created_at), "dd MMM yyyy", { locale: ptBR })}
                        </span>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Status Badge */}
              {statusBadge && (
                <Badge variant="outline" className={`${statusBadge.className} text-[10px] font-medium hidden sm:inline-flex`}>
                  {statusBadge.label}
                </Badge>
              )}

              {/* Name + RA (desktop) */}
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-sm font-medium text-foreground leading-tight">
                  {profile?.full_name || "Aluno"}
                </span>
                {profile?.ra && (
                  <span className="text-[10px] text-muted-foreground leading-tight">
                    RA: {profile.ra}
                  </span>
                )}
              </div>

              {/* Avatar / Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex flex-col items-center gap-0.5 focus:outline-none">
                    <Avatar className="h-8 w-8 cursor-pointer">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    {/* RA on mobile - below avatar */}
                    {profile?.ra && (
                      <span className="text-[9px] text-muted-foreground leading-tight sm:hidden">
                        RA: {profile.ra}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium">{profile?.full_name || "Aluno"}</span>
                      {profile?.ra && (
                        <span className="text-xs text-muted-foreground">RA: {profile.ra}</span>
                      )}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/aluno/perfil")} className="cursor-pointer">
                    <UserCircle className="mr-2 h-4 w-4" />
                    Meu Perfil
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive focus:text-destructive">
                    <LogOut className="mr-2 h-4 w-4" />
                    Sair
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Content */}
          <main className="flex-1 p-4 md:p-6 bg-secondary/30 overflow-x-hidden">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
