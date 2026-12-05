"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, listAdminRequests, translateApiError, type RequestListResponse, type RequestStatus } from "../../lib/api-client";
import { useAdmin } from "../../features/admin/admin-context";
import { Alert, formatDate, PageHeading } from "../../components/ui";
import { StatusBadge } from "../../components/status-badge";

const FILTERS: Array<{ value: "" | RequestStatus; label: string }> = [
  { value: "", label: "Todos" }, { value: "PENDING", label: "PENDING" },
  { value: "UNDER_REVIEW", label: "UNDER_REVIEW" }, { value: "APPROVED", label: "APPROVED" },
  { value: "CANCELLED", label: "CANCELLED" }
];

export default function AdminPage() {
  const { key, login, logout } = useAdmin();
  const [candidate, setCandidate] = useState("");
  const [status, setStatus] = useState<"" | RequestStatus>("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RequestListResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!key) return;
    let active = true;
    setLoading(true);
    setError("");
    listAdminRequests(key, page, status || undefined).then((result) => {
      if (active) setData(result);
    }).catch((caught) => {
      if (active) setError(caught instanceof ApiError ? translateApiError(caught) : "Não foi possível carregar as solicitações.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [key, page, status]);

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    login(candidate.trim());
  }

  if (!key) {
    return (
      <section className="card login-card">
        <div className="card-header"><h1 style={{ margin: 0, fontSize: 18 }}>Acesso Administrativo</h1></div>
        <form className="card-body" onSubmit={authenticate}>
          {error ? <Alert>{error}</Alert> : null}
          <div className="field"><label htmlFor="admin-key">Chave administrativa</label><input id="admin-key" type="password" value={candidate} onChange={(event) => setCandidate(event.target.value)} autoComplete="off" required /></div>
          <Alert tone="info">A chave permanece apenas na memória desta sessão e é removida ao encerrar o acesso ou atualizar a página.</Alert>
          <button className="button button-primary" type="submit">Entrar no Painel</button>
        </form>
      </section>
    );
  }

  return (
    <div>
      <div className="admin-bar"><button className="button button-sm" type="button" onClick={logout}>Encerrar Sessão</button></div>
      <PageHeading eyebrow="Operações" title="Painel Administrativo" description="Solicitações cadastradas e seus respectivos status." />
      <section className="card">
        <div className="card-header">
          <h2>Solicitações</h2>
          <div className="actions"><label className="mono" style={{ fontSize: 11 }} htmlFor="status-filter">Status</label><select id="status-filter" value={status} onChange={(event) => { setStatus(event.target.value as "" | RequestStatus); setPage(1); }}>
            {FILTERS.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
          </select></div>
        </div>
        <div className="card-body" style={{ paddingBottom: 0 }}>
          {error ? <Alert>{error}</Alert> : null}
          {loading ? <Alert tone="info">Carregando solicitações...</Alert> : null}
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Cliente</th><th>E-mail</th><th>Status</th><th>Data</th><th></th></tr></thead>
            <tbody>
              {data?.data.map((item) => (
                <tr key={item.id}>
                  <td><code className="table-id">{item.id}</code></td>
                  <td>{item.name}</td>
                  <td>{item.email}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td className="mono">{formatDate(item.createdAt)}</td>
                  <td><Link className="button button-sm" href={`/admin/requests/${item.id}`}>Abrir</Link></td>
                </tr>
              ))}
              {data && data.data.length === 0 ? <tr><td colSpan={6}>Nenhuma solicitação encontrada.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span className="mono">Página {data?.page || page} de {data?.totalPages || 1} · {data?.total || 0} registros</span>
          <div className="actions"><button className="button button-sm" type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</button><button className="button button-sm" type="button" disabled={Boolean(data && page >= data.totalPages)} onClick={() => setPage((value) => value + 1)}>Próxima</button></div>
        </div>
      </section>
    </div>
  );
}
