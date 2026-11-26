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
import { Plus, Pencil, Trash2, Search, BookOpen } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DisciplineForm {
  name: string;
  workload: string;
  syllabus: string;
}

const empty: DisciplineForm = { name: "", workload: "0", syllabus: "" };

export default function DisciplinesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<DisciplineForm>(empty);

  const { data: disciplines = [], isLoading } = useQuery({
    queryKey: ["admin-disciplines"],
    queryFn: async () => {
      const { data, error } = await supabase.from("disciplines").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        workload: parseInt(form.workload),
        syllabus: form.syllabus || null,
      };
      if (editingId) {
        const { error } = await supabase.from("disciplines").update(payload).eq("id", editingId);
        if (error) throw error;
        await logAdminAction({ action: "update", entity: "discipline", entityId: editingId, newValue: payload as any });
      } else {
        const { error } = await supabase.from("disciplines").insert([payload]);
        if (error) throw error;
        await logAdminAction({ action: "create", entity: "discipline", newValue: payload as any });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-disciplines"] });
      setDialogOpen(false);
      toast({ title: editingId ? "Disciplina atualizada" : "Disciplina criada" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("disciplines").delete().eq("id", id);
      if (error) throw error;
      await logAdminAction({ action: "delete", entity: "discipline", entityId: id });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-disciplines"] });
      setDeleteId(null);
      toast({ title: "Disciplina excluída" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const openNew = () => { setEditingId(null); setForm(empty); setDialogOpen(true); };
  const openEdit = (d: any) => {
    setEditingId(d.id);
    setForm({ name: d.name, workload: String(d.workload), syllabus: d.syllabus || "" });
    setDialogOpen(true);
  };

  const filtered = disciplines.filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Disciplinas</h1>
          <p className="text-muted-foreground">Gerencie as disciplinas do catálogo</p>
        </div>
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" />Nova Disciplina</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar disciplina..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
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
                        <TableHead>Carga Horária</TableHead>
                        <TableHead>Ementa</TableHead>
                        <TableHead className="w-[100px]">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((d) => (
                        <TableRow key={d.id}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              <BookOpen className="h-4 w-4 text-muted-foreground" />
                              {d.name}
                            </div>
                          </TableCell>
                          <TableCell>{d.workload}h</TableCell>
                          <TableCell className="max-w-[300px] truncate">{d.syllabus || "—"}</TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" onClick={() => openEdit(d)}><Pencil className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={() => setDeleteId(d.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {filtered.length === 0 && (
                        <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nenhuma disciplina encontrada</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {filtered.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">Nenhuma disciplina encontrada</p>
                ) : filtered.map((d) => (
                  <Card key={d.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium text-foreground">{d.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Carga Horária</span>
                        <span className="text-sm">{d.workload}h</span>
                      </div>
                      {d.syllabus && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{d.syllabus}</p>
                      )}
                      <div className="flex gap-1 mt-2">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(d)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" /> Editar
                        </Button>
                        <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDeleteId(d.id)}>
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
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? "Editar Disciplina" : "Nova Disciplina"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Carga Horária (h)</Label><Input type="number" value={form.workload} onChange={(e) => setForm({ ...form, workload: e.target.value })} /></div>
            <div><Label>Ementa</Label><Textarea value={form.syllabus} onChange={(e) => setForm({ ...form, syllabus: e.target.value })} rows={4} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={!form.name || saveMutation.isPending}>
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir disciplina?</AlertDialogTitle>
            <AlertDialogDescription>Disciplinas vinculadas a cursos não podem ser excluídas.</AlertDialogDescription>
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
