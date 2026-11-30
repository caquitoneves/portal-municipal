import { QueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router";
import { Inicio } from "./routes/inicio.tsx";

const rootRoute = createRootRoute({ component: Outlet });

const inicioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Inicio,
});

const contentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/conteudo/$kind",
  component: Inicio,
});

const appearanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/aparencia",
  component: () => <Inicio appearance />,
});
const routeTree = rootRoute.addChildren([inicioRoute, contentRoute, appearanceRoute]);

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
