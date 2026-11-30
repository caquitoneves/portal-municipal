# M2 — Base e site oficial

> Status: v0.3 · 30/11/2026 · deriva do `ARCHITECTURE.md` (§3 a §7, §12) e do Plano Norte.
> v0.3: o fundador autorizou o passo 2.1 em 30/11/2026, em paralelo ao lote corrigido do M1. Entram como pré-requisitos do 2.2 o Docker e o repositório fora do OneDrive; CSRF, proxy do Vite e `@node-rs/argon2` ficam definidos; a semana 1 foi redistribuída; o calendário e o segundo lote do M1 foram registrados.

## 1. Objetivo

Ter um **portal de demonstração navegável** de uma prefeitura fictícia (site público e painel do servidor), sobre a base definitiva do produto: monorepo, órgãos isolados por RLS, usuários e papéis, auditoria encadeada.

Ele serve para a primeira reunião com um controlador que responder ao diagnóstico: mostrar o site rápido e acessível, publicar uma notícia no painel e vê-la no ar em segundos.

## 2. Por que o M2 foi dividido em duas partes

A arquitetura original reunia a demonstração e a entrada em produção em um único marco. O M2a prepara a demonstração local após o monitor interno do PNCP. O M2b inicia com uma prefeitura interessada.

| Parte | O que é | Quando |
| --- | --- | --- |
| **M2a — Demonstração** | Tudo roda na máquina do fundador (Docker Compose). Prefeitura fictícia, dados de exemplo | Após o M1 e a versão mínima do monitor interno do PNCP. **Prazo: 15 dias úteis** |
| **M2b — Produção** | Terraform, AWS, Cloudflare, domínio do cliente, backups testados, MFA, LGPD documentada, primeiro órgão real | Só com uma prefeitura interessada (resposta ao diagnóstico, proposta ou contrato) |

O `ARCHITECTURE.md` §12 registra a divisão e os critérios de aceite de cada parte.

## 3. Antes de começar

**Decisão do fundador (30/11/2026):** o M2a começa agora, em paralelo ao lote corrigido do M1, pelo passo 2.1.

**Prioridade do M1:** o M1 continua congelado (só correção de erro). Quando um lote do M1 aponta erro, a correção passa na frente do M2a: o M2a para, o M1 é corrigido e o M2a volta. O M2a não toca em `apps/diag` nem em nada de que o lote dependa.

**Lotes do M1:** o lote de 10 prefeituras da Bahia precisa passar sem erro na conferência do fundador. Depois roda um segundo lote, com outras 10 cidades que a ferramenta nunca viu. Os dois têm prioridade sobre o M2a.

**Monitor do PNCP:** a versão mínima está implementada sem o envio por e-mail (SES ainda não configurado). Fica como está, aguardando a revisão do fundador; não bloqueia o M2a.

**Pré-requisitos do passo 2.2 em diante** (o 2.1 não depende deles):

1. **Docker Desktop instalado, com WSL 2** (feito em 30/11/2026: Docker 29.9.3). O Compose (Postgres, MinIO, Mailpit) e os testes de isolamento com Testcontainers dependem dele.
2. **Repositório fora do OneDrive** (feito em 30/11/2026: `C:/dev/portal-municipal`) (por exemplo, `C:\dev\portal-municipal`). Dentro do OneDrive, a sincronização trava arquivos do `node_modules` (`EBUSY`) e já derruba a suíte do M1; com cinco apps, piora. O GitHub é o backup.

**Pendências de venda, sem bloquear o 2.1:** registrar no `docs/ESTADO.md` o envio (ou a data) dos 5 e-mails do piloto e o bloco fixo semanal de vendas (por exemplo, sexta de manhã: respostas, novos diagnósticos, ajuste do texto). O código não ocupa esse bloco.

## 4. Escopo do M2a

### 4.1 Monorepo e ambiente

