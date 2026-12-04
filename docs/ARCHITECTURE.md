# ARCHITECTURE.md — Portal Municipal

> Status: v0.6 · 01/12/2026 · alinhado ao Plano Norte 2.3 e à revisão de dezembro aprovada pelo fundador · nome do produto provisório
> Produto: pacote para prefeituras e câmaras pequenas com site oficial, Diário Oficial eletrônico, Portal da Transparência, e-SIC e ouvidoria, e Painel PNTP, num único sistema multi-órgão.
> Documento de produto: "Definição do Produto — Portal Municipal" (doc no Claude).

---

## 1. Objetivo técnico

Ter o portal municipal que o avaliador do PNTP, o cidadão e o servidor público elogiam:

- **O cidadão encontra o que procura:**
  - toda página pública fica dentro das metas de Core Web Vitals para visitantes reais (§7);
  - a busca entende português sem acento;
  - os dados baixam em formato aberto.
- **O avaliador marca "atende":**
  - cada critério do PNTP tem um lugar fixo e previsível no portal;
  - o Radar mostra a nota estimada e o que falta antes da avaliação, sem prometer nota ou selo.
- **O servidor publica sem ajuda:** o painel é simples, com rascunho, revisão e histórico.
- **O tribunal confia:**
  - o Diário é PDF/A assinado em ICP-Brasil e não muda depois de publicado;
  - tudo tem trilha de auditoria.

## 2. Princípios

1. **Um código, muitos órgãos.** Cada prefeitura ou câmara é um `org` isolado no banco por RLS. Nada é customizado por cliente no código; o que varia é configuração (tema, menus, módulos ativos).
2. **Publicado é imutável.**
   - Edições do Diário nunca mudam: correção é errata, que é outra matéria numa nova edição.
   - Páginas e atos guardam todas as versões.
3. **Regras são dados.** Critérios do PNTP, prazos da LAI e da Lei 13.460, feriados e tipos de ato ficam em `rules/`, versionados por ano ou norma. Mudou a regra, nasce uma versão nova, e a antiga continua valendo para o que foi feito com ela.
4. **Acessibilidade e desempenho barram entrega.** WCAG 2.2 AA e eMAG 3.1 são requisitos, não melhorias: o CI bloqueia o que piorar.
5. **Dados no Brasil e mínimo de dados pessoais.** LGPD desde a primeira tabela.
6. **Sem dependência de serviço pago para funcionar.** Carimbo do tempo, SMS e similares entram por adaptadores. O sistema funciona sem eles.

## 3. Stack

| Parte | Tecnologia | Por quê |
| --- | --- | --- |
| Linguagens | TypeScript (strict, ESM) e Java 21 | TS em tudo que é web e regra; Java só onde as melhores bibliotecas de PDF e assinatura estão |
| Monorepo | pnpm workspaces e Turborepo | Builds e testes incrementais com cache |
| Sites públicos | Next.js 16 estável (App Router), React, Tailwind CSS | Páginas pré-renderizadas por órgão e revalidadas por tag quando algo é publicado |
| Painel administrativo | React com Vite, TanStack Router e TanStack Query | SPA atrás de login, sem SEO; build estática servida pela CDN |
| Componentes | `packages/ui`: shadcn/ui sobre Radix | Acessíveis de fábrica e compartilhados entre site e painel |
| API | NestJS (Fastify), Zod nos contratos | Tipos compartilhados com os fronts via `packages/contracts` |
| Banco | PostgreSQL 16, Drizzle ORM com `pg` (node-postgres), RLS por `org_id` | Isolamento no próprio banco; busca full-text em português com `unaccent` |
| Filas | pg-boss (no mesmo Postgres) | Importações, PDF, e-mails, prazos e revalidação sem mais uma infraestrutura |
| Documentos | Spring Boot 3, OpenHTMLtoPDF e PDFBox (PDF/A), veraPDF (validação), EU DSS (assinatura PAdES) | O melhor ecossistema aberto de PDF/A e assinatura avançada. Entra só com o Diário (M6, ou antes se o primeiro cliente precisar); até lá tudo roda em Node |
| Arquivos | S3 (MinIO no desenvolvimento) | Anexos, PDFs do Diário, arquivos importados |
| E-mail | SES (Mailpit no desenvolvimento) por adaptador | Notificações do e-SIC e da ouvidoria |
| Borda | Cloudflare: CDN, WAF, DDoS e domínios dos clientes (Cloudflare for SaaS) | O domínio `.gov.br` do órgão aponta para nós com HTTPS automático |
| Hospedagem | AWS São Paulo (`sa-east-1`): ECS Fargate, RDS PostgreSQL com PITR | Dados no Brasil, backup com restauração para qualquer ponto no tempo |
| Observabilidade | pino (logs JSON), OpenTelemetry, Sentry, página pública de status | |
| Testes | Vitest, Testcontainers (Postgres real), Playwright, axe-core, Lighthouse CI, JUnit 5 | |

**Turborepo:** entrou no passo 2.1 do M2a (30/11/2026), com o segundo pacote do monorepo, como previsto. `pnpm test`, `pnpm lint` e `pnpm typecheck` rodam pelo Turborepo em todos os pacotes; `apps/diag` e `apps/pncp` seguem sem depender dos pacotes novos.

**Pacotes auxiliares da stack (aprovados pelo fundador em 30/11/2026, passo 2.1):** `@nestjs/platform-fastify`, `reflect-metadata` e `rxjs` (exigidos pelo NestJS com Fastify); `@vitejs/plugin-react`, `@tailwindcss/vite` e `@tailwindcss/postcss` (React e Tailwind no Vite e no Next); `clsx`, `tailwind-merge`, `class-variance-authority` e `@radix-ui/react-slot` (base dos componentes shadcn/ui); `eslint-plugin-react-hooks` (lint do React). Os componentes React são testados com `react-dom/server`, sem testing-library nem jsdom. A API compila com `tsc` (decorators do NestJS), sem SWC. Versões fixas no `package.json`, escolhidas com pelo menos duas semanas de publicadas.

**Editor do painel (2.6):** `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit` e `@tiptap/extension-table`, na versão 3.34.0 (publicada em 13/11/2026). O editor usa apenas blocos e marcas aceitos pelo contrato e envia JSON estruturado. **Aprovado pelo fundador em 30/11/2026**, com uma condição: antes do 2.7, a conversão do editor para o formato da API ganha testes (formatação, listas, links, imagem com texto alternativo e colagem vinda do Word).

**Pacotes auxiliares do banco e dos testes do M2a:** `pg` e `@types/pg` para o driver do Drizzle, e `@testcontainers/postgresql` para os testes com PostgreSQL real. O pin acompanha a versão estável mais recente que já tenha duas semanas de publicação.

**Leitura de PDF no M1 (decisão de 29/11/2026):** `apps/diag` usa `pdfjs-dist` (pdf.js, build `legacy` para Node) para extrair o texto dos PDFs do RREO e conferir os anexos, só a camada de texto, sem canvas nativo. Isso não muda a decisão de usar Java/PDFBox para *gerar* e assinar o Diário (M6).

**Essenciais pendentes no M1 (correção de 29/11/2026, aprovada pelo fundador):** o percentual de essenciais do CSV oficial do PNTP conta **itens de verificação** (38 em 2026, dos 12 critérios essenciais do Executivo; Cartilha PNTP 2026, p. 39), não critérios. O relatório diz "N itens de verificação essenciais pendentes (de 38)" e não lista quais, porque o CSV não informa. Corrige um erro da spec original do M1, que falava em critérios.

**Visualização local no M1 (decisão de 29/11/2026, pedida pelo fundador):** cada diagnóstico grava também `relatorio.html` e `resumo.json`, e `out/index.html` lista todos. `pnpm diag:ver` serve `out/` com `node:http` em 127.0.0.1, só GET/HEAD, preso à pasta `out/`. É uma ferramenta de leitura na máquina do fundador, não o site, a API nem o painel do M2.

**Origem da página inicial no M1:** a coleta usa o endereço HTTP(S) final. Se ele ficar fora do domínio do município e dos domínios de fornecedores reconhecidos em `rules/plataformas.yaml`, a disponibilidade do site e as verificações dependentes ficam como não verificadas, mesmo que o destino responda HTTP 200.

**OCR no M1 (decisão de 29/11/2026, aprovada pelo fundador):** as páginas do RREO sem texto legível (escaneadas, só com o carimbo do Diário ou com fonte sem mapeamento Unicode) passam por OCR com `tesseract.js` (JavaScript/WASM, sem binário nativo), modelo de português `por`. As páginas são renderizadas pelo pdf.js dentro do Chromium do próprio Playwright, numa página sem rede (só a origem local que serve o pdf.js e o PDF), sem a dependência nativa `canvas`. O modelo é baixado uma vez do CDN padrão do tesseract.js (jsDelivr) para `.cache/tesseract`. O texto de cada página fica em `.cache/ocr`, chaveado pelo hash do PDF. Tempo medido em Piatã (escala 3,5, cerca de 3,5 s por página): 2 min 10 s para as 34 páginas ilegíveis do RREO do 6º bim. 2025 sem cache; diagnóstico completo do município em 1 min 16 s com 20 páginas novas de OCR; com cache, milissegundos. Regras: a presença de um anexo achado por OCR conta como prova; a ausência, quando há página lida por OCR, fica "não verificado", porque o OCR pode errar o cabeçalho (achado real: "RREO - Anes 7" na p. 15 desse PDF).

