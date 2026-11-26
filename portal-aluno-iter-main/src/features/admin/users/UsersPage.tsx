import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { logAdminAction } from "@/services/audit";
import { Search, Shield, UserCog } from "lucide-react";
import { Constants } from "@/integrations/supabase/types";
import { usePagination } from "@/hooks/usePagination";
import { TablePagination } from "@/components/TablePagination";

type AppRole = "admin" | "coordinator" | "finance" | "student";
const ALL_ROLES = Constants.public.Enums.app_role as readonly AppRole[];

const roleBadgeVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  admin: "destructive",
  coordinator: "default",
  finance: "secondary",
  student: "outline",
};

export default function UsersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editingUser, setEditingUser] = useState<{ userId: string; name: string } | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<AppRole[]>([]);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const { data: profiles, error: pErr } = await supabase
        .from("profiles")
        .select("user_id, full_name, email, ra")
        .order("full_name");
      if (pErr) throw pErr;

      const { data: roles, error: rErr } = await supabase
        .from("user_roles")
        .select("user_id, role");
      if (rErr) throw rErr;

      const roleMap: Record<string, AppRole[]> = {};
      for (const r of roles || []) {
        if (!roleMap[r.user_id]) roleMap[r.user_id] = [];
        roleMap[r.user_id].push(r.role as AppRole);
      }

      return (profiles || []).map((p) => ({
        userId: p.user_id,
        name: p.full_name,
        email: p.email,
        ra: p.ra as string | null,
        roles: roleMap[p.user_id] || [],
      }));
    },
  });

  const saveRolesMutation = useMutation({
    mutationFn: async () => {
      if (!editingUser) return;
      const userId = editingUser.userId;
      const { error: delErr } = await supabase.from("user_roles").delete().eq("user_id", userId);
      if (delErr) throw delErr;
      if (selectedRoles.length > 0) {
        const rows = selectedRoles.map((role) => ({ user_id: userId, role }));
        const { error: insErr } = await supabase.from("user_roles").insert(rows);
        if (insErr) throw insErr;
      }
      await logAdminAction({
        action: "update_roles",
        entity: "user",
        entityId: userId,
        newValue: selectedRoles as any,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      setEditingUser(null);
      toast({ title: "Roles atualizadas" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const openEditRoles = (user: { userId: string; name: string; roles: AppRole[] }) => {
    setEditingUser({ userId: user.userId, name: user.name });
    setSelectedRoles([...user.roles]);
  };

  const toggleRole = (role: AppRole) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const allFiltered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  const pagination = usePagination(allFiltered);
  const filtered = pagination.paginatedItems;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Usuários e Permissões</h1>
        <p className="text-muted-foreground">Gerencie as roles dos usuários do sistema</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por nome ou e-mail..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground">Carregando...</p>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>E-mail</TableHead>
                        <TableHead>RA</TableHead>
                        <TableHead>Roles</TableHead>
                        <TableHead className="w-[80px]">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((u) => (
                        <TableRow key={u.userId}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              <Shield className="h-4 w-4 text-muted-foreground" />
                              {u.name || "Sem nome"}
                            </div>
                          </TableCell>
                          <TableCell>{u.email}</TableCell>
                          <TableCell><span className="font-mono text-xs">{u.ra || "—"}</span></TableCell>
                          <TableCell>
                            <div className="flex gap-1 flex-wrap">
                              {u.roles.length === 0 && <span className="text-muted-foreground text-sm">Nenhuma</span>}
                              {u.roles.map((r) => (
                                <Badge key={r} variant={roleBadgeVariant[r] || "outline"}>{r}</Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={() => openEditRoles(u)}>
                              <UserCog className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {allFiltered.length === 0 && (
                        <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Nenhum usuário encontrado</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {allFiltered.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">Nenhum usuário encontrado</p>
                ) : filtered.map((u) => (
                  <Card key={u.userId}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <Shield className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium text-foreground">{u.name || "Sem nome"}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{u.email}</p>
                          {u.ra && <p className="text-xs font-mono text-muted-foreground">RA: {u.ra}</p>}
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => openEditRoles(u)}>
                          <UserCog className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex gap-1 flex-wrap">
                        {u.roles.length === 0 && <span className="text-muted-foreground text-sm">Nenhuma role</span>}
                        {u.roles.map((r) => (
                          <Badge key={r} variant={roleBadgeVariant[r] || "outline"}>{r}</Badge>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <TablePagination {...pagination} onPageChange={pagination.setCurrentPage} />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editingUser} onOpenChange={(o) => !o && setEditingUser(null)}>
        <DialogContent className="max-w-md w-full">
          <DialogHeader>
            <DialogTitle>Editar Roles — {editingUser?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {ALL_ROLES.map((role) => (
              <div key={role} className="flex items-center gap-3">
                <Checkbox
                  id={`role-${role}`}
                  checked={selectedRoles.includes(role)}
                  onCheckedChange={() => toggleRole(role)}
                />
                <Label htmlFor={`role-${role}`} className="capitalize">{role}</Label>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingUser(null)}>Cancelar</Button>
            <Button onClick={() => saveRolesMutation.mutate()} disabled={saveRolesMutation.isPending}>
              {saveRolesMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
