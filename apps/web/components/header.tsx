"use client";

import { useState } from "react";
import Link from "next/link";

export function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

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
        <div className="mobile-nav">
          <button
            className="mobile-nav-toggle"
            type="button"
            aria-expanded={isMenuOpen}
            aria-label={isMenuOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"}
            aria-controls="mobile-navigation"
            onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
          >
            {isMenuOpen ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
          {isMenuOpen && (
            <nav id="mobile-navigation" className="mobile-nav-panel" aria-label="Navegação mobile">
              <Link href="/" onClick={() => setIsMenuOpen(false)}>Nova Solicitação</Link>
              <Link href="/consulta" onClick={() => setIsMenuOpen(false)}>Consultar Solicitação</Link>
              <Link href="/admin" onClick={() => setIsMenuOpen(false)}>Área Administrativa</Link>
            </nav>
          )}
        </div>
      </div>
    </header>
  );
}
