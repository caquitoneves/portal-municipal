import type { SiteState } from "@portal/contracts";
import { Icone } from "../../lib/icone.tsx";
import type { NomeIcone } from "../../lib/icones-dados.ts";

/**
 * Situação sempre visível, com texto, cor e ícone (nada que pareça caixa de
 * marcar): Rascunho (lápis), Em revisão (relógio), No site (globo).
 */
const situacoes: Record<SiteState, { rotulo: string; icone: NomeIcone }> = {
  draft: { rotulo: "Rascunho", icone: "pencil-simple" },
  review: { rotulo: "Em revisão", icone: "clock" },
  published: { rotulo: "No site", icone: "globe" },
};

export function Situacao({ state }: { state: SiteState }) {
  const { rotulo, icone } = situacoes[state];
  return (
    <span className={"situacao situacao-" + state}>
      <Icone nome={icone} />
      {rotulo}
    </span>
  );
}

/** Etiqueta neutra para outros estados (ex.: "Mudanças não publicadas"). */
export function Etiqueta({ texto, icone = "pencil-simple" }: { texto: string; icone?: NomeIcone }) {
  return (
    <span className="situacao situacao-draft">
      <Icone nome={icone} />
      {texto}
    </span>
  );
}
