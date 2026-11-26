import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { BookOpen, CheckCircle2, Clock, Circle } from "lucide-react";
import { useCurriculum, type DisciplineStatus } from "@/hooks/useCurriculum";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";

const statusConfig: Record<DisciplineStatus, { className: string; icon: React.ElementType; label: string }> = {
  "concluída": {
    className: "bg-success/10 text-success border-success/20 hover:bg-success/10",
    icon: CheckCircle2,
    label: "Concluída",
  },
  "em andamento": {
    className: "bg-primary/10 text-primary border-primary/20 hover:bg-primary/10",
    icon: Clock,
    label: "Em andamento",
  },
  "a cursar": {
    className: "bg-muted text-muted-foreground border-muted hover:bg-muted",
    icon: Circle,
    label: "A cursar",
  },
};

const CurriculumPage = () => {
  const { data, isLoading } = useCurriculum();

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Grade Curricular</h1>
          <p className="text-sm text-muted-foreground mt-1">Disciplinas organizadas por período acadêmico.</p>
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const courses = data?.courses ?? [];

  if (courses.length === 0) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Grade Curricular</h1>
          <p className="text-sm text-muted-foreground mt-1">Disciplinas organizadas por período acadêmico.</p>
        </div>
        <p className="text-sm text-muted-foreground">Nenhuma disciplina encontrada para o seu curso.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Grade Curricular</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Disciplinas organizadas por período acadêmico.
        </p>
      </div>

      {courses.map((course) => (
        <div key={course.enrollmentId} className="space-y-4">
          {courses.length > 1 && (
            <h2 className="text-lg font-semibold text-foreground border-b pb-2">{course.courseName}</h2>
          )}

          {/* Progress summary */}
          <div className="rounded-lg border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-foreground">Progresso geral</p>
              <span className="text-sm font-semibold text-primary">{course.summary.percentComplete}%</span>
            </div>
            <Progress value={course.summary.percentComplete} className="h-2" />
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-success" />
                {course.summary.completed} concluída{course.summary.completed !== 1 ? "s" : ""}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3 text-primary" />
                {course.summary.inProgress} em andamento
              </span>
              <span className="flex items-center gap-1">
                <Circle className="h-3 w-3 text-muted-foreground" />
                {course.summary.pending} a cursar
              </span>
            </div>
          </div>

          <Accordion type="multiple" defaultValue={course.periods.map((p) => `${course.enrollmentId}-${p.number}`)} className="space-y-2">
            {course.periods.map((period) => (
              <AccordionItem key={`${course.enrollmentId}-${period.number}`} value={`${course.enrollmentId}-${period.number}`} className="border rounded-lg px-4">
                <AccordionTrigger className="text-base font-semibold hover:no-underline">
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-primary" />
                    {period.label}
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-2">
                    {period.disciplines.map((disc) => {
                      const config = statusConfig[disc.status];
                      const Icon = config.icon;
                      return (
                        <div
                          key={disc.id}
                          className="flex items-center justify-between rounded-md border p-3"
                        >
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">{disc.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {disc.workload}h
                              {disc.grade != null && ` • Nota: ${disc.grade}`}
                            </p>
                          </div>
                          <Badge className={config.className}>
                            <Icon className="h-3 w-3 mr-1" />
                            {config.label}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      ))}
    </div>
  );
};

export default CurriculumPage;
