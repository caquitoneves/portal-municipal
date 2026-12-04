import { Icone } from "./icone.tsx";

/** Busca do portal (atalho 3 do eMAG aponta para o campo #busca). */
export function PortalSearch({
  className = "campo",
  dica,
  query,
}: {
  className?: string;
  /** id do texto de ajuda abaixo do campo, lido junto com o rótulo. */
  dica?: string;
  query?: string;
}) {
  return (
    <form className={className} role="search" action="/busca">
      <label className="sr-only" htmlFor="busca">
        Buscar serviços, páginas e notícias
      </label>
      <Icone nome="magnifying-glass" />
      <input
        id="busca"
        name="q"
        type="search"
        defaultValue={query}
        placeholder="Digite o serviço desejado"
        aria-describedby={dica}
        maxLength={100}
        required
      />
      <button type="submit">Buscar</button>
    </form>
  );
}
