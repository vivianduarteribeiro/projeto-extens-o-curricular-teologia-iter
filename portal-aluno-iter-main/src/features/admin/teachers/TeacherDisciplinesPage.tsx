import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { Plus, Trash2, Users } from "lucide-react";

export default function TeacherDisciplinesPage() {
  const qc = useQueryClient();
  const [selectedTeacher, setSelectedTeacher] = useState<string>("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newDisciplineId, setNewDisciplineId] = useState("");

  const { data: teachers = [] } = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("teachers").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: allDisciplines = [] } = useQuery({
    queryKey: ["admin-disciplines"],
    queryFn: async () => {
      const { data, error } = await supabase.from("disciplines").select("id, name, workload").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: links = [], isLoading } = useQuery({
    queryKey: ["teacher-disciplines", selectedTeacher],
    queryFn: async () => {
      if (!selectedTeacher) return [];
      const { data, error } = await supabase
        .from("teacher_disciplines")
        .select("id, discipline_id, disciplines(id, name, workload)")
        .eq("teacher_id", selectedTeacher);
      if (error) throw error;
      return data;
    },
    enabled: !!selectedTeacher,
  });

  const linkedIds = new Set(links.map((l: any) => l.discipline_id));
  const availableDisciplines = allDisciplines.filter((d) => !linkedIds.has(d.id));

  const addMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("teacher_disciplines").insert({
        teacher_id: selectedTeacher,
        discipline_id: newDisciplineId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teacher-disciplines", selectedTeacher] });
      setDialogOpen(false);
      setNewDisciplineId("");
      toast({ title: "Disciplina vinculada ao professor" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("teacher_disciplines").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teacher-disciplines", selectedTeacher] });
      toast({ title: "Vínculo removido" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Vínculos Professor ↔ Disciplina</h1>
        <p className="text-muted-foreground">Gerencie quais disciplinas cada professor leciona</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
        <div className="w-full sm:w-80">
          <Label>Selecione o professor</Label>
          <Select value={selectedTeacher} onValueChange={setSelectedTeacher}>
            <SelectTrigger><SelectValue placeholder="Escolha um professor..." /></SelectTrigger>
            <SelectContent>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedTeacher && (
          <Button onClick={() => setDialogOpen(true)} disabled={availableDisciplines.length === 0}>
            <Plus className="mr-2 h-4 w-4" />Vincular Disciplina
          </Button>
        )}
      </div>

      {selectedTeacher && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Users className="h-5 w-5" />
              Disciplinas vinculadas ({links.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-muted-foreground">Carregando...</p>
            ) : links.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">Nenhuma disciplina vinculada a este professor.</p>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Disciplina</TableHead>
                          <TableHead>Carga Horária</TableHead>
                          <TableHead className="w-[80px]">Ação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {links.map((l: any) => (
                          <TableRow key={l.id}>
                            <TableCell className="font-medium">{(l.disciplines as any)?.name}</TableCell>
                            <TableCell>{(l.disciplines as any)?.workload}h</TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon" onClick={() => removeMutation.mutate(l.id)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 md:hidden">
                  {links.map((l: any) => (
                    <Card key={l.id}>
                      <CardContent className="p-4 space-y-2">
                        <span className="font-medium text-foreground">{(l.disciplines as any)?.name}</span>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">Carga Horária</span>
                          <span className="text-sm">{(l.disciplines as any)?.workload}h</span>
                        </div>
                        <Button variant="outline" size="sm" className="w-full mt-2 text-destructive" onClick={() => removeMutation.mutate(l.id)}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" /> Remover Vínculo
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Vincular Disciplina ao Professor</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Disciplina</Label>
              <Select value={newDisciplineId} onValueChange={setNewDisciplineId}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {availableDisciplines.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name} ({d.workload}h)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={() => addMutation.mutate()} disabled={!newDisciplineId || addMutation.isPending}>
              {addMutation.isPending ? "Salvando..." : "Vincular"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
