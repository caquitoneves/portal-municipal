import { Button } from "@portal/ui";

/** Tela inicial do painel. No passo 2.6 vira login e escolha do órgão. */
export function Inicio() {
  return (
    <main id="conteudo" className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold">Painel do Portal Municipal</h1>
      <p className="mt-2 text-muted-foreground">Ambiente de desenvolvimento.</p>
      <Button className="mt-4" asChild>
        <a href="/api/health">Ver saúde da API</a>
      </Button>
    </main>
  );
}
