import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { AdminMembership } from "@portal/contracts";
import type { ReactNode } from "react";
import { adminApi } from "../../lib/api.ts";
import { Icone } from "../../lib/icone.tsx";
import type { NomeIcone } from "../../lib/icones-dados.ts";
import {
  resumoDiario,
  resumoLicitacoes,
  resumoProtocolo,
  resumoRadar,
  resumoTransparencia,
  type Resumo,
} from "./inicio-resumos.ts";

/**
 * Cartão de um módulo: número principal, uma linha de contexto e o link.
 * Cada cartão consulta sozinho; a falha de um não esconde os outros.
 */
function Cartao<T>({
  titulo,
  icone,
  to,
  consulta,
  resumir,
}: {
  titulo: string;
  icone: NomeIcone;
  to: "/radar" | "/transparencia" | "/diario" | "/protocolo" | "/licitacoes";
  consulta: UseQueryResult<T>;
  resumir: (dados: T) => Resumo;
}) {
  let corpo: ReactNode;
  let atencao = false;
  if (consulta.isPending) corpo = <p className="gestao-cartao-detalhe">Consultando…</p>;
  else if (consulta.isError)
    corpo = <p className="gestao-cartao-detalhe">Indisponível agora. Abra o módulo.</p>;
  else {
    const r = resumir(consulta.data);
    atencao = r.atencao ?? false;
    corpo = (
      <>
        <p className="gestao-cartao-numero">
          <strong>{r.numero}</strong> <span>{r.rotulo}</span>
        </p>
        <p className="gestao-cartao-detalhe">{r.detalhe}</p>
      </>
    );
  }
  return (
    <li>
      <Link to={to} className={"gestao-cartao" + (atencao ? " gestao-cartao-atencao" : "")}>
        <span className="gestao-cartao-titulo">
          <Icone nome={icone} />
          {titulo}
        </span>
        {corpo}
      </Link>
    </li>
  );
}

/** Quadro da Administração: o que pede atenção nos módulos de gestão. */
export function InicioGestao({ org }: { org: AdminMembership }) {
  const id = org.orgId;
  // Mesmas chaves dos módulos: abrir o módulo depois reaproveita a consulta.
  const radar = useQuery({ queryKey: ["radar", id], queryFn: () => adminApi.radar(id) });
  const cargas = useQuery({
    queryKey: ["transparency-loads", id],
    queryFn: () => adminApi.transparencyLoads(id),
  });
  const diario = useQuery({ queryKey: ["gazette", id], queryFn: () => adminApi.gazette(id) });
  const protocolo = useQuery({
    queryKey: ["protocol", id],
    queryFn: () => adminApi.protocolInbox(id),
  });
  const licitacoes = useQuery({
    queryKey: ["pncp", id],
    queryFn: () => adminApi.procurements(id),
  });

  return (
    <section className="secao inicio-gestao" aria-labelledby="inicio-gestao-title">
      <h2 id="inicio-gestao-title">Gestão municipal</h2>
      <ul className="gestao-cartoes">
        <Cartao
          titulo="Radar PNTP"
          icone="list-checks"
          to="/radar"
          consulta={radar}
          resumir={resumoRadar}
        />
        <Cartao
          titulo="Transparência"
          icone="receipt"
          to="/transparencia"
          consulta={cargas}
          resumir={resumoTransparencia}
        />
        <Cartao
          titulo="Diário Oficial"
          icone="newspaper"
          to="/diario"
          consulta={diario}
          resumir={resumoDiario}
        />
        <Cartao
          titulo="Protocolo"
          icone="files"
          to="/protocolo"
          consulta={protocolo}
          resumir={(dados) => resumoProtocolo(dados)}
        />
        <Cartao
          titulo="Licitações"
          icone="gavel"
          to="/licitacoes"
          consulta={licitacoes}
          resumir={resumoLicitacoes}
        />
      </ul>
    </section>
  );
}
