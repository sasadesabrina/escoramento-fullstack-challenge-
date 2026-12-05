"use client";

import Link from "next/link";
import { use, useEffect, useState, type FormEvent } from "react";
import { useAdmin } from "../../../../features/admin/admin-context";
import { Alert, formatBytes, formatDate, PageHeading } from "../../../../components/ui";
import { StatusBadge } from "../../../../components/status-badge";
import {
  ApiError, addAdminDocument, getAdminDownloadUrl, getAdminRequest, removeAdminDocument,
  replaceAdminDocument, translateApiError, updateAdminRequest, updateAdminStatus,
  type RequestDocument, type RequestSummary
} from "../../../../lib/api-client";

export default function AdminRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { key, logout } = useAdmin();
  const [data, setData] = useState<RequestSummary | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [addFile, setAddFile] = useState<File | null>(null);
  const [replaceFiles, setReplaceFiles] = useState<Record<string, File>>({});
  const [fields, setFields] = useState({ name: "", email: "", phone: "", description: "" });
  const [savingFields, setSavingFields] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  async function load() {
    if (!key) return;
    setLoading(true);
    setError("");
    try {
      const result = await getAdminRequest(key, id);
      setData(result);
      setFields({ name: result.name, email: result.email, phone: result.phone, description: result.description });
    } catch (caught) {
      setError(caught instanceof ApiError ? translateApiError(caught) : "Não foi possível carregar a solicitação.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [key, id]);

  function caughtMessage(caught: unknown, fallback: string) {
    return caught instanceof ApiError ? translateApiError(caught) : fallback;
  }

  async function saveFields(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!key || !data) return;
    setError(""); setSuccess(""); setSaveError(""); setSaveSuccess(""); setSavingFields(true);
    try {
      const result = await updateAdminRequest(key, id, fields);
      setData(result);
      setFields({ name: result.name, email: result.email, phone: result.phone, description: result.description });
      setSaveSuccess("Dados cadastrais atualizados com sucesso.");
      setSuccess("Dados cadastrais atualizados com sucesso.");
    } catch (caught) {
      const message = caughtMessage(caught, "Não foi possível atualizar os dados cadastrais.");
      setSaveError(message);
      setError(message);
    } finally {
      setSavingFields(false);
    }
  }

  async function changeStatus(status: "UNDER_REVIEW" | "APPROVED" | "CANCELLED") {
    if (!key) return;
    setError(""); setSuccess("");
    try {
      const result = await updateAdminStatus(key, id, status);
      setData(result);
      setSuccess("Status atualizado.");
    } catch (caught) {
      setError(caughtMessage(caught, "Não foi possível atualizar o status."));
    }
  }

  async function addDocument() {
    if (!key || !addFile) return;
    setError(""); setSuccess("");
    try {
      await addAdminDocument(key, id, addFile);
      setAddFile(null);
      await load();
      setSuccess("Documento adicionado.");
    } catch (caught) {
      setError(caughtMessage(caught, "Não foi possível adicionar o documento."));
    }
  }

  async function replaceDocument(document: RequestDocument) {
    const file = replaceFiles[document.id];
    if (!key || !file) return;
    setError(""); setSuccess("");
    try {
      await replaceAdminDocument(key, id, document.id, file);
      setReplaceFiles((current) => { const next = { ...current }; delete next[document.id]; return next; });
      await load();
      setSuccess("Documento substituído.");
    } catch (caught) {
      setError(caughtMessage(caught, "Não foi possível substituir o documento."));
    }
  }

  async function removeDocument(document: RequestDocument) {
    if (!key) return;
    if (!window.confirm(`Remover o documento "${document.originalName}"?`)) return;
    setError(""); setSuccess("");
    try {
      await removeAdminDocument(key, id, document.id);
      await load();
      setSuccess("Documento removido.");
    } catch (caught) {
      setError(caughtMessage(caught, "Não foi possível remover o documento."));
    }
  }

  async function downloadDocument(document: RequestDocument) {
    if (!key) return;
    try {
      const result = await getAdminDownloadUrl(key, id, document.id);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError(caughtMessage(caught, "Não foi possível gerar o link de download."));
    }
  }

  if (!key) {
    return (
      <section className="card login-card">
        <div className="card-header"><h2>Acesso requerido</h2></div>
        <div className="card-body"><Alert tone="warning">Informe a chave administrativa no painel antes de abrir esta solicitação.</Alert><Link className="button button-primary" href="/admin">Ir para o Acesso Administrativo</Link></div>
      </section>
    );
  }

  const finalized = data?.status === "APPROVED" || data?.status === "CANCELLED";

  return (
    <div>
      <div className="admin-bar"><Link className="button button-sm" href="/admin">Voltar ao painel</Link><button className="button button-sm" type="button" onClick={logout}>Encerrar Sessão</button></div>
      <PageHeading eyebrow="Gestão administrativa" title="Detalhes da Solicitação" description="Edição cadastral, status e documentos associados." />
      {error ? <Alert>{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {loading && !data ? <Alert tone="info">Carregando solicitação...</Alert> : null}
      {data ? (
        <>
          <section className="card" style={{ marginBottom: 20 }}>
            <div className="card-header"><h2>Identificação</h2><StatusBadge status={data.status} /></div>
            <div className="card-body summary-grid">
              <div className="summary-item"><small>Identificador</small><p className="mono">{data.id}</p></div>
              <div className="summary-item"><small>Criada em</small><p className="mono">{formatDate(data.createdAt)}</p></div>
              <div className="summary-item"><small>Atualizada em</small><p className="mono">{formatDate(data.updatedAt)}</p></div>
              <div className="summary-item"><small>Quantidade de documentos</small><p className="mono">{data.documents.length} / 5</p></div>
            </div>
          </section>

          <section className="card" style={{ marginBottom: 20 }}>
            <div className="card-header"><h2>Status da solicitação</h2></div>
            <div className="card-body">
              {finalized ? <Alert tone="warning">Esta solicitação está encerrada e imutável.</Alert> : (
                <div className="actions">
                  {data.status === "PENDING" ? <><button className="button button-primary" type="button" onClick={() => changeStatus("UNDER_REVIEW")}>Iniciar análise</button><button className="button button-danger" type="button" onClick={() => changeStatus("CANCELLED")}>Cancelar</button></> : null}
                  {data.status === "UNDER_REVIEW" ? <><button className="button button-primary" type="button" onClick={() => changeStatus("APPROVED")}>Aprovar</button><button className="button button-danger" type="button" onClick={() => changeStatus("CANCELLED")}>Cancelar</button></> : null}
                </div>
              )}
            </div>
          </section>

          <div className="grid-two">
            <section className="card">
              <div className="card-header"><h2>Dados cadastrais</h2></div>
              <form className="card-body" onSubmit={saveFields}>
                <fieldset style={{ border: 0, padding: 0, margin: 0 }} disabled={finalized}>
                  <div className="form-grid">
                    <div className="field"><label htmlFor="edit-name">Nome</label><input id="edit-name" value={fields.name} onChange={(event) => setFields({ ...fields, name: event.target.value })} required /></div>
                    <div className="field"><label htmlFor="edit-email">E-mail</label><input id="edit-email" type="email" value={fields.email} onChange={(event) => setFields({ ...fields, email: event.target.value })} required /></div>
                    <div className="field full"><label htmlFor="edit-phone">Telefone</label><input id="edit-phone" value={fields.phone} onChange={(event) => setFields({ ...fields, phone: event.target.value })} required /></div>
                    <div className="field full"><label htmlFor="edit-description">Descrição</label><textarea id="edit-description" value={fields.description} onChange={(event) => setFields({ ...fields, description: event.target.value })} required /></div>
                  </div>
                  {saveError ? <Alert>{saveError}</Alert> : null}
                  {saveSuccess ? <Alert tone="success">{saveSuccess}</Alert> : null}
                  <div className="actions" style={{ marginTop: 16 }}><button className="button button-primary" type="submit" disabled={savingFields}>{savingFields ? "Salvando alterações..." : "Salvar alterações"}</button></div>
                </fieldset>
              </form>
            </section>

            <section className="card">
              <div className="card-header"><h2>Documentos</h2></div>
              <div className="card-body">
                {!finalized ? (
                  <div className="file-drop" style={{ marginBottom: 10 }}>
                    <label htmlFor="add-document" style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 7 }}>Adicionar documento</label>
                    <input id="add-document" type="file" accept="application/pdf,image/png,image/jpeg" disabled={data.documents.length >= 5} onChange={(event) => setAddFile(event.target.files?.[0] || null)} />
                    {addFile ? <div className="actions" style={{ marginTop: 8 }}><button className="button button-sm button-primary" type="button" onClick={addDocument}>Enviar</button><span className="mono" style={{ fontSize: 11 }}>{formatBytes(addFile.size)}</span></div> : null}
                  </div>
                ) : null}
                <div className="document-list">
                  {data.documents.length === 0 ? <Alert tone="info">Nenhum documento ativo.</Alert> : data.documents.map((document) => (
                    <div className="document-row" key={document.id}>
                      <div className="document-info"><div className="document-name">{document.originalName}</div><div className="document-meta"><span className="mono">{formatBytes(document.size)}</span> · {document.mimeType}</div></div>
                      <div className="document-actions">
                        <button className="button button-sm" type="button" onClick={() => downloadDocument(document)}>Baixar</button>
                        {!finalized ? <><label className="button button-sm" style={{ cursor: "pointer" }}>Substituir<input type="file" accept="application/pdf,image/png,image/jpeg" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) setReplaceFiles((current) => ({ ...current, [document.id]: file })); }} /></label>{replaceFiles[document.id] ? <button className="button button-sm button-primary" type="button" onClick={() => replaceDocument(document)}>Confirmar</button> : null}<button className="button button-sm button-danger" type="button" onClick={() => removeDocument(document)}>Remover</button></> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