- Turborepo entra agora (decisão já registrada: "entra com o segundo pacote").
- `apps/api` (NestJS + Fastify), `apps/site` (Next.js 16 estável, com App Router), `apps/admin` (React + Vite + TanStack Router e Query), `packages/contracts` (Zod), `packages/ui` (shadcn/ui sobre Radix + preset Tailwind).
- `apps/diag` continua como está, sem depender dos pacotes novos.
- `infra/docker-compose.yml` com PostgreSQL 16, MinIO e Mailpit. O armazenamento de arquivos fica por trás de `platform/storage`; no desenvolvimento, o adaptador grava em pasta local (o serviço S3 local é decisão em aberto, ARCHITECTURE §14). `pnpm dev` sobe os apps; o banco sobe pelo Compose.
- CI local por script: `pnpm test`, `pnpm lint`, `pnpm typecheck`.
- **Origens locais:** site em `demo.localhost:3000`; painel no Vite, que encaminha `/api` para a API pelo proxy do próprio Vite. O painel e a API ficam na mesma origem, e o cookie de sessão pode ser `SameSite=Strict`.
- **Segurança da sessão (ARCHITECTURE §6.1):** cookie `HttpOnly`, `Secure` (exceto em `localhost`), `SameSite=Strict`, guardado no banco; rotas que alteram dados conferem o cabeçalho `Origin` (CSRF). Senhas com Argon2id pelo `@node-rs/argon2` (binário pronto, sem compilação no Windows).

### 4.2 Banco e isolamento (ARCHITECTURE §5.2, sem atalhos)

- Drizzle com migrações SQL versionadas; papéis `portal_owner` (migrações) e `portal_app` (sem `BYPASSRLS`).
- Toda tabela de negócio com `org_id`, `ENABLE` e `FORCE ROW LEVEL SECURITY` e a política por `app.org_id`.
- `withOrg(orgId, tx => …)` como única porta; o pool cru não é exportado.
- `resolve_org_by_host(host)` como `SECURITY DEFINER` com `search_path` fixo.
- Login, sessões, memberships e escolha do órgão acessam `users`, `sessions` e `memberships` exclusivamente por funções `SECURITY DEFINER` com `search_path` fixo. Cada função devolve apenas os dados necessários à sua operação e é testada com o papel `portal_app`.
- Os dois testes de isolamento do §5.2 (por tabela e varredura do `information_schema`) com Postgres real (Testcontainers).

### 4.3 Módulos da API

| Módulo | Entra no M2a | Fica para o M2b |
| --- | --- | --- |
| `orgs` | órgãos, domínios (`*.localhost`), tema, `org_modules` | verificação de domínio real, certificado |
| `identity` | login por e-mail e senha (Argon2id), sessão em cookie guardada no banco, papéis `admin`, `editor`, `publicador` e `implantacao` (Mencer); rate limit de login | MFA por TOTP, convites por e-mail |
| `audit` | eventos somente de inclusão, encadeados por SHA-256; cada publicação registra o hash do conteúdo e a verificação cobre a versão salva e a cópia pública | exportação diária para S3 com Object Lock |
| `site` | páginas (árvore, rascunho, publicação, retirada do ar, versões), notícias (imagem com texto alternativo obrigatório), menus, estrutura organizacional, Carta de Serviços | agenda e eventos, banners |
| `search` | `tsvector` com `unaccent` e `portuguese` em páginas e notícias, protegido de cortes por atender ao atalho 3 do eMAG | sinônimos |
| `support` | central de ajuda: 5 artigos em `rules/help/`, com link nas telas do painel | chamados (M5) |

Revalidação: ao publicar ou retirar do ar, a API enfileira (pg-boss) e o worker chama `POST /api/revalidate` do site com as tags do órgão descritas no `ARCHITECTURE.md` §7.

### 4.4 Site público (`apps/site`)

- `proxy.ts`: `demo.localhost:3000` → órgão pelo slug (§5.3).
- Home, páginas, notícias, Carta de Serviços, estrutura organizacional, busca, página de acessibilidade, mapa do site.
- Barra de acessibilidade do eMAG (atalhos 1 a 4, alto contraste, tamanho de fonte). O botão do VLibras fica visível e acessível desde a primeira renderização. O widget oficial carrega no acionamento.
- Um só desenho para todos os órgãos (V8, 30/11/2026). A identidade (cores oficiais, marca, brasão) é cadastrada pela Mencer na implantação, com o papel `implantacao`, a partir de `docs/implantacao/briefing.md`; a cor que não passa no AA escurece no mesmo tom, com aviso. A prefeitura não altera cores, marca nem brasão.
- Rotas fixas do PNTP (`/transparencia`, `/acesso-a-informacao`, `/ouvidoria`, `/e-sic`, `/diario-oficial`, `/legislacao`): como os módulos não existem no M2a, ficam inativas (404 e fora do menu), conforme o §5.1. Nada de página "em construção".

### 4.5 Painel (`apps/admin`)

