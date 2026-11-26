import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useRole, AppRole } from "@/hooks/useRole";

interface AdminRouteProps {
  children: React.ReactNode;
  allowedRoles?: AppRole[];
}

export default function AdminRoute({ children, allowedRoles = ["admin", "coordinator", "finance"] }: AdminRouteProps) {
  const { user, loading: authLoading } = useAuth();
  const { hasAnyRole, isLoading: roleLoading } = useRole();

  if (authLoading || roleLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!hasAnyRole(...allowedRoles)) return <Navigate to="/aluno/dashboard" replace />;

  return <>{children}</>;
}
