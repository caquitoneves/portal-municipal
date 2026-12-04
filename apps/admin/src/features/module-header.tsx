import type { ReactNode } from "react";

export function ModuleHeader({
  id,
  title,
  description,
  demo,
  children,
}: {
  id: string;
  title: string;
  description: string;
  demo?: string;
  children?: ReactNode;
}) {
  return (
    <header className={demo ? "gestao-cabecalho" : "module-hero"}>
      <div>
        <h1 id={id}>{title}</h1>
        <p>{description}</p>
        {demo && <p className="gestao-demo">{demo}</p>}
      </div>
      {children}
    </header>
  );
}

export function ModuleLoading({ children = "Carregando módulo…" }: { children?: ReactNode }) {
  return (
    <div className="module-loading" role="status">
      <span className="module-loading-indicator" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
