import type { SiteKind, SiteState } from "@portal/contracts";

export const modules = [
  {
    kind: "page",
    label: "Páginas",
    createLabel: "Nova página",
    description: "Organize o conteúdo institucional do portal.",
  },
  {
    kind: "news",
    label: "Notícias",
    createLabel: "Nova notícia",
    description: "Escreva, revise e publique notícias do município.",
  },
  {
    kind: "menu",
    label: "Menus",
    createLabel: "Novo menu",
    description: "Organize os links de navegação publicados no site.",
  },
  {
    kind: "org-unit",
    label: "Estrutura organizacional",
    createLabel: "Nova unidade",
    description: "Cadastre secretarias e outras unidades do município.",
  },
  {
    kind: "service",
    label: "Carta de Serviços",
    createLabel: "Novo serviço",
    description: "Registre como o cidadão pode solicitar cada serviço.",
  },
] as const satisfies readonly {
  kind: SiteKind;
  label: string;
  createLabel: string;
  description: string;
}[];

export const states: Record<SiteState, string> = {
  draft: "Rascunho",
  review: "Em revisão",
  published: "Publicado",
};

export const unitFields = [
  { name: "responsible", label: "Responsável", max: 180 },
  { name: "address", label: "Endereço", max: 2000 },
  { name: "hours", label: "Horário", max: 180 },
  { name: "contact", label: "Contato", max: 2000 },
] as const;

export const serviceFields = [
  { name: "requirements", label: "Requisitos", max: 2000 },
  { name: "steps", label: "Etapas", max: 2000 },
  { name: "deadline", label: "Prazo", max: 180 },
  { name: "channel", label: "Canal de atendimento", max: 2000 },
  { name: "cost", label: "Custo", max: 180 },
] as const;

export function makeSlug(title: string) {
  return title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-$/, "");
}

export const displayDate = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Fortaleza",
});
