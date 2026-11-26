import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { logAdminAction } from "@/services/audit";
import { Plus, Pencil, Trash2, Search, GraduationCap, MapPin, Monitor, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface CourseForm {
  name: string;
  description: string;
  total_value: string;
  total_installments: string;
  total_workload: string;
  modality: string;
  online_class_url: string;
}

const empty: CourseForm = { name: "", description: "", total_value: "", total_installments: "12", total_workload: "0", modality: "presencial", online_class_url: "" };

const modalityMap: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  presencial: { label: "Presencial", icon: MapPin, className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" },
  online: { label: "Online", icon: Monitor, className: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200" },
  hibrido: { label: "Híbrido", icon: RefreshCw, className: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200" },
};

export default function CoursesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CourseForm>(empty);

  const { data: courses = [], isLoading } = useQuery({
    queryKey: ["admin-courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, name, description, total_workload, total_value, total_installments, billing_day, modality, created_at, updated_at")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        description: form.description || null,
        total_value: parseFloat(form.total_value),
        total_installments: parseInt(form.total_installments),
        total_workload: parseInt(form.total_workload),
        modality: form.modality,
        online_class_url: (form.modality === "online" || form.modality === "hibrido") && form.online_class_url ? form.online_class_url : null,
      };
      if (editingId) {
        const { error } = await supabase.from("courses").update(payload).eq("id", editingId);
        if (error) throw error;
        await logAdminAction({ action: "update", entity: "course", entityId: editingId, newValue: payload as any });
      } else {
        const { error } = await supabase.from("courses").insert([payload]);
        if (error) throw error;
        await logAdminAction({ action: "create", entity: "course", newValue: payload as any });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-courses"] });
      setDialogOpen(false);
      toast({ title: editingId ? "Curso atualizado" : "Curso criado" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("courses").delete().eq("id", id);
      if (error) throw error;
      await logAdminAction({ action: "delete", entity: "course", entityId: id });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-courses"] });
      setDeleteId(null);
      toast({ title: "Curso excluído" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const openNew = () => { setEditingId(null); setForm(empty); setDialogOpen(true); };
  const openEdit = async (c: any) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      description: c.description || "",
      total_value: String(c.total_value),
      total_installments: String(c.total_installments),
      total_workload: String(c.total_workload),
      modality: c.modality || "presencial",
      online_class_url: "",
    });
    setDialogOpen(true);
    const { data: url } = await supabase.rpc("get_course_class_url" as any, { p_course_id: c.id });
    if (url) setForm((f) => ({ ...f, online_class_url: String(url) }));
  };

  const filtered = courses.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Cursos</h1>
          <p className="text-muted-foreground">Gerencie os cursos disponíveis</p>
        </div>
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" />Novo Curso</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar curso..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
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
                        <TableHead>Modalidade</TableHead>
                        <TableHead>Valor Total</TableHead>
                        <TableHead>Parcelas</TableHead>
                        <TableHead>Carga Horária</TableHead>
                        <TableHead className="w-[100px]">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((c) => {
                        const mod = modalityMap[c.modality] || modalityMap.presencial;
                        const ModIcon = mod.icon;
                        return (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              <GraduationCap className="h-4 w-4 text-muted-foreground" />
                              {c.name}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={mod.className}>
                              <ModIcon className="h-3 w-3 mr-1" />{mod.label}
                            </Badge>
                          </TableCell>
                          <TableCell>{fmt(c.total_value)}</TableCell>
                          <TableCell>{c.total_installments}x</TableCell>
                          <TableCell>{c.total_workload}h</TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={() => setDeleteId(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                        );
                      })}
                      {filtered.length === 0 && (
                        <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Nenhum curso encontrado</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {filtered.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">Nenhum curso encontrado</p>
                ) : filtered.map((c) => (
                  <Card key={c.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <GraduationCap className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium text-foreground">{c.name}</span>
                        </div>
                        {(() => { const mod = modalityMap[c.modality] || modalityMap.presencial; const ModIcon = mod.icon; return (
                          <Badge variant="outline" className={mod.className}>
                            <ModIcon className="h-3 w-3 mr-1" />{mod.label}
                          </Badge>
                        ); })()}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Valor Total</span>
                        <span className="text-sm font-medium">{fmt(c.total_value)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Parcelas</span>
                        <span className="text-sm">{c.total_installments}x</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Carga Horária</span>
                        <span className="text-sm">{c.total_workload}h</span>
                      </div>
                      <div className="flex gap-1 mt-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(c)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" /> Editar
                        </Button>
                        <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDeleteId(c.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg w-full">
          <DialogHeader><DialogTitle>{editingId ? "Editar Curso" : "Novo Curso"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Descrição</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><Label>Valor Total (R$)</Label><Input type="number" value={form.total_value} onChange={(e) => setForm({ ...form, total_value: e.target.value })} /></div>
              <div><Label>Parcelas</Label><Input type="number" value={form.total_installments} onChange={(e) => setForm({ ...form, total_installments: e.target.value })} /></div>
              <div><Label>Carga Horária (h)</Label><Input type="number" value={form.total_workload} onChange={(e) => setForm({ ...form, total_workload: e.target.value })} /></div>
              <div>
                <Label>Modalidade</Label>
                <Select value={form.modality} onValueChange={(v) => setForm({ ...form, modality: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="presencial">📍 Presencial</SelectItem>
                    <SelectItem value="online">💻 Online</SelectItem>
                    <SelectItem value="hibrido">🔁 Híbrido</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {(form.modality === "online" || form.modality === "hibrido") && (
              <div>
                <Label>URL das Aulas Online</Label>
                <Input
                  type="url"
                  placeholder="https://classroom.google.com/..."
                  value={form.online_class_url}
                  onChange={(e) => setForm({ ...form, online_class_url: e.target.value })}
                />
                <p className="text-xs text-muted-foreground mt-1">Link da plataforma de aulas (Google Classroom, Moodle, etc.)</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={!form.name || !form.total_value || saveMutation.isPending}>
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir curso?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita. Cursos com matrículas vinculadas não podem ser excluídos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
