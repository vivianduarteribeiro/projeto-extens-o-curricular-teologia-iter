import { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Erro de renderização capturado:", error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold text-foreground">
              Algo deu errado ao carregar esta página
            </h1>
            <p className="text-sm text-muted-foreground">
              Ocorreu um erro inesperado. Recarregue a página para tentar novamente. Se o
              problema continuar, entre em contato com o suporte.
            </p>
            <p className="text-xs text-muted-foreground/70 break-words">
              {this.state.error.message}
            </p>
            <Button onClick={this.handleReload}>Recarregar página</Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
