import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useTeachers } from "@/hooks/useTeachers";
import { Skeleton } from "@/components/ui/skeleton";

const TeachersPage = () => {
  const { data: teachers, isLoading } = useTeachers();

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Corpo Docente</h1>
          <p className="text-sm text-muted-foreground mt-1">Conheça os professores do seu curso.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (!teachers || teachers.length === 0) {
    return (
      <div className="space-y-6 max-w-5xl">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Corpo Docente</h1>
          <p className="text-sm text-muted-foreground mt-1">Conheça os professores do seu curso.</p>
        </div>
        <p className="text-sm text-muted-foreground">Nenhum professor vinculado ao seu curso.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Corpo Docente</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Conheça os professores do seu curso.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {teachers.map((teacher) => (
          <Card key={teacher.id}>
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-12 w-12">
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {teacher.initials}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-semibold text-foreground">{teacher.name}</p>
                  <p className="text-xs text-muted-foreground">{teacher.degree}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">{teacher.bio}</p>
              <div className="flex flex-wrap gap-1.5">
                {teacher.disciplines.map((disc) => (
                  <Badge key={disc} variant="secondary" className="text-xs">
                    {disc}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default TeachersPage;
