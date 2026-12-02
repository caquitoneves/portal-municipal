import { QueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router";
import { Inicio } from "./routes/inicio.tsx";
import { Ajuda } from "./routes/ajuda.tsx";

const rootRoute = createRootRoute({ component: Outlet });

const inicioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Inicio,
});

/** ?novo=1 abre o formulário de criação; ?item=<id> abre um conteúdo (atalhos do Início). */
export type BuscaConteudo = { novo?: 1; item?: string };
const contentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/conteudo/$kind",
  component: Inicio,
  validateSearch: (busca: Record<string, unknown>): BuscaConteudo => ({
    novo: busca.novo === 1 || busca.novo === "1" ? 1 : undefined,
    item:
      typeof busca.item === "string" && /^[0-9a-f-]{36}$/i.test(busca.item)
        ? busca.item
        : undefined,
  }),
});

const appearanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/aparencia",
  component: () => <Inicio appearance />,
});
const transparencyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/transparencia",
  component: () => <Inicio transparency />,
});
const sicRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sic",
  component: () => <Inicio sic />,
});
const ombudsmanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ouvidoria",
  component: () => <Inicio ombudsman />,
});
const protocolRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/protocolo",
  component: () => <Inicio protocol />,
});
const pncpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/licitacoes",
  component: () => <Inicio pncp />,
});
const gazetteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/diario",
  component: () => <Inicio gazette />,
});
const radarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/radar",
  component: () => <Inicio radar />,
});
const helpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ajuda",
  component: Ajuda,
});
const helpArticleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ajuda/$article",
  component: Ajuda,
});
const routeTree = rootRoute.addChildren([
  inicioRoute,
  contentRoute,
  appearanceRoute,
  transparencyRoute,
  sicRoute,
  ombudsmanRoute,
  radarRoute,
  gazetteRoute,
  pncpRoute,
  protocolRoute,
  helpRoute,
  helpArticleRoute,
]);

/** Rotas do painel (definidas em código; uma tela por arquivo em `routes/`). */
export function criarRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history });
}

export function criarQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof criarRouter>;
  }
}
