import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";

export function PublicFooter() {
  return (
    <footer className="border-t bg-primary text-primary-foreground">
      <div className="container py-12">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-foreground/10 border border-primary-foreground/20">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight">ITER</p>
                <p className="text-[10px] leading-tight opacity-70">Instituto Teológico Restaurada</p>
              </div>
            </div>
            <p className="text-sm opacity-70 leading-relaxed">
              Formação teológica com excelência acadêmica,
              comprometida com o ensino bíblico sólido e transformador.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-semibold mb-4">Links Rápidos</h4>
            <ul className="space-y-2 text-sm opacity-70">
              <li><a href="#instituto" className="hover:opacity-100 transition-opacity">O Instituto</a></li>
              <li><a href="#curso" className="hover:opacity-100 transition-opacity">Curso de Teologia</a></li>
              <li><a href="#grade" className="hover:opacity-100 transition-opacity">Grade Curricular</a></li>
              <li><a href="#professores" className="hover:opacity-100 transition-opacity">Professores</a></li>
            </ul>
          </div>
          <div>
            <h4 className="text-sm font-semibold mb-4">Contato</h4>
            <ul className="space-y-2 text-sm opacity-70">
              <li>contato@iterr.com.br</li>
              
            </ul>
          </div>
        </div>
        <div className="mt-8 pt-8 border-t border-primary-foreground/10 text-center text-sm opacity-50">
          © {new Date().getFullYear()} ITER — Instituto Teológico Restaurada. Todos os direitos reservados.
        </div>
      </div>
    </footer>);

}