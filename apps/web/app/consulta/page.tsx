"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ApiError, getPublicDownloadUrl, getPublicRequest, translateApiError, type RequestSummary } from "../../lib/api-client";
import { Alert, formatBytes, formatDate, PageHeading } from "../../components/ui";
import { StatusBadge } from "../../components/status-badge";

function ConsultaPage() {
  const searchParams = useSearchParams();
  const [id, setId] = useState(searchParams.get("id") || "");
  const [accessToken, setAccessToken] = useState("");
  const [requestData, setRequestData] = useState<RequestSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setRequestData(null);
    try {
      setRequestData(await getPublicRequest(id.trim(), accessToken.trim()));
    } catch (caught) {
      setError(caught instanceof ApiError ? translateApiError(caught) : "Não foi possível consultar a solicitação.");
    } finally {
      setLoading(false);
    }
  }

  async function download(docId: string) {
    if (!requestData) return;
    try {
      const result = await getPublicDownloadUrl(requestData.id, accessToken.trim(), docId);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError(caught instanceof ApiError ? translateApiError(caught) : "Não foi possível gerar o link de download.");
    }
  }

  return (
    <div>
      <PageHeading eyebrow="Consulta pública" title="Consultar Solicitação" description="Informe o identificador e o token recebido no cadastro." />
      <div className="grid-two">
        <section className="card">
          <div className="card-header"><h2>Dados de consulta</h2></div>
          <form className="card-body" onSubmit={submit}>
            {error ? <Alert>{error}</Alert> : null}
            <div className="form-grid">
              <div className="field full"><label htmlFor="consulta-id">Identificador</label><input id="consulta-id" className="mono" value={id} onChange={(event) => setId(event.target.value)} required /></div>
              <div className="field full"><label htmlFor="consulta-token">Token de Consulta</label><input id="consulta-token" className="mono" type="password" value={accessToken} onChange={(event) => setAccessToken(event.target.value)} required /></div>
            </div>
            <div className="actions" style={{ marginTop: 16 }}><button className="button button-primary" disabled={loading}>{loading ? "Consultando..." : "Consultar"}</button></div>
          </form>
        </section>

        {requestData ? (
          <section className="card">
            <div className="card-header"><h2>Resumo da solicitação</h2><StatusBadge status={requestData.status} /></div>
            <div className="card-body">
              <div className="summary-grid">
                <div className="summary-item min-w-0"><small>Identificador</small><p className="mono break-all">{requestData.id}</p></div>
                <div className="summary-item min-w-0"><small>Cliente</small><p className="break-words">{requestData.name}</p></div>
                <div className="summary-item min-w-0"><small>E-mail</small><p className="break-all">{requestData.email}</p></div>
                <div className="summary-item min-w-0"><small>Telefone</small><p className="break-words">{requestData.phone}</p></div>
                <div className="summary-item min-w-0"><small>Criada em</small><p className="mono break-words">{formatDate(requestData.createdAt)}</p></div>
                <div className="summary-item min-w-0"><small>Atualizada em</small><p className="mono break-words">{formatDate(requestData.updatedAt)}</p></div>
                <div className="summary-item summary-description full min-w-0"><small>Descrição</small><p className="break-words">{requestData.description}</p></div>
              </div>
              <h3 style={{ fontSize: 14, margin: "22px 0 6px" }}>Documentos ativos</h3>
              <div className="document-list">
                {requestData.documents.length === 0 ? <Alert tone="info">Nenhum documento ativo.</Alert> : requestData.documents.map((document) => (
                  <div className="document-row" key={document.id}>
                    <div><div className="document-name">{document.originalName}</div><div className="document-meta"><span className="mono">{formatBytes(document.size)}</span> · {document.mimeType}</div></div>
                    <button className="button button-sm" type="button" onClick={() => download(document.id)}>Baixar</button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

export default function PageWrapper() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ConsultaPage />
    </Suspense>
  );
}