**Fora, de propósito:**

- Angular, porque teríamos dois frameworks de front;
- Python, porque a assinatura vai para o Java;
- Elasticsearch, porque o Postgres basta até centenas de órgãos;
- microsserviços além do de documentos;
- Kubernetes.

## 4. Visão geral

```
            cidadão / avaliador                      servidor público
                    │                                        │
          ┌─────────▼─────────┐                    ┌─────────▼─────────┐
          │ Cloudflare (CDN,  │                    │ Cloudflare (CDN)  │
          │ WAF, domínios)    │                    │                   │
          └─────────┬─────────┘                    └─────────┬─────────┘
          ┌─────────▼─────────┐                    ┌─────────▼─────────┐
          │ apps/site         │                    │ apps/admin        │
          │ Next.js           │                    │ React + Vite      │
          │ (resolve o órgão  │                    │ (estático)        │
          │  pelo Host)       │                    │                   │
          └─────────┬─────────┘                    └─────────┬─────────┘
                    │ GET /public/*                          │ /admin/*  (sessão)
                    └──────────────────┬─────────────────────┘
                             ┌─────────▼─────────┐        ┌──────────────────────┐
                             │ apps/api          │ HTTP   │ services/documentos  │
                             │ NestJS            ├───────►│ Spring Boot          │
                             │ API + worker      │ interno│ PDF/A, validação,    │
                             └───┬─────────┬─────┘        │ assinatura, verific. │
                                 │         │              └──────────────────────┘
                       ┌─────────▼──┐  ┌───▼──────┐
                       │ PostgreSQL │  │ S3       │
                       │ RLS, filas │  │ arquivos │
                       └────────────┘  └──────────┘
```

- O **site** só lê, pela API pública com cache; não fala direto com o banco.
- O **painel** escreve pela API administrativa, com sessão e papel.
- Ao publicar, a API enfileira a revalidação, e o worker chama `POST /api/revalidate` do site com as tags afetadas.
- O **serviço de documentos** não tem banco nem acesso à internet. Recebe bytes e devolve bytes ou um laudo, autenticado por token interno.

## 5. Multi-órgão

### 5.1 Modelo

- **`orgs`:** cada órgão, com tipo (`prefeitura`, `camara`, `autarquia`, `consorcio`), nome oficial, CNPJ, município (código IBGE), UF, brasão, tema, módulos ativos e plano.
- **`org_domains`:** domínios do órgão, com status de verificação e de certificado. Um é o principal; os outros redirecionam para ele com 301.
- **`users`:** contas, globais. Cada `membership` liga um usuário a um órgão com um papel:

| Papel | Pode |
| --- | --- |
| `admin` | tudo no órgão, inclusive usuários e módulos; na aparência, só capa, serviços em destaque, temas, campanhas e contatos |
| `implantacao` | perfil interno da Mencer: tudo do `admin` e, só ele, as cores oficiais, a marca, o brasão e os links da barra (decisão do fundador, 30/11/2026) |
| `editor` | criar e editar conteúdo; enviar para revisão |
| `publicador` | aprovar e publicar conteúdo e matérias do Diário |
| `diario_responsavel` | fechar e assinar edições do Diário |
| `sic` | atender pedidos do e-SIC |
| `ouvidor` | atender manifestações da ouvidoria |
| `transparencia` | importar e conferir dados financeiros |

  A equipe da plataforma tem um papel global `platform_staff`, que só funciona com sessão de suporte registrada em auditoria.

- **Módulos por plano:** `org_modules` guarda os módulos ativos de cada órgão. Na API, um guard `@RequiresModule('transparency')` devolve 404 para módulo inativo; no site, a rota do módulo inativo não existe (404) e o menu não mostra o link; no Radar, critério de módulo inativo aparece como "fora do contrato", nunca como atendido. Um cliente só site não vê `/transparencia` nossa: se ele usa a de outro fornecedor, entra o modo link (§6.5).

### 5.2 Isolamento

1. Toda tabela de negócio tem `org_id`, `ENABLE` e `FORCE ROW LEVEL SECURITY` e a política `org_id = NULLIF(current_setting('app.org_id', true), '')::uuid` em `USING` e `WITH CHECK`. Sem contexto, a leitura não devolve linhas e a escrita é bloqueada.
2. A aplicação conecta com o papel `portal_app`, sem `BYPASSRLS`. Migrações rodam com `portal_owner`.
3. Todo acesso passa por `withOrg(orgId, tx => ...)`, que abre a transação e faz `set_config('app.org_id', orgId, true)`. O pool cru não é exportado. No desenvolvimento, `portal_admin` provisiona os papéis e os esquemas `portal` e `portal_migrations`. `portal_owner` aplica o SQL versionado pelo Drizzle. `portal_app` tem somente as permissões explícitas de execução.
4. Na API pública, o `orgId` vem do domínio. Na administrativa, vem da sessão e do órgão escolhido, conferido contra a `membership`. Nunca vem do corpo da requisição.
5. O teste de isolamento cria dois órgãos e, para cada tabela registrada, prova que um não lê nem escreve no outro. Um segundo teste varre o `information_schema` e falha se existir tabela com `org_id` fora da lista, sem `FORCE ROW LEVEL SECURITY` ou sem política: tabela nova não passa no CI sem entrar no isolamento.
6. `orgs` e `org_domains` são globais. A resolução pública passa por `resolve_org_by_host(host)`, função `SECURITY DEFINER` com `search_path` fixo. Login, sessão, memberships e escolha do órgão acessam `users`, `sessions` e `memberships` exclusivamente por funções `SECURITY DEFINER` com `search_path` fixo. Cada função devolve apenas os dados necessários, e cada uma é testada com `portal_app`.

### 5.3 Resolução do órgão no site

O `proxy.ts` do Next 16 normaliza o `Host`, consulta `GET /api/public/orgs/by-host/:host` e reescreve a rota para `/[org]/...` internamente. A API mantém o cache de perfis válidos por 5 minutos, compartilhado com a leitura de conteúdo e imagens. O perfil vem de `public_org_profile(host)`, com `SECURITY DEFINER`, `search_path` fixo e apenas nome, slug, identificador e cor pública. O proxy devolve 404 para host desconhecido e 503 quando a API está indisponível. Em desenvolvimento, `demo.localhost:3000` resolve pelo domínio registrado no banco. No M2b, a alteração de um domínio deve invalidar o cache de perfis.

## 6. Módulos

Cada módulo da API é uma pasta em `apps/api/src/modules/<nome>` com `index.ts` público. Um módulo só importa o `index.ts` de outro.

### 6.1 `identity` e `orgs`

Login por e-mail e senha (Argon2id, pelo pacote `@node-rs/argon2`, que traz binário pronto e não exige compilação nativa no Windows) com MFA por TOTP, obrigatório para `admin`, `publicador` e `diario_responsavel`. A sessão fica em cookie `HttpOnly`, `Secure`, `SameSite=Strict` e é guardada no banco, com revogação. O painel chama a API pela mesma origem (proxy do Vite em desenvolvimento, mesma origem em produção), o que mantém o cookie `Strict`. Rotas que alteram dados conferem também o cabeçalho `Origin` (CSRF). O guarda administrativo do 2.4 valida sessão, vínculo com o órgão escolhido e papel. A operação usa `withOrg` e reconfirma o vínculo e o papel na mesma transação, antes de ler ou gravar dados do órgão. O painel envia `X-Portal-Org` como confirmação do órgão que a tela mostra. O guarda recusa a requisição se a sessão já estiver em outro órgão. Convites por e-mail. Rate limit de login por IP e por conta. No M2a, o limite persistido no PostgreSQL é de 30 tentativas por IP e 5 por conta em janelas de 15 minutos. A sessão expira após 8 horas; o banco guarda apenas o hash do token. A seleção de órgão valida a membership antes de associar o órgão à sessão. (Decisão de 30/11/2026: `SameSite=Lax` passou a `Strict` e o Argon2id ganhou pacote definido.)

No login, a API seleciona automaticamente o órgão quando há um único vínculo, pela mesma função que valida a seleção manual. Com múltiplos vínculos, o painel apresenta uma escolha por prefeitura. Sem vínculo, a sessão permite consultar a situação da conta, abrir a ajuda e sair. Os módulos e as rotas de perfil exigem vínculo. A equipe de implantação libera o acesso pelo vínculo com a prefeitura.

