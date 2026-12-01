import type { Appearance } from "@portal/contracts";

/**
 * Marca oficial (brasão e nome num só arquivo); sem ela, o brasão com o nome em texto.
 * No cabeçalho claro, quando há a versão para fundo escuro, ela vai junto e só aparece
 * no alto contraste (fundo preto): a marca colorida em tons de cinza fica ilegível ali.
 * As duas imagens têm o mesmo texto alternativo; a escondida sai da árvore de acessibilidade.
 */
export function Marca({
  appearance,
  name,
  fundoEscuro = false,
}: {
  appearance: Appearance;
  name: string;
  fundoEscuro?: boolean;
}) {
  const marca = fundoEscuro ? (appearance.marcaEscura ?? appearance.marca) : appearance.marca;
  const alt = name + ", página inicial";
  if (marca) {
    const placa = fundoEscuro && !appearance.marcaEscura;
    const contraste = !fundoEscuro ? appearance.marcaEscura : undefined;
    return (
      <a className={"marca" + (placa ? " marca-placa" : "")} href="/">
        {/* Cabeçalho: primeira tela, baixa primeiro. Rodapé: longe da dobra, só quando chegar perto. */}
        <img
          className="marca-imagem"
          src={"/api/media/" + marca.assetId}
          alt={alt}
          height={58}
          {...(fundoEscuro
            ? { loading: "lazy" as const }
            : { fetchPriority: "high" as const, loading: "eager" as const })}
        />
        {contraste && (
          <img
            className="marca-imagem marca-contraste"
            src={"/api/media/" + contraste.assetId}
            alt={alt}
            height={58}
            loading="lazy"
          />
        )}
      </a>
    );
  }
  return (
    <a className="marca" href="/">
      {appearance.brasao ? (
        <img className="brasao" src={"/api/media/" + appearance.brasao.assetId} alt="" />
      ) : null}
      <strong>{name}</strong>
    </a>
  );
}
