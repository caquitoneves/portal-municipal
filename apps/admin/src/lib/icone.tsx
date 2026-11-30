import { icones, type NomeIcone } from "./icones-dados.ts";

/** Ícone Phosphor duotone, decorativo; cores do tema (--ic-traco e --ic-fundo). */
export function Icone({ nome, className = "ic" }: { nome: NomeIcone; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: icones[nome] }}
    />
  );
}
