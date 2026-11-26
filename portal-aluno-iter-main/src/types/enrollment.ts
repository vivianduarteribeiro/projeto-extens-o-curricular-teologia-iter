export type EnrollmentStatus = "ativa" | "pendente_pagamento" | "trancada" | "cancelada" | "concluida";

export const enrollmentStatusMap: Record<EnrollmentStatus, { label: string; className: string }> = {
  ativa: { label: "Matriculado", className: "bg-success/10 text-success border-success/20 hover:bg-success/10" },
  pendente_pagamento: { label: "Aguardando Pagamento", className: "bg-primary/10 text-primary border-primary/20 hover:bg-primary/10" },
  trancada: { label: "Trancada", className: "bg-warning/10 text-warning border-warning/20 hover:bg-warning/10" },
  concluida: { label: "Concluída", className: "bg-primary/10 text-primary border-primary/20 hover:bg-primary/10" },
  cancelada: { label: "Cancelada", className: "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/10" },
};

export type PaymentStatus = "pago" | "pendente" | "atrasado" | "suspenso" | "cancelado";

export const paymentStatusMap: Record<PaymentStatus, { label: string; className: string }> = {
  pago: { label: "Pago", className: "bg-success/10 text-success border-success/20 hover:bg-success/10" },
  pendente: { label: "Pendente", className: "bg-warning/10 text-warning border-warning/20 hover:bg-warning/10" },
  atrasado: { label: "Atrasado", className: "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/10" },
  suspenso: { label: "Suspenso", className: "bg-muted text-muted-foreground border-muted hover:bg-muted" },
  cancelado: { label: "Cancelado", className: "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/10" },
};

// Payment method
export type PaymentMethod = 'PIX' | 'TRANSFERENCIA' | 'DINHEIRO' | 'CARTAO';
export const paymentMethodMap: Record<PaymentMethod, string> = {
  PIX: 'PIX',
  TRANSFERENCIA: 'Transferência',
  DINHEIRO: 'Dinheiro',
  CARTAO: 'Cartão',
};

// Application (pré-matrícula) status
export type ApplicationStatus = "PENDING_REVIEW" | "APPROVED_PENDING_PAYMENT" | "REJECTED" | "ENROLLED" | "CANCELLED";

export const applicationStatusMap: Record<ApplicationStatus, { label: string; className: string }> = {
  PENDING_REVIEW: { label: "Aguardando Análise", className: "bg-warning/10 text-warning border-warning/20 hover:bg-warning/10" },
  APPROVED_PENDING_PAYMENT: { label: "Aprovado — Aguardando Pagamento", className: "bg-primary/10 text-primary border-primary/20 hover:bg-primary/10" },
  REJECTED: { label: "Rejeitada", className: "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/10" },
  ENROLLED: { label: "Matriculado", className: "bg-success/10 text-success border-success/20 hover:bg-success/10" },
  CANCELLED: { label: "Cancelada", className: "bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/10" },
};
