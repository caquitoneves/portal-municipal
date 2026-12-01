# PROJECT_STRUCTURE.md — Portal Municipal

> Status: v0.2 · 01/12/2026 · alinhado ao `ARCHITECTURE.md` v0.6. As entradas D1 a D7 indicam estrutura planejada.
> Diz onde cada coisa fica e quais dependências são permitidas.

## 1. Árvore

```
portal/
├─ apps/
│  ├─ diag/                         M1: CLI do diagnóstico de venda (pnpm diag <url>), Playwright + rules/pntp
│  ├─ site/                         Next.js 16: sites públicos de todos os órgãos
│  │  ├─ src/proxy.ts               Host → órgão; reescreve para /[org]/...
│  │  ├─ src/app/[org]/             rotas públicas (fixas para os itens do PNTP)
│  │  │  ├─ layout.tsx              tema, navegação e barra de acessibilidade
│  │  │  ├─ page.tsx                home
│  │  │  ├─ [...path]/page.tsx       páginas, notícias, busca e acessibilidade
│  │  │  ├─ /servicos               Carta de Serviços em [...path]/page.tsx
│  │  │  ├─ /estrutura-organizacional  unidades em [...path]/page.tsx
│  │  │  ├─ legislacao/             atos (produção do Diário)
│  │  │  ├─ diario-oficial/         edições e verificação (D4)
│  │  │  ├─ protocolo/             requerimento e acompanhamento (D7)
│  │  │  ├─ transparencia/          consultas e exportações (D1)
│  │  │  ├─ acesso-a-informacao/    itens da LAI, e-SIC (D2)
│  │  │  ├─ ouvidoria/              (D3)
│  │  │  └─ not-found.tsx           conteúdo público ausente
│  │  ├─ src/app/api/media/[id]/    lê imagem publicada pelo host atual
│  │  ├─ src/app/api/revalidate/    recebe da fila a publicação e expira tags do órgão
│  │  ├─ src/components/            layout, barra de acessibilidade, blocos de conteúdo
│  │  ├─ src/appearance.ts          tema e identidade publicados pelo órgão
│  │  ├─ src/portal-context.ts      perfil resolvido pelo proxy, por requisição
│  │  └─ src/site-api.ts            cliente da API pública (tipado por @portal/contracts)
│  │
│  ├─ admin/                        React + Vite: painel do servidor público
│  │  └─ src/
│  │     ├─ routes/                 login, seleção do órgão, navegação e central de ajuda
│  │     ├─ features/site/          conteúdo, editor em blocos, versões e auditoria
│  │     ├─ features/appearance/    configuração e publicação da identidade visual
│  │     └─ lib/api.ts              cliente da API administrativa
│  │
│  └─ api/                          NestJS: API pública, administrativa e worker
│     ├─ src/
│     │  ├─ main.ts                 sobe API e worker (separáveis depois)
│     │  ├─ app.module.ts
│     │  ├─ platform/               infraestrutura, sem regra de negócio
│     │  │  ├─ config/              ambiente validado por Zod
│     │  │  ├─ db/
│     │  │  │  ├─ with-org.ts       pool privado; withOrg(orgId, fn) para dados do órgão
│     │  │  │  ├─ setup.ts          provisão administrativa e migrações via scripts/db-prepare.ts
│     │  │  │  ├─ schema/           Drizzle, um arquivo por módulo
│     │  │  │  └─ migrations/       SQL versionado (tabelas, RLS, papéis, funções)
│     │  │  ├─ queue/               pg-boss: envio transacional, revalidação e job de PDF do D4 no worker
│     │  │  ├─ storage/             interface única: pasta local (dev) e S3 (produção)
│     │  │  ├─ mail/                adaptador de e-mail
│     │  │  ├─ documents/           cliente HTTP do services/documentos
│     │  │  └─ auth/                sessão, MFA, guardas, contexto (usuário, órgão, papel)
│     │  └─ modules/
│     │     ├─ orgs/  identity/  audit/  search/  site/  appearance/   M2a
│     │     ├─ support/  (central de ajuda M2a; chamados em produção)
│     │     ├─ transparency/ (importers/)                 D1; adaptadores de fornecedor em produção
│     │     ├─ foi/  ombudsman/                           D2 e D3
│     │     ├─ pntp/                                      D6
│     │     ├─ gazette/                                   D4; job de PDF no worker
│     │     ├─ protocol/                                  D7
│     │     ├─ acts/                                      produção do Diário
│     │     └─ sources/  (adaptadores: pntp, leitura PNCP, envio PNCP (D5), siconfi)
│     └─ test/
│        ├─ integration/            Postgres real
│        └─ isolation/              RLS por tabela
│
├─ services/
│  └─ documentos/                   Spring Boot (Java 21, Maven), entra com o Diário em produção
│     └─ src/main/java/br/portal/documentos/
│        ├─ render/                 HTML → PDF/A (OpenHTMLtoPDF + PDFBox)
│        ├─ validate/               veraPDF
│        ├─ sign/                   PAdES (EU DSS)
│        └─ verify/                 verificação de assinatura
│
├─ packages/
│  ├─ contracts/                    Zod: esquemas e tipos da API (fonte única)
│  └─ ui/                           componentes React acessíveis + preset Tailwind
│
├─ rules/                           dados versionados
│  ├─ pntp/2026.yaml                critérios do ciclo, validados por Zod
│  ├─ pntp/resultados/2026.csv      resultado oficial de todos os órgãos (dados abertos do Radar)
│  ├─ deadlines/                    prazos LAI (D2) e Lei 13.460 (D3)
│  └─ holidays/                     feriados para D2 e D3; calendários municipais por órgão no banco
│
├─ infra/
│  ├─ docker-compose.yml            Postgres, MinIO, Mailpit
│  └─ terraform/                    (M2b)
│
├─ docs/  ARCHITECTURE.md  PROJECT_STRUCTURE.md  EXECUTION_PLAN.md  adr/  specs/  milestones/
│  └─ api/transparencia-leiaute.md  referência do formato externo adotado no D1 (planejado)
├─ .claude/                         skills e revisores do Claude Code
└─ .github/workflows/ci.yml
```

