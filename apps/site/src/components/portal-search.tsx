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
      <button type="submit">Buscar</button>
    </form>
  );
}
