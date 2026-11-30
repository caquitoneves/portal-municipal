import type { ReactNode } from "react";
import { PortalSearch } from "./portal-search.tsx";

export interface Passo {
  href: string;
  rotulo: string;
}

/**
 * Página interna: faixa de título com o caminho das páginas percorridas
 * (PNTP 13.2, Cartilha 2026 p. 177) e, abaixo, o conteúdo.
 */
export function Interna({
  titulo,
  trilha,
  meta,
  busca = true,
  children,
}: {
  titulo: string;
  trilha: Passo[];
  meta?: ReactNode;
  busca?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <div className="faixa-titulo">
        <div className="wrap">
          <nav aria-label="Caminho da página">
            <ol className="trilha">
              <li>
                <a href="/">Início</a>
              </li>
              {trilha.map(({ href, rotulo }) => (
                <li key={href}>
                  <a href={href}>{rotulo}</a>
                </li>
              ))}
              <li>
                <span aria-current="page">{titulo}</span>
              </li>
            </ol>
          </nav>
          {meta && <p className="meta">{meta}</p>}
          <h1>{titulo}</h1>
          {busca && <PortalSearch className="campo busca-interna" />}
        </div>
      </div>
      {children}
    </>
  );
}
