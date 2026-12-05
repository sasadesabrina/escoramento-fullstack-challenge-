import Link from "next/link";

export function Header() {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand" href="/" aria-label="Página inicial">
          <span className="brand-mark">E</span>
          <span>
            <strong>Escoramento.com</strong>
            <small>Locação de Equipamentos &amp; Solicitações</small>
          </span>
        </Link>
        <nav className="nav-links" aria-label="Navegação principal">
          <Link href="/">Nova Solicitação</Link>
          <Link href="/consulta">Consultar Solicitação</Link>
          <Link href="/admin">Área Administrativa</Link>
        </nav>
      </div>
    </header>
  );
}
