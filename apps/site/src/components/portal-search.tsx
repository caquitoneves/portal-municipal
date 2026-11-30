import { Icone } from "./icone.tsx";

/** Busca do portal (atalho 3 do eMAG aponta para o campo #busca). */
export function PortalSearch({ className = "campo" }: { className?: string }) {
  return (
    <form className={className} role="search" action="/busca">
      <label className="sr-only" htmlFor="busca">
        Buscar serviços, páginas e notícias
      </label>
      <input
        id="busca"
        name="q"
        type="search"
        placeholder="Ex.: IPTU, matrícula"
        maxLength={100}
        required
      />
      <button type="submit">
        <Icone nome="magnifying-glass" />
        <span>Buscar</span>
      </button>
    </form>
  );
}
