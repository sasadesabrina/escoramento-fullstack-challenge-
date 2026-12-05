import type { RequestStatus } from "../lib/api-client";

const labels: Record<RequestStatus, string> = {
  PENDING: "Pendente",
  UNDER_REVIEW: "Em análise",
  APPROVED: "Aprovada",
  CANCELLED: "Cancelada"
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`status-badge status-${status.toLowerCase()}`}>{labels[status]}</span>;
}