A primeira fatia de gestão de equipe usa a migração `0021_membership_roles`. O vínculo aceita um conjunto de papéis. Vínculos anteriores mantêm o papel escalar como valor de compatibilidade. A API confere os papéis do vínculo na sessão e confirma o papel necessário dentro da transação do órgão. `GET /api/admin/team` consulta a equipe do órgão selecionado para a Administração, por função `SECURITY DEFINER` com `search_path` fixo. A tabela `membership_invite` tem RLS forçado e guarda apenas o hash de um eventual token.

A migração `0022_team_invites` acrescenta as operações da tela Equipe. Emissão, reenvio, revogação e edição de vínculos validam a Administração do órgão (o papel `admin` da demo mantém acesso). Um lock transacional por órgão serializa alterações e protege a última Administração ativa. O aceite verifica o e-mail da conta existente ou cria a conta pelo token, e grava o vínculo e o consumo na mesma transação. A trilha encadeada registra as operações com os respectivos autores. O segredo bruto vai ao Mailpit direto após o commit local, sem passar pela fila persistente. Em caso de falha no envio, o convite fica visível para reenvio. Em produção, a emissão e o reenvio aguardam um transporte autorizado.

O [provisionamento manual local](implantacao/provisionamento-manual.md) usa `pnpm admin:create-org`, `pnpm admin:invite-admin` e `pnpm admin:list-orgs`. Os comandos validam a conta de Implantação, usam `portal_owner` no banco local e definem o contexto do órgão na transação. A migração `0023_manual_provisioning` inclui o papel de migração nas políticas por órgão de módulos e auditoria. A criação registra configuração e auditoria na mesma transação. O primeiro convite usa a trilha de provisionamento para identificar o órgão e fica indisponível quando a Administração já foi constituída. A emissão inicial e o reenvio usam o mesmo bloqueio transacional que o aceite. O envio só ocorre no Mailpit local.

O perfil pessoal usa `GET /api/admin/session/profile` e `PATCH /api/admin/session/profile`. A resposta privada tem e-mail e nome de exibição. A alteração exige a origem do painel e aceita apenas o nome de exibição. As duas funções `SECURITY DEFINER` da migração `0020_account_profile` têm `search_path` fixo e operam sobre a conta da sessão válida, independentemente do órgão escolhido. O avatar usa as iniciais do nome; o papel apresentado no painel vem do vínculo com o órgão ativo.

### 6.2 `site` (site oficial)

- **Páginas:** árvore com slug, rascunho, revisão, publicação e versões.
- **Notícias:** categorias, imagem com texto alternativo obrigatório.
- **Agenda e eventos.**
- **Carta de Serviços (Lei 13.460):** cada serviço com requisitos, etapas, prazo, canal e custo.
- **Estrutura organizacional:** secretarias, responsáveis, endereço, horário e contato.
- **Menus, banners e links rápidos,** com mapa do site gerado automaticamente.
- **Busca global** em páginas, notícias, atos, Diário e serviços.
- **Acervo de notícias:** `original_published_at` é a data editorial opcional de uma matéria migrada. `published_at` registra a publicação no Portal Municipal. A home ordena pela data editorial efetiva e apresenta a data de migração quando existe data original. O pipeline de importação fica para o primeiro cliente.

Editor de conteúdo em blocos (Tiptap), salvo como JSON estruturado e renderizado no site com HTML semântico. Isso garante cabeçalhos em ordem, `alt` obrigatório e tabelas com cabeçalho.

No 2.4, a API valida os blocos e mantém o rascunho separado da última versão publicada. O painel usa `/api/admin/site/entries` para conteúdo e histórico e `/api/admin/site/media` para imagens PNG, JPEG ou WebP de até 512 KiB. O site lê pelo host em `/api/public/site/:host/:kind` e `/api/public/site/:host/:kind/:slug`. Imagens são servidas pelo host do órgão quando vinculadas a notícias ou à aparência publicada. A prévia de imagens no painel requer sessão e vínculo ativo e serve a mídia dentro do mesmo RLS, sem cache. Em `POST /api/admin/site/entries/:id/unpublish`, `admin` e `publicador` podem retirar uma publicação com controle de revisão. A retirada volta o item a rascunho, preserva o histórico e bloqueia a retirada de um pai com filhos publicados. O painel do 2.6 reúne escolha do órgão, edição, revisão, publicação, retirada, versões e auditoria por objeto. A publicação e a retirada enfileiram a revalidação dentro da mesma transação (§7). As rotas `/servicos` e `/estrutura-organizacional` exibem as listagens e os detalhes do órgão ativo.

No 2.5b, `org_appearance` guarda rascunho e versão publicada por órgão, com RLS forçado e controle de revisão. A rota administrativa `/api/admin/appearance` aceita os papéis `admin` e `implantacao` e registra as alterações na auditoria. O site recebe a versão publicada em `/api/public/appearance/:host`. Marca, brasão, capa e fotos de campanha usam a mídia do próprio órgão.

**Um só desenho (V8, decisão do fundador de 30/11/2026).** Não há mais temas (Sereno, Vivo e Cidade): todo órgão usa o mesmo desenho, com referência principal na Prefeitura de Florianópolis (princípios, não a identidade). O white label é feito pela Mencer na implantação, a partir do briefing de cada prefeitura (`docs/implantacao/briefing.md`). A identidade (cor principal, cor de destaque, marca para fundo claro e escuro, brasão e links da barra de acesso à informação) fica travada para a prefeitura: só o papel `implantacao` altera; quando o `admin` salva, a API mantém esses campos como estavam. Ao salvar uma cor, vale a regra de contraste AA (escurece no mesmo tom e avisa). A marca oficial é um só arquivo (brasão e nome), SVG ou PNG transparente com no mínimo 512 px de largura; o brasão, usado só quando não há marca, é SVG ou PNG transparente com no mínimo 512 px no menor lado. A prefeitura altera a capa (tons, foto ou ilustração), de 3 a 6 serviços mais procurados, os temas de serviço para Cidadão (6 a 9) e Empresa (até 6), até 4 campanhas e os contatos. Links da aparência: internos começam com `/`; externos, só `https`.

### 6.3 `acts` (legislação e atos)

Leis, decretos, portarias, resoluções e outros tipos configuráveis, com:

- número, ano, data, ementa, texto e anexos;
- situação (vigente, revogada, alterada) e relações entre atos (altera, revoga, regulamenta);
- vínculo com a edição do Diário em que foi publicado.

### 6.4 `gazette` (Diário Oficial eletrônico)

**D4 em demonstração:** edição fictícia com marca visível “Edição de demonstração”, em PDF comum sem assinatura. A requisição HTTP registra o fechamento e enfileira um job idempotente do pg-boss, devolvendo o estado pendente. O worker recebe o identificador do órgão e da edição, renderiza o HTML com Playwright e grava o PDF no armazenamento local e seu SHA-256 antes de publicar. A API consulta o estado e serve a edição concluída. O Chromium roda no worker, isolado de `apps/diag` e fora da requisição HTTP. PDF/A, validação, assinatura e o serviço Java entram na produção.

**Persistência da demonstração:** `gazette_acts`, `gazette_releases` e `gazette_editions` usam RLS com FORCE. O editor registra e envia matérias, o publicador aprova e o responsável do Diário confirma a montagem. Administração pode executar as três etapas na demo. A API confere o hash da prévia e reserva o próximo número do ano sob lock do órgão. Há uma reserva pendente por órgão e a fila permite recuperá-la com o mesmo número. O acervo recebe a edição quando a transação final confirma o PDF e registra o evento. Triggers bloqueiam alterações e exclusões das reservas, das edições e das matérias vinculadas.