## 2. Regras de dependência

| De | Pode importar | Não pode importar |
| --- | --- | --- |
| `apps/site` | `@portal/contracts`, `@portal/ui` | `apps/api`, banco, segredos |
| `apps/admin` | `@portal/contracts`, `@portal/ui` | `apps/api`, banco |
| `apps/api/modules/X` | `platform/*` (exceto `db/setup.ts`), o `index.ts` de outro módulo, `@portal/contracts` | arquivos internos de outro módulo, `@portal/ui` |
| `apps/api/platform` | `@portal/contracts` | `modules/*` |
| `packages/contracts` | `zod` | qualquer outro pacote do repositório |
| `packages/ui` | React, Radix, Tailwind | `@portal/contracts`, apps |
| `services/documentos` | nada do repositório TS; contrato HTTP descrito em `docs/api/documentos.md` | |

As regras são verificadas por `dependency-cruiser` em `pnpm check`.

## 3. Convenções

- **Idioma:** código e identificadores em inglês; interface, rotas públicas e documentação em português.
- **Arquivos:** `kebab-case.ts`. Componentes React em `kebab-case.tsx` com export nomeado.
- **Testes:** `*.spec.ts` ao lado do código; integração em `apps/api/test/`.
- **Datas:** `timestamptz` no banco, ISO 8601 na API, fuso do órgão (`America/Sao_Paulo` por padrão) na exibição.
- **Erros:** exceções de domínio tipadas, traduzidas para HTTP num filtro global com corpo `{ code, message }`.
- **Ids:** UUID v7 gerado no banco.
