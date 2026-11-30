import { icones, iconesGov, type NomeIcone } from "./icones-dados.ts";

/** Ícone Phosphor duotone, decorativo; as duas cores vêm do tema (--ic-traco e --ic-fundo). */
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

/** Ícones de acessibilidade no padrão gov.br, monocromáticos. */
export function IconeGov({ nome }: { nome: keyof typeof iconesGov }) {
  const { viewBox, corpo } = iconesGov[nome];
  return (
    <svg
      viewBox={viewBox}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: corpo }}
    />
  );
}
