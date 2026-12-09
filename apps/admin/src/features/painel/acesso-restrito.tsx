import { Link } from "@tanstack/react-router";
import type { OrgRole } from "@portal/contracts";
import { teamRoleSchema } from "@portal/contracts";
import { Icone } from "../../lib/icone.tsx";
import { ModuleHeader } from "../module-header.tsx";

/** "A", "A ou B", "A, B ou C". */
function ouLista(itens: string[]) {
  if (itens.length < 2) return itens.join("");
  return itens.slice(0, -1).join(", ") + " ou " + itens.at(-1);
}

function eLista(itens: string[]) {
  if (itens.length < 2) return itens.join("");
  return itens.slice(0, -1).join(", ") + " e " + itens.at(-1);
}

/**
 * Tela de área fora do papel da conta. Diz qual papel dá acesso e o que fazer:
 * a Administração atribui o papel em Equipe; os demais pedem à Administração.
 */
export function AcessoRestrito({
  modulo,
  papeis,
  artigo,
  ativos,
  rotulos,
  podeGerirEquipe,
}: {
  modulo: string;
  /** Papéis que abrem a área, na ordem em que devem aparecer. */
  papeis: OrgRole[];
  /** Guia da Central de Ajuda sobre a área. */
  artigo: string;
  ativos: OrgRole[];
  rotulos: Record<OrgRole, string>;
  podeGerirEquipe: boolean;
}) {
  const atribuiveis = papeis.filter((papel) => teamRoleSchema.safeParse(papel).success);
  const quem = ouLista(papeis.map((papel) => rotulos[papel]));
  return (
    <section className="workspace module-workspace" aria-labelledby="acesso-restrito-title">
      <ModuleHeader
        id="acesso-restrito-title"
        title={modulo}
        description="Esta área não faz parte do seu papel nesta prefeitura."
      />
      <div className="acesso-restrito">
        <dl>
          <div>
            <dt>Seu papel</dt>
            <dd>{eLista(ativos.map((papel) => rotulos[papel])) || "Nenhum"}</dd>
          </div>
          <div>
            <dt>Quem acessa</dt>
            <dd>{quem}</dd>
          </div>
        </dl>
        <p>
          {podeGerirEquipe && atribuiveis.length
            ? "Para alguém da equipe cuidar desta área, atribua o papel " +
              ouLista(atribuiveis.map((papel) => rotulos[papel])) +
              " em Equipe."
            : atribuiveis.length
              ? "Se você precisa trabalhar nesta área, peça à Administração da prefeitura para incluir o papel " +
                ouLista(atribuiveis.map((papel) => rotulos[papel])) +
                " no seu acesso."
              : "Esta área é cuidada pela " + quem + "."}
        </p>
        <div className="acesso-restrito-acoes">
          {podeGerirEquipe && atribuiveis.length > 0 && (
            <Link to="/equipe" className="botao principal">
              <Icone nome="users-three" />
              Abrir Equipe
            </Link>
          )}
          <Link to="/" className="botao secundario">
            <Icone nome="house" />
            Voltar ao Início
          </Link>
          <Link to="/ajuda/$article" params={{ article: artigo }} className="botao texto">
            <Icone nome="question" />
            Ver o guia desta área
          </Link>
        </div>
      </div>
    </section>
  );
}