O worker imprime HTML escapado no Chromium em PDF A4 com texto pesquisável e marca de demonstração. O arquivo é gravado por chave que contém o SHA-256, com escrita exclusiva. A trilha encadeada inclui a impressão digital do conteúdo fechado e do SHA-256 do PDF. O acervo resolve o órgão pelo domínio e filtra por data, número, tipo e texto do ato. A verificação pública recalcula o SHA-256 sobre os bytes servidos e compara um hash informado quando houver. As erratas saem em edições posteriores, com links em ambos os sentidos. O Radar confere a última edição na janela interna de 30 dias e verifica a presença dos atos e a integridade do PDF. [Playwright, geração de PDF](https://playwright.dev/docs/api/class-page#page-pdf)


**Pré-requisito legal em produção:** lei municipal que institui o Diário eletrônico como meio oficial. O produto oferece um modelo de minuta, que não é parecer jurídico: a procuradoria do município revisa. O módulo só fica ativo depois que a lei é cadastrada.

**Fluxo:**

1. O `editor` cria matérias (tipo, órgão emissor, título, texto, anexos) e envia; o `publicador` aprova.
2. O `diario_responsavel` monta a edição (ordinária, extra ou suplementar) com as matérias aprovadas. Numeração sequencial por ano, sem buracos, garantida por constraint.
3. **Fechamento** (job, idempotente por edição):
   1. a API gera o HTML da edição com o modelo do órgão;
   2. `documentos /render` devolve PDF/A-2b (fontes embutidas, tags de acessibilidade);
   3. `documentos /validate` roda o veraPDF; se falhar, a edição não segue;
   4. `documentos /sign` aplica a assinatura PAdES com o certificado A1 do órgão (e-CNPJ ou e-CPF do responsável);
   5. a API grava o PDF no S3 com Object Lock (WORM), o SHA-256, o laudo do veraPDF e o da assinatura;
   6. a edição vira `publicada` e as matérias viram atos, quando for o caso.
4. **Errata:** nova matéria que referencia a original, numa edição posterior. A edição original nunca muda.

**Certificado:**

- **v1, A1:** arquivo PFX enviado pelo órgão, cifrado com envelope por KMS e senha separada.
  - A API guarda e repassa só o envelope cifrado; quem decifra é o serviço de documentos, pelo endpoint de VPC do KMS. O certificado nunca trafega decifrado na rede.
  - O serviço roda em subnet privada sem NAT (sem internet), só aceita conexões da API, com mTLS entre os dois.
  - O certificado decifrado fica só em memória durante a assinatura e é descartado; nada vai para disco.
  - Logs do serviço têm só o hash do PDF e o resultado da validação, nunca certificado nem senha.
- **A3:** assinador local, previsto para depois.

**Carimbo do tempo:** a assinatura sai em PAdES-B-B. O nível B-T, com carimbo de uma ACT ICP-Brasil, entra por adaptador quando contratarmos uma, porque é serviço pago.

**Verificação pública:** qualquer pessoa envia um PDF ou informa o código da edição e vê se é íntegro e quem assinou. O teste de aceitação também passa o PDF pelo validador do ITI.

**Exportação:** se o estado tem diário associativo forte, o módulo pode só organizar o acervo e publicar no diário da associação (modo `externo`).

### 6.5 `transparency` (Portal da Transparência)

**Modelo canônico,** independente do fornecedor do Siafic:

- receitas: prevista, arrecadada, por natureza;
- despesas: empenho, liquidação e pagamento, com credor, processo, elemento e fonte;
- restos a pagar;
- contratos, aditivos, licitações e dispensas;
- convênios e transferências;
- diárias e passagens;
- servidores e remuneração;
- renúncia de receita, emendas parlamentares, obras;
- relatórios fiscais (RREO, RGF) e prestações de contas.

**Ingestão** (`modules/transparency/importers/`):

- D1 importa arquivos de um leiaute externo já exportado pelo sistema contábil. A spec compara MSC/Siconfi e SIGA/TCM-BA. A MSC pode apoiar a conciliação agregada e o formato analítico deve preservar o credor e os vínculos do empenho. Adotar leiaute próprio apenas se nenhum formato existente servir.
- Adaptadores por fornecedor de Siafic entram em produção, a partir do primeiro cliente.
- staging, validação, conciliação de totais (empenhado ≥ liquidado ≥ pago) e publicação;
- cada carga guarda a origem e o relatório de inconsistências;
- frequência: diária, ou quando o fornecedor oferecer API, a cada hora. O Decreto 10.540 pede até o primeiro dia útil seguinte.

**Modo link:** se o órgão continuar com o portal do fornecedor, o módulo apenas organiza links por critério, e o Painel PNTP confere cada um.

**Publicação no D1:** as cargas passam por validação antes de gravar. Revisões de transparência são somente de inclusão e têm RLS forçado. Unidades e competências fora da declaração preservam suas versões. A trilha registra a revisão e o hash da origem com a projeção publicada. O CPF integral fica no modelo transitório e exige opção interna explícita. A projeção persistida e as saídas públicas CSV e JSON usam o CPF mascarado.

**Carga administrativa no D1 (decisão de 01/12/2026):** duas rotas, com contratos Zod em `packages/contracts` (`transparency.ts`).
- `POST /api/admin/transparency/loads` recebe os arquivos SIGA em base64 e as unidades e competências declaradas, valida, concilia com o que já está publicado e grava o lote em `portal.transparency_loads` (staging com RLS forçado). Devolve a prévia: arquivos, cobertura, totais e a situação de cada escopo (novo, revisão ou sem mudança).
  - **Idempotência:** o hash do lote é o SHA-256 dos hashes dos arquivos ordenados mais as unidades e competências declaradas, único por órgão. O mesmo lote devolve a prévia existente, com `reused: true`, sem gravar nem auditar de novo.
  - **Recusa:** 422 com arquivo, tabela, registro e motivo; nada é gravado.
- `POST /api/admin/transparency/loads/:id/publish` confirma o lote com o hash da prévia (409 se diferente). Na mesma transação, sob o lock do órgão, grava as revisões, um `transparency.publish` por escopo e um `transparency.load.publish` na trilha encadeada, e marca o lote como publicado. Repetir a confirmação devolve o mesmo resultado, sem efeito. Se a conciliação falhar, há rollback e a publicação anterior continua.
- **Papéis:** carga por `admin`, `editor` e `implantacao`; publicação por `admin`, `publicador` e `implantacao`.
- **Órgão e acesso:** o órgão vem só da sessão (`AdminAccess`); corpo com `orgId` é recusado (400). O staging guarda só a projeção pública (CPF mascarado), nunca os arquivos.
- **Permissões de `portal_app` no staging:** `SELECT`, `INSERT` e `UPDATE` só nas colunas de publicação; um gatilho impede reabrir um lote publicado. Sem `DELETE`.
- **Limite:** o lote de demonstração cabe no limite padrão de 1 MiB do corpo; remessas maiores ficam para a produção (M3).
- **Fluxo editor → publicador (decisão de 01/12/2026):**
  - `GET /api/admin/transparency/loads?situacao=pendentes|publicadas|todas` lista até 50 cargas do órgão da sessão, das mais recentes para as mais antigas, com competências, totais, quem enviou e quem publicou.
  - `GET /api/admin/transparency/loads/:id` devolve a prévia de uma carga preparada por outra pessoa.
  - Leitura por `admin`, `editor`, `publicador` e `implantacao`.
  - O e-mail da equipe vem da função `portal.org_member_emails` (`SECURITY DEFINER`, `search_path` fixo), que só devolve quem tem vínculo com o órgão do contexto atual.
  - **Carga superada:** uma carga em staging não sobrescreve uma publicação posterior das mesmas competências. Na listagem ela aparece como `rejected` (calculado na leitura, nada é gravado), e a prévia e a publicação respondem 422.
  - Reenviar os mesmos arquivos renova a conferência: mudam só `created_at` e `created_by` (migração `0011`), há um novo `transparency.load.stage` na trilha, e a prévia volta a comparar com o que está no site.

**Saída no D1:** consultas de receitas, despesas e empenhos em `/transparencia/...`, com filtro por exercício e período, paginação de 20 registros, data de publicação, competências, origem e identificação visível de demonstração.

- `GET /api/public/transparency/:host/consulta/:secao` resolve o órgão pelo host e lê somente as últimas revisões publicadas sob RLS. Sem `formato`, devolve uma página. Com `formato=csv|json`, devolve todo o recorte filtrado, na mesma ordem. O CSV protege contra fórmulas e os dois formatos identificam os dados fictícios.
- A busca de empenhos aceita nome ou documento na forma pública. A consulta por CPF integral responde 400. O site explica a recusa e mostra o recorte sem o filtro de credor.
- Índice, páginas e downloads do site dependem do módulo `transparencia` ativo. O download usa `/transparencia/:secao/dados` e exige o formato. Órgão ativo sem publicação recebe recorte vazio.
- O SIGA 105 lê os catálogos Orgao, UnidOrca, EspDesp, Fonte e EspRec. Função, categoria e grupo usam a classificação nacional citada no código. As quatro subfunções da série D1 têm código e descrição no portal, CSV e JSON. Códigos fora do recorte aparecem sem descrição. [Manual de Demonstrativos Fiscais da STN, 15ª edição, tabela de funções e subfunções](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/52899_1731272/anexos/26033_828653/Portaria%20n%C2%BA%20%202057%20%20%20MDF%2015%20edi%C3%A7%C3%A3o%20%20v6%20%282%29.pdf#page=206)
- A série fictícia do SIGA 105 cobre dezembro de 2022 a 2025 e janeiro de 2026. O script `apps/api/scripts/demo-siga.ts` gera as remessas usadas na demonstração a partir da fixture do SIGA. O teste confere separadamente os fluxos mensais e a conciliação acumulada do empenho de 2025 pago em 2026.

XLSX e API aberta ficam para produção.

**Saída em produção:**

- filtros mínimos do PNTP 2026 (exercício, período, órgão, credor, elemento, fonte);
- exportação em CSV, JSON e XLSX de qualquer consulta;
- API aberta `GET /public/v1/transparency/*`, com OpenAPI gerado dos esquemas Zod de `packages/contracts` (`@asteasolutions/zod-to-openapi`), com limite de requisições (§8);
- data e hora da última atualização em cada página.

**LGPD:** CPF de pessoa física aparece mascarado (`***.456.789-**`). A remuneração é nominal, como exigem a jurisprudência e o PNTP.

### 6.6 `foi` (e-SIC) e `ombudsman` (ouvidoria)

**Demonstração:** o D2 cobre pedido fictício sem documento obrigatório, protocolo, prazo da LAI com feriados e prorrogação, primeira instância de recurso, resposta, avisos locais no Mailpit e relatório anual. O D3 reaproveita o protocolo e os avisos, cobre cinco tipos de manifestação, prazo e prorrogação, resposta e relatório de gestão. As telas indicam o modo de demonstração. A segunda instância, gov.br, integração com Fala.BR e tratamento reforçado de denúncia anônima ficam para produção.

**e-SIC (LAI):**

- pedido com ou sem cadastro, conforme a regra do órgão, sempre com protocolo e acompanhamento por link;
- no D2, a abertura em `/acesso-a-informacao/e-sic` exige nome, e-mail, descrição e resposta pelo sistema. A página `/acesso-a-informacao` apresenta a unidade, contatos e horário a partir da aparência pública;
- `portal.sic_requests` e `portal.org_holidays` têm RLS forçado. A abertura e o acompanhamento resolvem o órgão pelo host e exigem módulo ativo. O painel usa o órgão da sessão e o papel `sic`;
- o protocolo tem prefixo SIC, ano e sufixo aleatório independente da chave privada de 256 bits. Só o hash da chave fica na base de pedidos. O acompanhamento omite nome, e-mail e descrição original. Formulário e acompanhamento evitam cache, referenciadores e scripts de terceiros. O log de desenvolvimento exclui os endereços privados e os argumentos das ações. Em futura publicação, aplicar redação equivalente aos logs do proxy;
- na demonstração, o relógio usa America/Bahia. Exclui-se o dia inicial e contam-se dias corridos. Só o vencimento é deslocado ao primeiro dia com expediente. A única prorrogação, fundamentada e comunicada, calcula 30 dias desde a abertura antes do ajuste de expediente. Os prazos ficam em `rules/deadlines/attendance.json`, os feriados nacionais fixos em `rules/holidays/national.json` e as datas municipais na tabela do órgão. Validar o calendário e as regras locais antes de produção. [LAI, arts. 11 e 15](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm) · [Referência de contagem, Lei 9.784/1999, art. 66](https://www.planalto.gov.br/ccivil_03/leis/l9784.htm)
- o primeiro acesso à negativa marca a ciência na demonstração. Há dez dias para recorrer e cinco para decidir. A decisão de primeira instância exige outro operador SIC no mesmo órgão;
- os avisos de confirmação, prazo, prorrogação, resposta e decisão de recurso são enfileirados na transação. O worker usa somente o Mailpit HTTP em loopback, habilitado no desenvolvimento. Avisos de prazo são emitidos na abertura e na prorrogação. [API do Mailpit](https://mailpit.axllent.org/docs/api-v1/)
- prazo de 20 dias corridos, prorrogável por mais 10 com justificativa, contado pelas regras em `rules/`;
- recursos em até duas instâncias;
- respostas públicas opcionais, com anonimização;
- relatório estatístico anual automático (pedidos, atendidos, negados e motivos).

**Ouvidoria (Lei 13.460):** o D3 apresenta reclamação, denúncia, sugestão, elogio e solicitação, com nome opcional apenas em denúncia. E-mail continua obrigatório para os avisos locais. A unidade e os horários vêm da aparência pública. A resposta fica no link privado, sem dados cadastrais do solicitante. A modalidade Simplifique e o tratamento reforçado da denúncia anônima ficam fora da demonstração.

- `portal.ombudsman_requests` usa RLS forçado. A API pública resolve o órgão pelo host e verifica se a Ouvidoria está ativa. O painel usa o papel `ouvidor` e o órgão da sessão. O relatório agrega as cinco categorias, o total respondido e a média de dias corridos da abertura à primeira resposta.
- Prazo de 30 dias corridos com uma prorrogação de 30, justificada e comunicada. O relógio da demonstração usa America/Bahia, exclui o dia inicial e desloca o vencimento sem expediente. D2 e D3 compartilham `platform/attendance` para protocolo, chave privada, prazos e calendário por órgão, além da fila de avisos e do Mailpit em desenvolvimento. [Lei 13.460/2017, art. 16](https://planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm)

**Canais:** só formulário web e e-mail. Telefone não é canal do produto.

**Login do cidadão:** opcional pelo Login Único gov.br, depois da adesão do órgão, por adaptador OIDC.

### 6.7 `pntp` (Painel PNTP)

- `rules/pntp/2026.yaml`: as 19 dimensões, 96 critérios e 275 itens, com peso, se o critério é essencial e o tipo de verificação:
  - `auto_data`: o módulo X tem dados atualizados até o último exercício encerrado;
  - `auto_page`: a página com a função Y está publicada e acessível;
  - `auto_filter`: a consulta tem os filtros exigidos;
  - `evidence`: o responsável anexa uma evidência ou um link.
- **Três níveis de verificação,** porque nem todo critério pode ser conferido por máquina:
  - **automático** (`auto_data`, `auto_page`, `auto_filter`): o robô confere sozinho;
  - **assistido** (`assisted`): o Radar aponta a página ou o trecho, e uma pessoa confere o conteúdo;
  - **documental** (`evidence`): a prefeitura envia ou confirma a evidência.
- **Nota estimada a cada mudança,** calculada só sobre o que foi verificado, com o nível de cada item à mostra e a lista ordenada do que falta, essenciais primeiro. Nunca mostra selo previsto nem promete nota.
- **Comparação com municípios parecidos:** usa o resultado oficial do PNTP (índice, selo e percentual de essenciais de cada órgão), importado dos dados abertos do Radar pelo adaptador `pntp` do `sources`. Não raspamos portais de vizinhos para inventar uma nota deles. Os parecidos são os do mesmo Território de Identidade e faixa de população.
- **Diagnóstico de venda** (M1, o primeiro código do projeto, rodando como CLI local `pnpm diag <url>`, sem servidor): a parte automática do robô roda sobre o portal público de qualquer prefeitura, cliente ou não, compara com municípios parecidos e gera o relatório usado na prospecção. Ele é o embrião do Radar: as mesmas regras de `rules/pntp/` e o mesmo robô, sem painel nem login.
- **Robô de conferência** (job semanal, ou sob demanda), com Playwright:
  - percorre o portal público como o avaliador;
  - testa links, filtros e exportações;
  - roda o axe;
  - grava evidências (captura e URL) por item.
- **Relatório em PDF** para o prefeito ou o presidente da câmara.

**Recorte da demonstração D6.** O administrador acessa `/radar` após selecionar o órgão. A API usa contratos Zod e o mesmo guarda administrativo da publicação. A migração `0015_radar` aplica RLS com FORCE às tabelas de evidências, relatórios, vencimentos e avisos.

- **Motor do ciclo 2026:** 11 verificações locais. Receitas e despesas usam a última competência publicada, a janela de 30 dias da Cartilha e os exportadores CSV e JSON do D1. Os prazos de resposta do e-SIC e da Ouvidoria usam os registros do D2 e do D3, com totais sem identificação de cidadãos. O Radar também consulta os contatos institucionais publicados e encaminha a página de estrutura organizacional para conferência assistida. [Cartilha PNTP 2026](https://cdn.atricon.org.br/2026/08/Cartilha-PNTP-2026.pdf)
- **Nota interna e cobertura:** o percentual divide o peso atendido pelo peso dos itens com resultado verificado. A tela também mostra o peso verificado sobre o peso aplicável. Os pesos do recorte são internos. A referência oficial por ciclo usa a média das prefeituras avaliadas da Bahia no arquivo de resultados do PNTP, com tamanho da amostra e indicação da diferença de cobertura. [Dados abertos do PNTP](https://pntp.atricon.org.br/dados-abertos/)
- **Simulador E se:** a tela reutiliza a mesma função pura da API para recalcular a nota ao marcar pendências. A simulação fica na memória do navegador, sem gravar verificações, evidências, rodadas ou publicações. O ganho de cada item mede o efeito de incluí-lo ou retirá-lo no cenário. O catálogo estima esforço por item em minutos e a ordem de vitórias rápidas usa o ganho isolado por minuto na nota atual. Para o ciclo 2026, a tela mostra a distância numérica até 75%, 85% e 95%. A concessão oficial também exige o atendimento integral dos critérios essenciais. [Cartilha PNTP 2026, p. 42](https://radardatransparencia.atricon.org.br/pdf/Cartilha-PNTP-2026.pdf#page=42)
- **Próximos riscos:** o painel destaca RREO e RGF a vencer entre hoje e 30 dias, além de falhas confirmadas em atualidade e exportação do D1. Os links editoriais locais em menus e conteúdo publicado são comparados com as páginas e notícias publicadas do próprio órgão para detectar destinos indisponíveis em `/paginas/` e `/noticias/`. Essa checagem usa o estado do banco, sem navegar em endereços externos.
- **Evidência e relatório:** o responsável indica um link ou anexa um PDF de até 512 KiB, depois confirma a conferência. Substituir o anexo pede uma nova confirmação. A verificação salva a rodada mais recente de cada mês, com ciclo, nota, cobertura, conclusões, referências e prazos. O painel permite abrir a rodada e exportar CSV ou JSON.
- **Prazos e avisos:** o calendário de demonstração usa RREO bimestral e RGF quadrimestral, com 30 dias corridos após o fim do período. Os documentos com data de validade são cadastrados pelo responsável. Ao salvar uma rodada, faltando até três dias, a fila compartilhada envia um aviso ao e-mail institucional via Mailpit. O aviso é deduplicado por órgão e vencimento. A demonstração opera sob demanda. Regimes particulares e rodadas agendadas pertencem à implantação. [LRF, arts. 52, 55 e 63](https://planalto.gov.br/ccivil_03/leis/lcp/lcp101.htm)

### 6.8 `audit`

Tabela de eventos somente de inclusão: o papel `portal_app` não tem `UPDATE` nem `DELETE` nela. Registra quem, quando, o quê, antes e depois (resumido) e IP. A trilha aparece no painel por objeto.

- **Encadeamento:** cada evento guarda o SHA-256 do anterior do mesmo órgão. A gravação adquire `pg_advisory_xact_lock` sobre o hash de `org_id` na mesma transação, antes de ler o hash anterior. Um teste com duas publicações simultâneas no mesmo órgão confirma a integridade da cadeia. A verificação do 2.4 detecta alteração de evento e lacunas na sequência. Desde a migração `0003`, o evento de publicação inclui o número da versão e o SHA-256 do conteúdo, com chaves JSON ordenadas e ordem dos blocos preservada. A verificação compara as versões assinadas e a cópia pública. Eventos anteriores preservam seus hashes originais e têm cobertura do conteúdo limitada à comparação entre a cópia pública e a versão salva. A cópia externa do M2b também permite detectar a remoção de eventos no fim da cadeia. No M2b, o job diário verifica os eventos desde o último ponto conferido (guardado com seu hash) e a verificação completa roda uma vez por semana.
- **Cópia imutável:** um job diário exporta os eventos do dia (JSON Lines, com o último hash) para o S3 com Object Lock em modo compliance. Nem a conta de administração apaga antes do prazo de retenção.
- **Superusuário do banco:** fica fora da aplicação, com acesso registrado; a cópia no S3 é a prova independente do que o banco diz.

### 6.9 `search`

- A busca do site usa coluna `tsvector` gerada com `unaccent` e configuração `portuguese`, com índice GIN. O título recebe mais peso. A migração `0024_service_search` inclui os serviços publicados da Carta, com requisitos, etapas e canal de atendimento, além do texto dos blocos publicados de páginas e notícias. A busca também encontra “2ª via” por “segunda via” e prioriza o título exato. A consulta `websearch_to_tsquery` roda sob o RLS do órgão resolvido pelo host. O site agrupa os resultados por tipo e oferece a Carta de Serviços e os contatos da prefeitura quando a busca está vazia.
- Uma visão unificada por órgão, com ranking e destaque do trecho.
- Sinônimos simples em `rules/search/`.

### 6.10 `support` (chamados e central de ajuda)

- **Central de Ajuda** (M2a): o Vite incorpora os guias em Markdown de `rules/help/` à rota `/ajuda`. A busca consulta os guias localmente. A navegação principal do painel abre a central, e a tela de entrada oferece acesso direto ao guia de acesso. Os artigos usam elementos semânticos.
- **Navegação do painel:** trilho lateral com posição aderente e rolagem própria no desktop. Em telas de até `64rem`, o menu abre em um diálogo nativo com retorno de foco. As transições respeitam `prefers-reduced-motion`.
- **Chamados** (M5): abertos no próprio painel, já com usuário, órgão e tela de origem. Prioridade, status, histórico e avisos por e-mail.
- **Prazos (SLA):** contados só em dias úteis, das 8h às 18h de Brasília, sem feriados nacionais (calendário em `rules/`). Primeira resposta: crítica 4 h (site, Diário ou transparência fora do ar para todos), alta 8 h (função com prazo legal travada e sem alternativa), normal 1 dia útil, baixa 3 dias úteis. Primeira resposta não é resolução. Parâmetros a validar no piloto. Fora do horário, quedas são detectadas pelo monitoramento e tratadas no melhor esforço.
- **Relatório mensal** (M5): disponibilidade, chamados e pendências do PNTP de cada órgão, gerado e enviado pelo worker.
- **Fora do lançamento:** chat, relatório de SLA por cliente e base de conhecimento ligada aos chamados.
- Atendimento só por escrito; telefone não é canal do produto.

### 6.11 `sources` (fontes externas e inteligência interna)

- **Uma fonte, um adaptador** (`modules/sources/adapters/<fonte>`): PNCP, Siconfi, Radar da Transparência e os importadores de Siafic. Uma mudança ou queda numa fonte para só o adaptador dela.
- **Cada importação registrada:** início, fim, quantidade, falhas e a versão do adaptador, com reprocessamento por período.
- **Todo dado consolidado carrega** a fonte original, a data da última atualização e um indicador de qualidade (completo, parcial ou divergente entre fontes).
- **Disponibilidade das fontes monitorada,** com alerta quando uma falha ou atrasa.
- **Critérios do PNTP versionados por ciclo** em `rules/pntp/`.
- **Monitor do PNCP:** uso exclusivamente interno, para prospecção. Fica fora da API pública e de qualquer produto vendido a terceiros (política de inteligência comercial proprietária do Plano Norte).
  - **Versão mínima, depois do M1, com limite de uma semana:** consulta diária à API do PNCP, filtros por objeto, região (UF ou Brasil todo) e valor, armazenamento dos resultados e resumo diário em arquivos locais. O filtro de objeto exige um projeto de criação, desenvolvimento, implantação ou reformulação de site ou portal municipal. O painel de `apps/pncp` aciona a consulta manualmente e usa o mesmo armazenamento do CLI. O servidor HTTP atende somente em loopback. Envio por e-mail fica opcional no CLI.
  - **Depois, só quando o uso pedir:** preços praticados, fornecedores vencedores, contratos perto do vencimento e análise do histórico.
  - Vem depois do diagnóstico: o diagnóstico cria demanda, o monitor acha demanda já aberta. Pode economizar tempo de prospecção, mas não pode atrasar o produto.
- **D5, adaptador de envio ao PNCP:** o painel `/licitacoes` monta o pacote a partir de um aviso ou extrato publicado no Diário do órgão ou dos dados cadastrados pelo operador. O validador Zod cobre o recorte de dispensa por valor com disputa e pregão eletrônico aberto, com JSON para inspeção e aviso ou edital mais o Termo de Referência. A demonstração usa até 320 KiB por PDF e estima o total em quatro casas decimais. O acesso ao ambiente de treinamento exige credenciamento, autenticação e vínculo com o órgão. [Manual PNCP v2.6](https://pncp.gov.br/manual/pt-br/latest/contratacao/inserir_contratacao.html)
  - **Fila e integridade:** `pncp_processes` usa RLS com FORCE e o vínculo com o Diário tem chave estrangeira composta por órgão. A confirmação exige a versão e a impressão digital do pacote. O job do pg-boss revalida a mesma versão e grava recibo `SIM-PNCP-…`, publicação local imutável e evento encadeado na mesma transação. O estado Enviado é reservado a confirmação externa. O fluxo local termina em “Simulação concluída · pronto para envio”.
  - **Acervo e Radar:** `/licitacoes-e-contratos` consulta a publicação local por modalidade, ano, situação das propostas e texto. Os PDFs só saem para download após conferência do hash. O mesmo recorte alimenta CSV e JSON. O Radar confere a antecedência nas publicações locais dos últimos 30 dias, pelos dias úteis de referência, e a integridade dos dois anexos. O vínculo oficial permanece pendente enquanto a evidência for o recibo simulado. [Lei 14.133/2021, arts. 55 e 75](https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm)
- **Escopo dos dados:** coleta nacional só para o diagnóstico simples; qualidade e normalização aprofundadas nos estados prioritários e nos municípios do funil.

### 6.12 `protocol` (protocolo on-line)

O catálogo em `/protocolo` usa os assuntos publicados na Carta de Serviços. As unidades da estrutura organizacional compõem a fila por setor. Protocolo e Administração operam a fila do órgão. O operador pode encaminhar com despacho, pedir complementação ou deferir e concluir. A complementação devolve o requerimento à tramitação. A data de referência é de 15 dias corridos na demonstração, calculada com o calendário compartilhado do D2/D3. Os avisos usam a mesma fila do Mailpit e informam o número do protocolo.

O link privado usa uma chave separada do número de protocolo, armazenada como hash. A página e os downloads exigem a chave do mesmo órgão e usam `no-store` e `no-referrer`. O acompanhamento também usa `noindex`. A projeção da API mostra o histórico e o despacho sem os campos de cadastro. Os anexos ficam no PostgreSQL local, com assinatura de arquivo validada e download autenticado pela sessão ou pelo link. O recorte aceita até dois arquivos de 320 KiB por movimentação, em PDF, PNG, JPEG ou WebP.

As tabelas `protocol_requests` e `protocol_movements` têm RLS com FORCE e referências compostas por órgão para os setores. O controle de revisão e o lock da linha evitam conflitos entre comandos concorrentes. As movimentações são de inclusão e integram a trilha encadeada na mesma transação, com impressão digital das informações e dos anexos. Abertura e complementação são identificadas como ações públicas na trilha. Assinatura digital, processo eletrônico completo e integrações ficam para produção.

## 7. Site público: desempenho e acessibilidade

**Metas no celular, Lighthouse:** medir no build de produção com a configuração da demonstração.

- desempenho ≥ 95;
- acessibilidade = 100;
- boas práticas ≥ 95;
- SEO = 100.

**Orçamentos:**

- até 100 KB de JavaScript comprimido na página inicial;
- LCP abaixo de 1,8 s em 4G simulado;
- CLS abaixo de 0,05.

**Em campo** (medição dos visitantes reais no próprio servidor, percentil 75, por órgão):

- LCP abaixo de 2,5 s;
- INP abaixo de 200 ms;
- CLS abaixo de 0,1.

O laboratório barra a entrega; o campo é o que vale para o cidadão e entra no relatório mensal.

**Como chegar lá:**

- React Server Components por padrão; JavaScript no cliente só em componentes interativos (busca, filtros, barra de acessibilidade);
- As páginas de serviço da demonstração compartilham a faixa interna, os atalhos de tarefa e a hierarquia das consultas. A faixa é renderizada no servidor e reutiliza as cores e a tipografia do órgão. Os filtros públicos usam formulários GET e compartilham um endereço que pode ser retomado ou exportado.
- Os módulos administrativos carregam o código ao abrir a rota. O formulário de licitações tem um arquivo JavaScript separado e é solicitado ao clicar em criar ou editar. A espera tem anúncio de status e o título recebe foco ao abrir. As animações de feedback e abertura respeitam a preferência por movimento reduzido. A mudança de alto contraste altera a cor imediatamente.
- `next/image` com AVIF/WebP, tamanhos responsivos e imagens servidas pela CDN;
- fontes do sistema, ou uma fonte variável auto-hospedada;
- O site renderiza por requisição a partir do host e usa o cache de dados do Next.js para conteúdo publicado. A chave inclui host e ID do órgão, que a API confere na leitura. Publicação e retirada inserem um job do pg-boss na mesma transação do conteúdo. O worker envia ao `POST /api/revalidate` autenticado as informações da publicação, e o Next expira as tags `org:<id>` e, conforme o tipo, `org:<id>:page:<slug>` ou `org:<id>:news`. A próxima requisição após a expiração espera por dados novos. A busca consulta a API diretamente. No M2a, medir do clique em publicar até uma nova requisição à home exibir a notícia, incluindo a fila, em menos de 5 s. Testar que uma publicação no órgão A preserva o cache do órgão B.
- `db:prepare` inicializa o esquema `portal_queue` com o papel de migração e gera o token local em `infra/.env`. O worker usa `portal_app`, com acesso operacional à fila e sem permissão para criar objetos nesse esquema. Fora do ambiente local, configure o mesmo `SITE_REVALIDATION_TOKEN` na API e no site e informe `SITE_REVALIDATION_ORIGIN` à API. Sem token no site, as leituras públicas usam `no-store`.

**Acessibilidade:**

- atalhos de teclado do eMAG (1 conteúdo, 2 menu, 3 busca, 4 rodapé) visíveis ao receber foco e controle de acessibilidade em destaque, com alto contraste, tamanho de fonte e link para a página de acessibilidade;
- o controle de acessibilidade está disponível na primeira renderização. O navegador solicita o script oficial do VLibras ao acionar Abrir VLibras e anuncia o carregamento. Testar com teclado, NVDA e rede lenta;
- HTML semântico, foco visível, links de pular conteúdo, contraste AA no tema de cada órgão (o painel recusa cores que não passam);
- PDFs do Diário com tags e documentos anexados com aviso de formato e tamanho.

**Ferramenta não comprova conformidade:** axe e Lighthouse pegam parte dos problemas. Antes de cada marco, há teste manual do roteiro só com teclado e com leitor de tela (NVDA no Windows, TalkBack no Android), registrado num checklist WCAG 2.2 AA e eMAG.

**SEO por órgão.** O App Router gera `robots.txt` e `sitemap.xml` a partir do domínio cadastrado que recebeu a requisição. O sitemap inclui páginas institucionais, conteúdo publicado e rotas principais de módulos ativos. O metadado canônico usa o caminho público sem parâmetros, HTTPS para domínios municipais e o endereço HTTP com porta na demonstração local. Acompanhamentos privados ficam fora do sitemap e mantêm `noindex`.

**Estrutura fixa:** todo portal tem as mesmas rotas para os itens do PNTP (`/transparencia/...`, `/acesso-a-informacao/...`, `/diario-oficial`, `/legislacao`, `/servicos`, `/ouvidoria`, `/e-sic`). O avaliador aprende o caminho uma vez e acha em todos os nossos clientes.

## 8. Segurança e LGPD

- **Navegador:**
  - cabeçalhos: CSP estrita com nonce, HSTS com preload, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`;
  - CSRF por cookie `SameSite=Strict` mais conferência do cabeçalho `Origin` nas rotas administrativas que alteram dados.
- **Entradas:**
  - todas validadas com Zod na borda; o HTML do editor é gerado por nós a partir do JSON, nunca HTML livre;
  - uploads: tipo verificado pelo conteúdo, tamanho máximo, antivírus (ClamAV) antes de ficar público, nomes reescritos.
- **Credenciais e segredos:**
  - senhas com Argon2id, MFA obrigatório para papéis sensíveis, bloqueio progressivo;
  - segredos só em variáveis de ambiente validadas (AWS Secrets Manager em produção); o certificado A1 é cifrado por envelope.
- **LGPD:**
  - página do encarregado, política de privacidade por órgão, registro das operações de tratamento;
  - nada de rastreadores de terceiros; métricas de acesso agregadas no próprio servidor;
  - minimização: e-SIC e ouvidoria pedem só o necessário, e os dados do cidadão não aparecem em logs.
- **Limite de requisições:** a API pública e as exportações têm limite por IP e por órgão na aplicação, além do WAF do Cloudflare, para que um raspador não derrube o portal de um cliente.
- **Retenção de dados pessoais:** pedidos do e-SIC e manifestações da ouvidoria ficam guardados pelo prazo definido no termo de tratamento de dados com cada órgão (padrão proposto: 5 anos após o encerramento) e depois são anonimizados. O prazo final segue a tabela de temporalidade do órgão.
- **Backups:**
  - RDS com PITR de 35 dias e snapshot diário copiado para outra região brasileira, quando houver, ou para outra conta;
  - metas de recuperação: perda máxima de 5 minutos de dados (RPO, pelo PITR) e serviço restaurado em até 4 horas (RTO);
  - S3 com versionamento e Object Lock nos PDFs do Diário.
- **Contrato:** o órgão é controlador e nós somos operador. Há minuta de termo de tratamento de dados no contrato.

## 9. Infraestrutura e entrega

- **Ambientes:** `local` (docker compose), `staging` e `production`, ambos em `sa-east-1`.
- **Contêineres:** cada app tem `Dockerfile`, com imagem distroless ou slim. As imagens são publicadas no ECR pelo CI na `main`, com tag do commit.
- **Execução:**
  - ECS Fargate roda `api` (com o worker no mesmo processo no início), `site` e, a partir do Diário, `documentos`;
  - o `admin` é estático em S3 com Cloudflare na frente.
- **Banco:** RDS PostgreSQL 16, uma zona no início; Multi-AZ quando um contrato exigir disponibilidade maior ou a base de clientes justificar.
- **Domínios dos clientes:** Cloudflare for SaaS (custom hostnames).
  - O órgão cria um CNAME `www.<municipio>.<uf>.gov.br → clientes.<nosso-dominio>`.
  - A verificação e o certificado são automáticos, e o painel mostra o passo a passo e o status.
  - Os primeiros 100 domínios personalizados são gratuitos; acima disso há custo por domínio. Conferir o preço vigente antes de o contrato prometer HTTPS automático.
- **Infraestrutura como código:** Terraform em `infra/terraform`, entrando com o primeiro órgão em produção (M2b).
- **Migrações:** SQL versionado, aplicado no deploy antes de subir a nova versão. Uma migração aplicada nunca é editada.

**Custo de infraestrutura por fase** (estimativa, a conferir na calculadora da AWS):

| Fase | O que roda | Custo por mês |
| --- | --- | --- |
| M1 | CLI do diagnóstico na máquina do fundador | quase zero |
| M2b, primeiro cliente | 1 tarefa ECS, RDS pequeno numa zona, S3, Cloudflare | cerca de R$ 300 a 600 |
| Alguns clientes | 2 tarefas, RDS maior, Multi-AZ se o contrato pedir | cerca de R$ 800 a 1.200 |

Nada de infraestrutura de produção antes do primeiro cliente.

## 10. Observabilidade

- Logs JSON com `requestId`, `orgId` e `userId`, nunca dados pessoais.
- Traces com OpenTelemetry; erros no Sentry com o PII removido.
- Métricas e alertas:
  - latência p95 da API pública;
  - fila do pg-boss parada;
  - importação do Siafic atrasada;
  - edição do Diário com falha no fechamento;
  - certificado do órgão vencendo em 30 dias;
  - prazo do e-SIC a 3 dias;
  - quebra na cadeia da auditoria;
  - Core Web Vitals de campo fora da meta em algum órgão.
- Página pública de status com o uptime mensal, que entra na proposta comercial.

## 11. Qualidade

`pnpm check` roda em cada PR:

- lint (ESLint e Prettier) e `tsc` em todos os pacotes;
- regras de dependência (dependency-cruiser): fronteiras de módulo e camadas;
- testes unitários (Vitest) e do Java (`mvn verify`).

`pnpm test:integration` roda com Postgres real (Testcontainers ou o compose):

- isolamento por RLS (§5.2);
- fluxos de publicação, Diário e e-SIC.

`pnpm test:e2e` roda com Playwright no site e no painel, sobre o seed de demonstração:

- axe em todas as páginas do roteiro, com zero violações;
- Lighthouse CI com os orçamentos do §7;
- validação de PDF/A e de assinatura no fechamento do Diário.

Antes de cada marco: teste manual de acessibilidade (§7).

## 12. Marcos

Cada marco termina com demonstração gravada e critério de aceitação verificável.

**Antes do M1:** diagnóstico manual de 5 prefeituras e os primeiros e-mails, escritos à mão. Nenhum código antes disso.

**Depois do M1:** monitor interno do PNCP na versão mínima (§6.11), com limite de uma semana.

**Regra de construção:** M1 → monitor interno → M2a → D1 → D2 → D3 → D6 → D4 → D5 → D7. O M1 só recebe correções de erro. A demonstração funciona localmente com dados fictícios rotulados, usando a base do M2a e preservando 15 horas semanais para vendas. O M2b e os módulos em produção começam com uma prefeitura interessada.


**Venda antes de tudo pronto:** o Plano Norte prevê os primeiros contratos em abril ou maio de 2027. Esses contratos têm implantação em fases, com cronograma e aceite por entrega; o que já está pronto entra primeiro.

| Marco | Entrega | Critério de aceitação |
| --- | --- | --- |
| **M1** Diagnóstico de venda | CLI ou job que recebe a URL do portal, percorre com Playwright, aplica as verificações automáticas de `rules/pntp/`, compara com municípios parecidos (dados do `sources`) e gera o relatório em PDF (pela impressão do próprio Playwright, sem o serviço Java) e em texto para o corpo do e-mail | Diagnóstico das 5 prefeituras feitas à mão reproduz os achados manuais; relatório gerado em menos de 10 minutos por prefeitura |
| **M2a** Base e site de demonstração | Compose local, prefeitura fictícia e segundo órgão de teste, site e painel, RLS, identidade, auditoria e publicação | Isolamento comprovado, auditoria íntegra sob concorrência, Lighthouse móvel ≥ 95/100/95/100, axe, teclado e NVDA, publicação na home em menos de 5 s incluindo a fila, sem invalidar outro órgão. Medição Lighthouse com VLibras e publicação de ponta a ponta no fim da semana 1 |
| **M2b** Produção | Terraform, AWS, Cloudflare, domínio do cliente, backups, MFA, LGPD documentada e primeiro órgão real | Primeiro órgão real no ar com domínio próprio e restauração de backup testada |
| **D1** Transparência (10 dias) | Arquivo contábil fictício em formato existente, receitas, despesas, empenhos e CSV/JSON | A carga aparece no site com filtros e totais conciliados; erro rejeitado sem alterar a publicação; axe sem violações |
| **D2** e-SIC e SIC (7 dias) | Pedido sem documento obrigatório, protocolo, prazo, resposta e recurso | Cidadão acompanha a resposta; feriado e prorrogação conferidos; relatório anual disponível |
| **D3** Ouvidoria (3 dias) | Manifestações, prazos, respostas e relatório de gestão | Uma manifestação percorre o fluxo com papel `ouvidor` |
| **D6** Radar PNTP (4 dias) | Verificações locais de D1–D3, nota interna, evidências, prazos e relatórios mensais | A correção no D1 e a confirmação documental atualizam a nota, com isolamento entre órgãos |
| **D4** Diário Oficial (8 dias) | Matérias, aprovação, fechamento em PDF comum no worker e verificação pública por SHA-256 | Uma edição rotulada com três matérias é publicada e permanece imutável no banco |
| **D5** Envio ao PNCP (5 dias) | Pacote validado de dispensa ou pregão, fila local e acervo com anexos | A demonstração registra recibo simulado, exibe “Pronto para envio” e mantém o vínculo oficial pendente |
| **D7** Protocolo on-line (5 dias) | Carta de Serviços, abertura, anexos, fila, complementação e despacho | Requerimento passa por dois setores, recebe complemento e permite baixar o despacho pelo link privado |


## 13. Riscos técnicos conhecidos

- **Diário (PDF/A + PAdES + ICP-Brasil):** é a parte mais arriscada, e o problema costuma ser de especificação, não de código.
  - Antes de escrever o serviço, um teste de 3 dias: gerar um PDF/A de exemplo, validar no veraPDF, assinar em PAdES com um certificado A1 de teste e validar no validador do ITI.
  - O validador do ITI é usado desde o primeiro dia da implementação do Diário em produção, não no fim: a cadeia ICP-Brasil precisa estar configurada como fonte confiável no EU DSS.
  - Reservar 2 semanas para o ciclo gerar, validar e ajustar do PDF/A.
- **A1 ou A3:** com A3 (token), quem assina é o computador do servidor, não o nosso servidor, e o fluxo muda. Confirmar com o primeiro cliente antes de desenhar a assinatura.
- **Carimbo do tempo:** PAdES sem carimbo (B-B) atende muitos casos; se um TR exigir carimbo (B-T), a autoridade de carimbo do tempo é serviço pago. Orçar antes de prometer em contrato.
- **Migração do primeiro cliente:** anos de atos em PDF podem levar semanas. Importação em lote: os PDFs mais uma planilha com número, data, tipo e ementa; o que não vier com metadados entra como "a revisar". Estimar por cliente antes de prometer prazo.
- **Regras do PNTP:** `rules/pntp/` é editado por nós, em YAML validado por Zod, uma vez por ciclo. Um editor no painel só se a frequência de mudança justificar.

- **Credenciamento no PNCP:** validar as permissões do ambiente de treinamento no primeiro dia do D5. Estado de envio exige confirmação da plataforma.
- **Registro no INPI:** um pedido da plataforma, com módulos descritos e hash da versão depositada. Conferir se o certificado cobre o que o TR pede. Registro por módulo só quando explícito no TR.

## 14. Decisões em aberto

- **A1 e A3:** confirmar com os primeiros clientes qual certificado o responsável usa.
- **Carimbo do tempo:** qual ACT contratar, e quando.
- **Primeiro fornecedor de Siafic** com adaptador: depende do primeiro cliente.
- **Nuvem:** AWS ou Magalu Cloud, se algum edital exigir nuvem nacional.
- **Nome definitivo** do produto e domínio.
- **IP do cliente no M2b:** antes da produção, configurar `trustProxy` no Fastify para confiar apenas nos proxies autorizados da topologia final (CloudFront, ALB ou equivalentes). Validar o IP efetivo atrás da cadeia real, a separação dos limites por cliente e a rejeição de cabeçalhos de encaminhamento de origens não confiáveis.
- **Serviço S3 de desenvolvimento** (registrado em 30/11/2026): o MinIO deixou de publicar imagens no Docker Hub, e o Quay recusa a imagem sem login (HTTP 401, conferido com o Docker em 30/11/2026). No Compose, o MinIO fica desligado (profile `s3`). Isso não trava o 2.2. O 2.4 usa `platform/storage` com um adaptador local em `apps/api/.local/media` (configurável por `API_STORAGE_DIR`); o adaptador S3 de produção (M2b) usa a mesma interface. O serviço S3 local (MinIO com tag confirmada ou outro) fica para decidir depois.
