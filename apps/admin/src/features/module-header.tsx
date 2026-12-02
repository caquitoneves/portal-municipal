import type { ReactNode } from "react";

export function ModuleHeader({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="module-hero">
      <div>
        <h1 id={id}>{title}</h1>
        <p>{description}</p>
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
