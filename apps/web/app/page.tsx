"use client";

import Link from "next/link";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { ApiError, createRequest, translateApiError } from "../lib/api-client";
import { Alert, formatBytes, PageHeading } from "../components/ui";

export default function HomePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ id: string; accessToken: string } | null>(null);
  const [copied, setCopied] = useState<"id" | "token" | null>(null);

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    const selected = Array.from(event.target.files || []);
    if (selected.length + files.length > 5) {
      setError("O máximo permitido é de 5 arquivos.");
      event.target.value = "";
      return;
    }
    for (const file of selected) {
      if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type)) {
        setError("Envie apenas arquivos PDF, PNG ou JPEG.");
        event.target.value = "";
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError(`O arquivo ${file.name} excede 10 MB.`);
        event.target.value = "";
        return;
      }
    }
    setFiles((current) => [...current, ...selected].slice(0, 5));
    event.target.value = "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    for (const file of files) formData.append("files", file);
    try {
      const created = await createRequest(formData);
      setResult({ id: created.id, accessToken: created.accessToken });
      formElement.reset();
      setFiles([]);
    } catch (caught) {
      setError(caught instanceof ApiError ? translateApiError(caught) : "Não foi possível enviar a solicitação.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copy(kind: "id" | "token", value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1800);
  }

  if (result) {
    return (
      <div>
        <PageHeading eyebrow="Solicitação registrada" title="Recebemos sua solicitação" description="Guarde os dados abaixo para acompanhar o andamento." />
        <section className="card" style={{ maxWidth: 760 }}>
          <div className="card-body confirm-grid">
            <Alert tone="warning"><strong>Atenção:</strong> o token de consulta é exibido uma única vez. Copie e guarde-o em local seguro.</Alert>
            <div className="confirm-block">
              <small>Identificador</small>
              <div className="confirm-value"><code>{result.id}</code><button className="button button-sm" type="button" onClick={() => copy("id", result.id)}>{copied === "id" ? "Copiado" : "Copiar"}</button></div>
            </div>
            <div className="confirm-block">
              <small>Token de Consulta</small>
              <div className="confirm-value"><code>{result.accessToken}</code><button className="button button-sm" type="button" onClick={() => copy("token", result.accessToken)}>{copied === "token" ? "Copiado" : "Copiar"}</button></div>
            </div>
            <div className="actions"><Link className="button button-primary" href={`/consulta?id=${encodeURIComponent(result.id)}`}>Ir para Consulta</Link></div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div>
      <PageHeading eyebrow="Operação" title="Nova Solicitação" description="Informe os dados do solicitante e anexos necessários." />
      <form className="card" onSubmit={submit}>
        <div className="card-header"><h2>Dados da solicitação</h2></div>
        <div className="card-body">
          {error ? <Alert>{error}</Alert> : null}
          <div className="form-grid">
            <div className="field"><label htmlFor="name">Nome</label><input id="name" name="name" placeholder="Nome do responsável pela obra" minLength={2} maxLength={100} required /></div>
            <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" placeholder="responsavel@empresa.com.br" maxLength={254} required /></div>
            <div className="field"><label htmlFor="phone">Telefone</label><input id="phone" name="phone" placeholder="(11) 99999-9999" required /></div>
            <div className="field full"><label htmlFor="description">Descrição da necessidade</label><textarea id="description" name="description" placeholder="Informe a necessidade de locação: estacas prancha, blindagens de vala, dimensões da escavação, prazo da obra e endereço da operação." minLength={10} maxLength={2000} required /></div>
            <div className="field full">
              <label htmlFor="files">Documentos</label>
              <div className="file-drop">
                <input id="files" type="file" accept="application/pdf,image/png,image/jpeg" multiple onChange={selectFiles} disabled={files.length >= 5} />
                <div className="file-list">
                  {files.map((file, index) => (
                    <div className="file-row" key={`${file.name}-${file.size}-${index}`}>
                      <span>{file.name} <span className="file-meta">· {formatBytes(file.size)}</span></span>
                      <button className="button button-sm button-danger" type="button" onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remover</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="actions" style={{ marginTop: 18 }}><button className="button button-primary" type="submit" disabled={submitting}>{submitting ? "Enviando..." : "Enviar Solicitação"}</button></div>
        </div>
      </form>
    </div>
  );
}
