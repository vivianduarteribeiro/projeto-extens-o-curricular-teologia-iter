import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { GraduationCap, BookOpen, Users, Award, ArrowRight } from "lucide-react";

const features = [
  {
    icon: BookOpen,
    title: "Ensino Bíblico Sólido",
    description: "Currículo fundamentado nas Escrituras com rigor acadêmico e aplicação prática.",
  },
  {
    icon: Users,
    title: "Corpo Docente Qualificado",
    description: "Professores com formação acadêmica e experiência ministerial comprovada.",
  },
  {
    icon: Award,
    title: "Certificação Reconhecida",
    description: "Certificado de conclusão com validade institucional para o ministério.",
  },
  {
    icon: GraduationCap,
    title: "Formação Completa",
    description: "Grade curricular abrangente que prepara para o ministério e a vida acadêmica.",
  },
];

const stats = [
  { value: "60+", label: "Alunos Formados" },
  { value: "15", label: "Disciplinas" },
  { value: "12", label: "Professores" },
  { value: "1.5", label: "Anos de Curso" },
];

const Index = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicHeader />

      {/* Hero */}
      <section className="relative overflow-hidden bg-primary">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_hsl(220_60%_24%)_0%,_transparent_70%)]" />
        <div className="container relative py-24 md:py-32">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/5 px-4 py-1.5 text-xs font-medium text-primary-foreground/80 mb-6">
              <GraduationCap className="h-3.5 w-3.5" />
              Instituto Teológico Restaurada
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-primary-foreground md:text-5xl lg:text-6xl leading-[1.1]">
              Portal do Aluno
              <span className="block text-primary-foreground/60 mt-1">ITER</span>
            </h1>
            <p className="mt-6 text-lg text-primary-foreground/70 leading-relaxed max-w-lg">
              Formação Teológica com Excelência. Acesse suas disciplinas, acompanhe pagamentos e gerencie sua jornada
              acadêmica.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login">
                <Button size="lg" variant="destructive" className="font-semibold gap-2">
                  Acessar Área do Aluno
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#curso">
                <Button
                  size="lg"
                  className="font-semibold border border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                >
                  Conheça o Curso
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="border-b bg-secondary">
        <div className="container py-12">
          <div className="grid grid-cols-2 gap-4 md:gap-8 md:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <p className="text-3xl font-bold text-foreground">{stat.value}</p>
                <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="curso" className="py-20">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-bold tracking-tight text-foreground">Por que estudar no ITER?</h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              Oferecemos uma formação teológica completa, com estrutura acadêmica organizada e corpo docente
              qualificado.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, i) => (
              <div
                key={feature.title}
                className="group rounded-lg border bg-card p-6 transition-shadow hover:shadow-md"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary/5">
                  <feature.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-sm font-semibold text-card-foreground">{feature.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-secondary py-20">
        <div className="container text-center">
          <h2 className="text-3xl font-bold tracking-tight text-foreground">Comece sua jornada teológica</h2>
          <p className="mt-4 text-muted-foreground max-w-lg mx-auto">
            Inscreva-se no ITER e tenha acesso a uma formação teológica de excelência com acompanhamento completo.
          </p>
          <div className="mt-8">
            <Link to="/login">
              <Button size="lg" className="font-semibold gap-2">
                Acessar Portal do Aluno
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
};

export default Index;