- Login, escolha do órgão, telas de páginas, notícias, menus, estrutura organizacional e Carta de Serviços.
- Fluxo editor → publicador (enviar para revisão, publicar e retirar do ar). A retirada preserva rascunho e histórico.
- Trilha de auditoria por objeto.
- Link da central de ajuda em cada tela.

### 4.6 Prefeitura de demonstração

- Órgão fictício: **"Prefeitura Municipal de Demonstração"**, com brasão genérico criado por nós. Nunca usar nome, brasão ou dados de um município real.
- Seed com 10 páginas, 12 notícias, 8 secretarias e 15 serviços da Carta, textos de exemplo marcados como fictícios.
- Um segundo órgão de teste para provar o isolamento na demonstração.

## 5. Fora do M2a

Terraform, AWS, Cloudflare, domínio de cliente, backups, MFA, convites por e-mail, LGPD documentada (tudo isso é M2b); transparência (M3); e-SIC e ouvidoria (M4); Radar e chamados (M5); Diário e o serviço Java (M6); monitor do PNCP.

## 6. Critérios de aceitação do M2a

1. Os dois testes de isolamento passam, e uma tabela nova sem RLS faz o teste falhar.
2. Lighthouse no celular, em home, notícia e página, no build de produção com a configuração da demonstração: desempenho ≥ 95, acessibilidade = 100, boas práticas ≥ 95, SEO = 100.
3. axe sem violações nas mesmas páginas e no painel.
4. Roteiro manual só com teclado e com NVDA registrado num checklist (WCAG 2.2 AA e eMAG). Testar também o acionamento e o uso do VLibras com teclado, NVDA e rede lenta.
5. Do clique em publicar no painel até uma nova requisição à home exibir a notícia decorrem menos de 5 s, incluindo a espera na fila. Um teste comprova que publicar no órgão A não invalida o cache do órgão B.
6. Alterar um evento de auditoria direto no banco quebra a verificação da cadeia. A gravação é serializada por órgão com `pg_advisory_xact_lock` sobre o hash de `org_id`, na mesma transação. Um teste com duas publicações simultâneas no mesmo órgão confirma a integridade da cadeia.
7. Roteiro de demonstração de 5 minutos escrito em `docs/demo/roteiro-m2a.md` e gravado em GIF ou vídeo sem áudio.

## 7. Ordem dos passos

Cada passo com teste, commit em português, push e o `docs/ESTADO.md` atualizado. Parar ao fim de cada semana para o fundador ver.

| Passo | Entrega | Semana |
| --- | --- | --- |
| 2.1 | Turborepo, esqueleto dos apps e pacotes, Docker Compose, scripts de teste, lint e typecheck | 1 |
| 2.2 | Banco: papéis, migrações, `withOrg`, RLS e os testes de isolamento | 1 |
| 2.3 | `orgs` e `identity`: órgãos, sessão, papéis, rate limit | 1 |
| 2.4 | Primeiro, guarda administrativo reutilizável (sessão, órgão escolhido, vinculação e papel) e operação com `withOrg`; depois, `audit` encadeada e o módulo `site` na API (com contratos em `packages/contracts`) | 2 |
| 2.5 | `apps/site`: `proxy.ts`, layout, home, páginas, notícias, barra de acessibilidade, VLibras, tema | 2 |
| 2.6 | `apps/admin`: login, telas de conteúdo, fluxo de publicação e retirada do ar, trilha de auditoria | 3 |
| 2.7 | Revalidação por tag, busca, Carta de Serviços, estrutura organizacional | 3 |
| 2.8 | Seed da prefeitura de demonstração, central de ajuda, Lighthouse/axe, checklist manual, roteiro e gravação | 3 |

**Fim da semana 1:** medir uma página com VLibras no Lighthouse, em build de produção (a página pode ser estática, sem banco).

**Meio da semana 2:** demonstrar uma publicação de ponta a ponta (painel → API → fila → revalidação → home), com uma fatia mínima do fluxo.

**Calendário:** os 15 dias úteis contam a partir do início do 2.2, que depende do Docker e do repositório fora do OneDrive. Começando no início de dezembro, o M2a termina perto do Natal. O Plano Norte põe os diagnósticos em escala em janeiro: se correções do M1 ou o segundo lote atrasarem, o M2a cede, não os diagnósticos.

**Ordem de corte para cumprir o prazo:** versões de página, central de ajuda, Carta de Serviços, estrutura organizacional. Preservar busca mínima de páginas e notícias (atalho 3 do eMAG), isolamento, auditoria e metas de acessibilidade.
