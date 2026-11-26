import { useEffect } from "react";
import {
  LayoutDashboard,
  GraduationCap,
  BookOpen,
  Users,
  ClipboardList,
  FileCheck,
  DollarSign,
  TrendingUp,
  BarChart3,
  Shield,
  LogOut,
  Megaphone,
  FileText,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const mainItems = [
  { title: "Dashboard", url: "/admin/dashboard", icon: LayoutDashboard },
  { title: "Matrículas", url: "/admin/enrollments", icon: FileCheck },
  { title: "Pré-Matrículas", url: "/admin/applications", icon: ClipboardList },
];

const academicItems = [
  { title: "Cursos", url: "/admin/courses", icon: GraduationCap },
  { title: "Grade Curricular", url: "/admin/course-disciplines", icon: BookOpen },
  { title: "Disciplinas", url: "/admin/disciplines", icon: BookOpen },
  { title: "Professores", url: "/admin/teachers", icon: Users },
  { title: "Prof. ↔ Disciplinas", url: "/admin/teacher-disciplines", icon: Users },
  { title: "Progresso", url: "/admin/progress", icon: TrendingUp },
];

const financialItems = [
  { title: "Parcelas", url: "/admin/financial/installments", icon: DollarSign },
  { title: "Pagamentos", url: "/admin/financial/payments", icon: DollarSign },
  { title: "Relatórios", url: "/admin/financial/reports", icon: BarChart3 },
];

const systemItems = [
  { title: "Usuários", url: "/admin/users", icon: Shield },
  { title: "Avisos", url: "/admin/announcements", icon: Megaphone },
  { title: "Documentos", url: "/admin/documents", icon: FileText },
];

export function AdminSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [location.pathname, isMobile, setOpenMobile]);

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  const renderGroup = (label: string, items: typeof mainItems) => (
    <SidebarGroup className="py-1 px-2">
      {!collapsed && <SidebarGroupLabel className="py-1">{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton asChild size="sm">
                <NavLink
                  to={item.url}
                  className="hover:bg-sidebar-accent/50"
                  activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                >
                  <item.icon className="mr-2 h-4 w-4" />
                  {!collapsed && <span>{item.title}</span>}
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="p-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-6 w-6 text-sidebar-primary" />
          {!collapsed && (
            <span className="font-bold text-lg text-sidebar-foreground">ITER Admin</span>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="scrollbar-thin-hover">
        {renderGroup("Principal", mainItems)}
        {renderGroup("Acadêmico", academicItems)}
        {renderGroup("Financeiro", financialItems)}
        {renderGroup("Sistema", systemItems)}
      </SidebarContent>

      <SidebarFooter className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleLogout} className="text-sidebar-foreground/70 hover:text-sidebar-foreground">
              <LogOut className="mr-2 h-4 w-4" />
              {!collapsed && <span>Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
