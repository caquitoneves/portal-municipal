import { QueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  HeadContent,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router";
import { Convite } from "./routes/convite.tsx";
import { Inicio } from "./routes/inicio.tsx";

function screenTitle(title: string) {
  return { meta: [{ title: title + " · Portal Municipal" }] };
}

const rootRoute = createRootRoute({
  head: () => screenTitle("Painel"),
  component: () => (
    <>
      <HeadContent />
      <Outlet />
    </>
  ),
});

const inicioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  head: () => screenTitle("Início do painel"),
  component: Inicio,
});

/** ?novo=1 abre o formulário de criação; ?item=<id> abre um conteúdo (atalhos do Início). */
export type BuscaConteudo = { novo?: 1; item?: string };
const contentTitle = {
  page: "Páginas",
  news: "Notícias",
  service: "Carta de Serviços",
  "org-unit": "Estrutura organizacional",
  menu: "Menus",
};

const contentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/conteudo/$kind",
  head: ({ params }) =>
    screenTitle(
      Object.hasOwn(contentTitle, params.kind)
        ? contentTitle[params.kind as keyof typeof contentTitle]
        : "Conteúdo do site",
    ),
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
  head: () => screenTitle("Aparência do site"),
  component: () => <Inicio appearance />,
});
const transparencyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/transparencia",
  head: () => screenTitle("Transparência"),
  component: () => <Inicio transparency />,
});
const sicRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sic",
  head: () => screenTitle("e-SIC"),
  component: () => <Inicio sic />,
});
const ombudsmanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ouvidoria",
  head: () => screenTitle("Ouvidoria"),
  component: () => <Inicio ombudsman />,
});
const protocolRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/protocolo",
  head: () => screenTitle("Protocolo on-line"),
  component: () => <Inicio protocol />,
});
const pncpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/licitacoes",
  head: () => screenTitle("Licitações e PNCP"),
  component: () => <Inicio pncp />,
});
const gazetteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/diario",
  head: () => screenTitle("Diário Oficial Eletrônico"),
  component: () => <Inicio gazette />,
});
const radarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/radar",
  head: () => screenTitle("Radar PNTP"),
  component: () => <Inicio radar />,
});
const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/conta",
  head: () => screenTitle("Configurações da conta"),
  component: () => <Inicio account />,
});
const helpSearch = (search: Record<string, unknown>): { q?: string } => ({
  q: typeof search.q === "string" ? search.q.slice(0, 120) : undefined,
});

const helpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ajuda",
  validateSearch: helpSearch,
  head: () => screenTitle("Central de Ajuda"),
  component: () => <Inicio help />,
});
const helpArticleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ajuda/$article",
  validateSearch: helpSearch,
  head: () => screenTitle("Guia da Central de Ajuda"),
  component: () => <Inicio help />,
});
const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/equipe",
  head: () => screenTitle("Equipe"),
  component: () => <Inicio team />,
});
const inviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/convite",
  head: () => screenTitle("Convite para o painel"),
  component: Convite,
});
const routeTree = rootRoute.addChildren([
  inviteRoute,
  teamRoute,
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
  accountRoute,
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
