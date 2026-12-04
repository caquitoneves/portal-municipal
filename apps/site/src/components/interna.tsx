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
  resumo,
  acoes,
  busca = true,
  termoBusca,
  children,
}: {
  titulo: string;
  trilha: Passo[];
  meta?: ReactNode;
  resumo?: string;
  acoes?: readonly Passo[];
  busca?: boolean;
  termoBusca?: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className={resumo ? "faixa-titulo faixa-servico" : "faixa-titulo"}>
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
          {resumo && <p className="servico-resumo">{resumo}</p>}
          {!!acoes?.length && (
            <div className="servico-acoes">
              {acoes.map(({ href, rotulo }) => (
                <a key={href} className="servico-acao" href={href}>
                  {rotulo}
                </a>
              ))}
            </div>
          )}
          {busca && <PortalSearch className="campo busca-interna" query={termoBusca} />}
        </div>
      </div>
      {children}
    </>
  );
}
