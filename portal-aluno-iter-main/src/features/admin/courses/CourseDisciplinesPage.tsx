import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Plus, Trash2, BookOpen } from "lucide-react";

export default function CourseDisciplinesPage() {
  const qc = useQueryClient();
  const [selectedCourse, setSelectedCourse] = useState<string>("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newDisciplineId, setNewDisciplineId] = useState("");
  const [newPeriod, setNewPeriod] = useState("1");

  const { data: courses = [] } = useQuery({
    queryKey: ["admin-courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("id, name").order("name");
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
    queryKey: ["course-disciplines", selectedCourse],
    queryFn: async () => {
      if (!selectedCourse) return [];
      const { data, error } = await supabase
        .from("course_disciplines")
        .select("id, period, discipline_id, disciplines(id, name, workload)")
        .eq("course_id", selectedCourse)
        .order("period");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCourse,
  });

  const linkedIds = new Set(links.map((l: any) => l.discipline_id));
  const availableDisciplines = allDisciplines.filter((d) => !linkedIds.has(d.id));

  const addMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("course_disciplines").insert({
        course_id: selectedCourse,
        discipline_id: newDisciplineId,
        period: parseInt(newPeriod),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course-disciplines", selectedCourse] });
      setDialogOpen(false);
      setNewDisciplineId("");
      setNewPeriod("1");
      toast({ title: "Disciplina vinculada ao curso" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("course_disciplines").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course-disciplines", selectedCourse] });
      toast({ title: "Vínculo removido" });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Grade Curricular</h1>
        <p className="text-muted-foreground">Vincule disciplinas aos cursos por período</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
        <div className="w-full sm:w-80">
          <Label>Selecione o curso</Label>
          <Select value={selectedCourse} onValueChange={setSelectedCourse}>
            <SelectTrigger><SelectValue placeholder="Escolha um curso..." /></SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedCourse && (
          <Button onClick={() => setDialogOpen(true)} disabled={availableDisciplines.length === 0}>
            <Plus className="mr-2 h-4 w-4" />Vincular Disciplina
          </Button>
        )}
      </div>

      {selectedCourse && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Disciplinas vinculadas ({links.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-muted-foreground">Carregando...</p>
            ) : links.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">Nenhuma disciplina vinculada a este curso.</p>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Período</TableHead>
                          <TableHead>Disciplina</TableHead>
                          <TableHead>Carga Horária</TableHead>
                          <TableHead className="w-[80px]">Ação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {links.map((l: any) => (
                          <TableRow key={l.id}>
                            <TableCell>
                              <Badge variant="outline">{l.period}º</Badge>
                            </TableCell>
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
                        <div className="flex justify-between items-center">
                          <span className="font-medium text-foreground">{(l.disciplines as any)?.name}</span>
                          <Badge variant="outline">{l.period}º</Badge>
                        </div>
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
          <DialogHeader><DialogTitle>Vincular Disciplina ao Curso</DialogTitle></DialogHeader>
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
            <div>
              <Label>Período</Label>
              <Input type="number" min="1" value={newPeriod} onChange={(e) => setNewPeriod(e.target.value)} />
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
