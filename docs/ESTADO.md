# Estado do projeto

> Atualize ao fim de cada passo. Última atualização: 30/11/2026.

## Onde estamos

- **Marco atual:** M2a (base e site de demonstração). **Passo 2.1 concluído em 30/11/2026** (Turborepo; `apps/api`, `apps/site`, `apps/admin`, `packages/contracts`, `packages/ui`; `infra/docker-compose.yml`; `pnpm dev`, `test`, `lint` e `typecheck`). **Passo 2.2 concluído em 30/11/2026** (papéis separados, migração Drizzle, RLS, função de resolução por host e testes com PostgreSQL real). O volume local do Postgres foi preservado. **Passo 2.3 concluído** (resolução do órgão por host, login Argon2id, sessão revogável no banco, seleção por membership e limites por IP e conta).
- **Feito e no GitHub:** passos 1 a 6 (inclusive as correções 5.5 a 5.12, o fechamento do passo 5 e o passo 6 inteiro: 6.1 a 6.5).
- **Identidade visual do M1:** índice e relatórios HTML/PDF compartilham paleta e tipografia da Mencer. Os cinco pilotos têm versões locais atualizadas a partir do Markdown salvo.
- **M1 congelado:** só recebe correções de erro. Quando um lote aponta erro, a correção passa na frente do M2a.
- **Passo 2.4 concluído em 30/11/2026:** guarda administrativo compartilhado e transacional, auditoria SHA-256 por órgão e API de páginas, notícias, menus, estrutura organizacional e Carta de Serviços. O fluxo rascunho → revisão → publicação preserva a versão pública até nova publicação. O histórico de versões é somente de inclusão. A migração `0002_site_audit.sql` adiciona quatro tabelas com RLS forçado. A API usa armazenamento local para imagens vinculadas a notícias. A migração foi aplicada no banco local. O teste de integração cobre papéis do painel, isolamento de leitura e gravação, duas publicações simultâneas e detecção de alteração na auditoria. O build da API e as 19 tarefas de typecheck, lint e testes do Turborepo passaram sem cache (11 testes da API e 347 do diag).
- **Revisão do 2.4:** o fundador aprovou a entrega original. Antes do 2.5, a API passou a registrar o SHA-256 da versão publicada e a conferir o conteúdo salvo no histórico e na cópia pública. A migração `0003_publication_audit.sql` preserva os hashes anteriores. `admin` e `publicador` podem retirar conteúdo do ar com auditoria e controle de revisão. O painel do 2.6 expõe a retirada, e a revalidação do órgão entra no 2.7. Migração aplicada no banco local. Build da API e 19 tarefas sem cache aprovados (11 testes da API e 347 do diag).
- **Passo 2.5 implementado em 30/11/2026:** site público por domínio, tema com contraste mínimo, home, páginas institucionais, notícias, busca provisória sobre conteúdo publicado e barra de acessibilidade. A migração `0004_public_org_profile.sql` foi aplicada no banco local. O Lighthouse móvel 13.6.0 mediu 100/100/100/100 (desempenho, acessibilidade, boas práticas e SEO) na home do build de produção com dados fictícios e o botão VLibras presente. O teste em Chromium verificou navegação por teclado e carregamento do widget oficial sob rede lenta simulada. NVDA e a conferência manual completa ficam no checklist do 2.8. Os builds de produção e as 19 tarefas sem cache passaram, incluindo 7 testes do site e 11 da API.
- **Revisão local do 2.5:** `http://localhost:3000/` abre a Prefeitura Municipal de Demonstração neste notebook. O PostgreSQL local vincula `localhost` e `demo.localhost` ao órgão fictício e tem uma página e duas notícias publicadas para revisão. A home, a página, a notícia e a busca devolveram HTTP 200. A amostra foi cadastrada no banco local. O seed completo segue previsto no 2.8.
- **Publicação de ponta a ponta:** no build de produção com API e PostgreSQL descartável, a notícia apareceu apenas no órgão certo em cerca de 100 ms, contando revisão, publicação e nova requisição à home. O critério com fila e revalidação por órgão será medido no 2.7.
- **Passo 2.6 concluído em 30/11/2026:** painel com login, escolha do órgão e telas de páginas, notícias, menus, estrutura organizacional e Carta de Serviços. O editor Tiptap é carregado ao abrir o conteúdo. O painel cobre rascunho, revisão, publicação, retirada, versões e auditoria por objeto. O teste no navegador confirmou a entrada e a retirada de uma notícia fictícia no portal público, além da prévia protegida da imagem. A API recusou, em teste, a requisição com órgão diferente do órgão da sessão. O editor foi conferido também no layout móvel. Os builds da API e do painel e as 19 tarefas de typecheck, lint e testes sem cache passaram.
- **Revisão local do 2.6:** painel em `http://127.0.0.1:5173/`. A conta de revisão está vinculada apenas à prefeitura fictícia. O arquivo local `apps/api/.local/painel-demo.txt`, ignorado pelo Git, contém e-mail e senha.
- **Próxima ação:** o fundador confere a nova rodada de Baianópolis e Pintadas (correção de categoria do link quebrado). Depois: proposta do 2.5b com white label e 3 temas (texto e capturas), ok do fundador, aplicação; testes do editor; 2.7 e 2.8.
- **Ambiente (30/11/2026):** repositório em `C:/dev/portal-municipal`, fora do OneDrive (copiado com `out/`, `.cache/` e `apps/pncp/.local/`; testes, lint e typecheck passam sem `EBUSY`). Worktree dos lotes em `C:/dev/portal-lote`, em `--detach`. Docker Desktop 29.9.3 com WSL 2; `infra/.env` local com senhas aleatórias; Postgres 16.16 e Mailpit sobem e ficam saudáveis; MinIO desligado (o Quay recusa a imagem sem login, ARCHITECTURE §14). A pasta antiga no OneDrive fica até o fundador apagá-la e não recebe mais commits.
- **Segundo lote da Bahia:** Adustina, Almadina, Aramari, Baianópolis, Brejões, Guajeru, Ipecaetá, Lajedão, Nordestina e Pintadas. Coleta sem cache no worktree separado. A revisão encontrou falsos “atende” de LDO/LOA em Aramari, Brejões, Nordestina e Almadina, contagem repetida de link em Baianópolis e status incorreto de coleta em Guajeru. **Corrigido em 30/11/2026** (fixtures reais em `apps/diag/test/fixtures/lote-ba-2/`): (1) só vale como listagem de LDO/LOA/PPA uma página no domínio do município ou de fornecedor, com linha de tabela que cite o instrumento (notícia, tag e formulário externo não contam); (2) o mesmo link quebrado sai uma vez só nos achados principais; (3) página inicial que não carregou vira “coleta não concluída”, e o texto distingue “não respondeu” de “não terminou de carregar”. **Rodada corrigida (30/11/2026, sem cache, worktree do lote):** Aramari, Brejões e Almadina passaram a tirar LDO/LOA das seções reais (“atende”); Nordestina saiu “não atende” em LDO e LOA pelas seções (listagens completas, “Totais 6” e “Totais 5”, de 2021 a 2025), a conferir; Baianópolis ficou com 2 achados principais, sem link repetido; Guajeru saiu “coleta não concluída” (página inicial não terminou de carregar em 30 s). **Conferência do fundador (30/11/2026):** 8 achados, 6 certos e 2 errados (placar abaixo). **Correção de categoria do link quebrado** (fixtures reais: home de Baianópolis, home e e-SIC de Pintadas): um link quebrado só acusa um critério se for o atalho dele (rótulo e destino da seção, sem ano nem assunto temático como escuta, audiência ou notícia) e se a mesma página não tiver outro caminho que funcione para o critério; o resto vira “link quebrado no menu”. Ipecaetá foi recusada por ausência no CSV do ciclo 2026.
- **Revisão dos passos 2.2 e 2.3:** o fundador rodou typecheck, lint e testes sem cache, conferiu as duas migrações no Postgres local e publicou `11ba05a` e `50ce568` no GitHub. Os testes da API agora exigem Docker Desktop rodando.
- **Ajustes antes do 2.4:** `pg` e `@types/pg` 8.23.1, Drizzle 0.45.4 e Testcontainers PostgreSQL 12.2.1. A 12.2.2 saiu em 19/11/2026 e aguarda completar duas semanas. A suíte de integração verifica permissões efetivas de tabela e coluna nas tabelas globais e `search_path` em toda função `SECURITY DEFINER` da aplicação. O `trustProxy` da produção está no ARCHITECTURE §14. Login bem-sucedido conta na janela de limite, conforme aceito. Validação sem cache: typecheck, lint e 19 tarefas do Turborepo passaram; **10 testes da API** (7 com PostgreSQL real) e **347 do diag**.
- **Comandos de banco e testes:** com Compose saudável e as três senhas preenchidas em `infra/.env`, rode `pnpm --filter api db:prepare` para provisionar e migrar. `pnpm test:integration` valida em PostgreSQL isolado pelo Testcontainers.
- **Monitor do PNCP:** versão mínima implementada, sem o envio por e-mail (SES não configurado); aguarda a revisão do fundador.
- **Pendências de venda (não bloqueiam o 2.1):** registrar o envio ou a data dos cinco e-mails do piloto e o bloco semanal fixo de vendas.

## Prazo

**M1 pronto para diagnósticos em escala no início de janeiro de 2027**, quando abre a janela de vendas do Plano Norte (seção 7.3: janeiro a abril). Melhoria que ameaçar esse prazo vira "não verificado" e fica para depois.

## Meta que manda nas prioridades (Plano Norte, seções 10.5 e 14)

Até 30/04/2027: 60 diagnósticos enviados, pelo menos 5 respostas de controladores internos e 1 contrato assinado ou 2 propostas formais. O M1 precisa de 1 a 3 achados **certos** por cidade; cobertura vem depois de eliminar resultados errados.

## Placar da conferência no portal

Atualize a cada nova conferência do fundador.

| Data | Situação | Conferidos | Certos | Errados | Observação |
| --- | --- | --- | --- | --- | --- |
| 29/11/2026 | não atende | 6 | 4 | 2 | Jitaúna, LOA (corrigido no 5.11) e Souto Soares, RREO (corrigido no 5.12). |
| 29/11/2026 | parcial | 3 | 3 | 0 | |
| 30/11/2026 | não atende | 8 | 5 | 3 | Lote de 10 cidades novas da BA. Errados: Apuarema e Taperoá, RREO do 5º bimestre (dia do prazo contado como vencido); Taperoá, LDO 2026 (coluna Período ignorada). Certo com texto errado: Barra da Estiva, RREO (cita o 5º bimestre à toa). Certo com prova errada: Macajuba, PPA (evidência de outra página). |
| 30/11/2026 | parcial | 5 | 2 | 3 | Lote de 10 cidades novas da BA. Errados: Lagoa Real, "sem HTTPS" (coleta falhou, evidência `about:blank`); Macajuba, receitas (link de convênios, 5.1); Macajuba, e-SIC (link externo). |
| 30/11/2026 (2ª rodada) | não atende | 9 | 8 | 1 | Mesmo lote, depois das 6 correções. Errado: Lagoa Real, LOA (conclusão certa, prova `about:blank`). Macajuba, RREO e RGF de 2026: certos (o fundador abriu os 106 registros). |
| 30/11/2026 (2ª rodada) | parcial | 4 | 2 | 2 | Errados: Macajuba, série histórica de RREO e RGF (2024 tem 6/6 e 3/3 nas páginas seguintes da tabela, que mostra 15 de 106 registros). |
| 30/11/2026 (3ª rodada) | não atende | 7 | 7 no escopo das seções | 0 nesse escopo | Depois das correções A (tabela paginada) e B (`about:blank`). Floresta Azul: coleta não concluída (10 min). Lagoa Real: tudo não verificado (o portal bloqueia navegador automatizado, ver Pendências). |
| 30/11/2026 (3ª rodada) | parcial | 4 | 4 no escopo verificado | 0 nesse escopo | Macajuba, série histórica com os 106 registros: 2023 em 0/6 (RREO) e 0/3 (RGF); 2024 e 2025 completos. |
| 30/11/2026 (2º lote, rodada corrigida) | não atende | 4 | 4 | 0 | Nordestina, LDO e LOA 2026 (seções de 2021 a 2025); Almadina, RREO do 4º bimestre; Adustina, RREO do 3º e do 4º bimestre. |
| 30/11/2026 (2º lote, rodada corrigida) | parcial | 4 | 2 | 2 | Certos: Baianópolis, menu (Receitas e RH em 404); Pintadas, LGPD. Errados, de categoria: Baianópolis, LDO/LOA pelo link “Escuta Pública” (página da escuta de 2023); Pintadas, e-SIC pelo 404 da “Lei de Acesso à Informação” (o link “E-sic” da mesma home abre o e-SIC). |

**Revisão de Macajuba (30/11/2026, 08h07 de Fortaleza):** a [listagem fiscal](https://macajuba.ba.gov.br/documentos/?tipo=relatorio-da-responsabilidade-fiscal), sem filtro de ano, carregou os 106 registros. Nela, 2023 ficou em 0/6 bimestres (RREO) e 0/3 quadrimestres (RGF), 2024 e 2025 ficaram completos e 2026 mostrou somente o 1º bimestre do RREO e nenhum quadrimestre do RGF. O [Diário Oficial de janeiro de 2024](https://doem.org.br/ba/macajuba/diarios/2024/1) lista o RREO do 6º bimestre e o RGF do 3º quadrimestre nas edições 2.639 e 2.638. A [home da prefeitura](https://macajuba.ba.gov.br/) aponta o RREO do 2º bimestre e o RGF do 1º quadrimestre de 2026. Limitar a redação dos achados à ausência na seção fiscal examinada.

**Revisão dos demais achados (30/11/2026, 08h12 de Fortaleza):**

- **Barra da Estiva (4):** as seções de [LDO](https://transparencia.barradaestiva.ba.gov.br/ldo) e [LOA](https://transparencia.barradaestiva.ba.gov.br/loa) listavam 2023 a 2025. O [PPA](https://transparencia.barradaestiva.ba.gov.br/ppa) listava 2018–2021 e 2022–2025. A [seção de RREO](https://transparencia.barradaestiva.ba.gov.br/rreo) listava apenas os bimestres 1 e 2 de 2026. A API do SICONFI retornou o Anexo 1 para o [3º bimestre](https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?an_exercicio=2026&nr_periodo=3&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%2001&id_ente=2902807) e para o [4º bimestre](https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?an_exercicio=2026&nr_periodo=4&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%2001&id_ente=2902807). A conclusão fica limitada às respectivas seções do portal.
- **Macajuba, PPA (1):** a [seção de PPA](https://macajuba.ba.gov.br/documentos/?tipo=plano-plurianual) exibia a Lei 221/2017 e o PPA 2022–2025. A [edição 3.395 do Diário Oficial](https://macajuba.ba.gov.br/wp-includes/ExternalApps/downloader.php?hurl=aHR0cDovL2RvZW0ub3JnLmJyL2JhL21hY2FqdWJhL2FycXVpdm9zL2Rvd25sb2FkLzYwMmM0Y2U1YWQ4MDA1MzllNGFjZDgzZmNlN2EzYjdlLzY2ZWY4MTRkYWUwNGM2MzkxMWNhMGM3Mjk2MDI3NGNhLnBkZg%3D%3D), de 24/10/2025, publicou a Lei 329/2025 que institui o PPA 2026–2029. O achado é a ausência do plano vigente na seção de PPA.
- **América Dourada (2):** os atalhos de [LDO](https://www.americadourada.ba.gov.br/acesso-a-informacao/lei-de-diretrizes-orcamentarias-ldo) e [LOA](https://www.americadourada.ba.gov.br/acesso-a-informacao/lei-orcamentaria-anual-loa) no [mapa do portal](https://www.americadourada.ba.gov.br/portal-da-transparencia/mapa-do-site) redirecionaram para `/erro/404`, com página de conteúdo indisponível e resposta HTTP 200. O achado diz respeito aos dois atalhos.

A conferência técnica abrangeu os 11 achados da terceira rodada. A aprovação do fundador para usar os achados no contato e iniciar o 2.2 fica pendente.

**Lote de 30/11/2026: 13 achados, 7 certos e 6 errados.** A ferramenta ainda não está pronta para cidades novas. Correções feitas em 30/11/2026 (M1, correção de erro), cada uma com fixture real que falha antes e passa depois: prazo inclusivo (e1def96); coluna Período/Ano e "Lei Orçamentária de AAAA" (de6c98a); página que não carregou não vira achado (6fac844); transferências/convênios não são receitas (8ab3c32); link quebrado só no domínio do município ou de fornecedor reconhecido, com a Sudoeste Informática cadastrada para manter o achado certo de Souto Soares (2057cdb); evidência é a listagem examinada, com a espera por estabilidade corrigida para páginas com uma tabela de dados e outra vazia (3591aed). O mesmo lote roda de novo com --sem-cache (o cache guardava as leituras erradas); o monitor do PNCP pode avançar em paralelo conforme autorização do fundador. A conferência do lote corrigido continua pendente para o M2a, e depois vem um segundo lote com outras 10 cidades.

## Decisões recentes

| Data | Decisão |
| --- | --- |
| 30/11/2026 | **Passo 2.1 do M2a.** Versões fixas, cada uma com pelo menos duas semanas de publicada (Next 16.4.6, NestJS 12.5.0, Vite 8.3.8, Turbo 2.11.11, React 19.3.1, Tailwind 4.3.5). Pacotes auxiliares aprovados (ARCHITECTURE §3). A API compila com `tsc` (decorators), sem SWC. Serviço S3 de desenvolvimento em aberto (ARCHITECTURE §14): no 2.4, `platform/storage` com adaptador em pasta local. Lotes do M1 num worktree próprio depois da mudança para `C:/dev`. |
| 30/11/2026 | **M2a começa agora, pelo passo 2.1, em paralelo ao lote corrigido do M1.** O M2a não toca em `apps/diag` nem no que o lote usa; correções do M1 passam na frente. O monitor do PNCP fica como está, aguardando revisão. Spec do M2 na v0.3: Docker e repositório fora do OneDrive como pré-requisitos do 2.2; CSRF (`SameSite=Strict` + `Origin`), proxy do Vite e `@node-rs/argon2` definidos (ARCHITECTURE §6.1); semana 1 redistribuída; calendário e segundo lote do M1 registrados. |
| 29/11/2026 | Plano Norte versionado em `docs/strategy/plano-norte.md`, só leitura, fonte de verdade de negócio. |
| 29/11/2026 | O "total de essenciais = 38" do CSV conta **itens de verificação** dos 12 critérios essenciais do Executivo (1.1, 1.2, 3.1, 3.2, 4.1, 4.2, 4.3, 11.5, 11.6, 11.8, 11.9, 11.10), não critérios. Corrige um erro da spec original (passo 5.8). |
| 29/11/2026 | O CSV não diz qual item essencial ficou pendente: o relatório não adivinha. |
| 29/11/2026 | Câmaras fora de escopo até o primeiro contrato (ideia futura: o mesmo CSV traz as câmaras, com 26 itens essenciais). |
| 29/11/2026 | Cartilha PNTP: consultar só a página do critério em implementação e citar a página no código ou no teste. |
| 29/11/2026 | Formato do `--lote`: CSV com `ibge` e `url` opcional (spec M1, seção 2). |
| 29/11/2026 | **Lista de anexos do RREO não será validada agora.** Os relatórios de Piatã e Jitaúna já mostram todos os anexos de referência encontrados; validar a lista só trocaria "não verificado" por "atende", sem gerar achado. **Causa do 11.6 em Piatã e Jitaúna: desconhecida; os anexos de referência estão presentes nos PDFs atuais.** |
| 29/11/2026 | **Mudança de regra (a única do passo 6, aprovada pelo fundador): item publicado na seção errada.** Antes de um "não atende" por período ou exercício ausente (atualidade de RREO/RGF, exercício vigente de LDO/LOA/PPA), o item é procurado nas outras listagens já coletadas da mesma prefeitura. Achou: "parcial", com o texto "publicado em <data>, mas cadastrado na seção de <X>; a Cartilha pede a seção própria (p. 44)", e a evidência aponta a listagem onde está. Caso real: o RGF do 2º quadrimestre de 2026 de Souto Soares, na seção de LDO. |
| 29/11/2026 | Apresentação: "página da seção" de 3.1, 4.1, 11.5 e 11.6 sai como "(página encontrada)", com "atualidade e série histórica não conferidas" quando elas não estão no relatório (achar a página não é atender o critério; caso real: Radar reprovou o 4.1 de Souto Soares na série histórica). A captura de atalho quebrado mostra a página de destino. |
| 29/11/2026 | SICONFI: o relatório só afirma o que a ferramenta conferiu; o fundador acrescenta o SICONFI no e-mail de Aiquara. |
| 29/11/2026 | Aiquara, RREO: a acusação fica. O texto da atualidade passa a dizer o que a seção tem e todos os períodos exigíveis ausentes do ano, citando a seção própria (Cartilha p. 44). O dado do SICONFI foi conferido pelo fundador, não pelo diagnóstico, e por isso não entra no texto gerado automaticamente. |

## Plano do passo 6 (só apresentação)

1. ~~**6.1** Relatório em PDF.~~ Feito.
2. ~~**6.2** Modo `--lote`.~~ Feito.
3. ~~**6.3**~~ Feito. Linguagem para o controlador: cada item com nome legível e critério do PNTP ("11.9 — LDO do exercício vigente"), código interno só no `evidencias.json`; situações por extenso; datas no horário de Brasília ("29/11/2026, 22:03"); fornecedores em uma linha ("Fornecedores: Fator Sistemas (transparência), IPM (e-SIC)").
4. ~~**6.4**~~ Feito (PNG da página inteira, uma por URL; PDF não é capturado e o relatório diz por quê; falha na captura não muda resultado). Capturas de tela de cada achado "não atende" e "parcial" em `capturas/`, citadas no relatório.
5. ~~**6.5**~~ Feito (também `resumo.json` em cada pasta, que alimenta o índice; o índice é regerado a cada diagnóstico; servidor em 127.0.0.1:4173, só GET/HEAD, preso a `out/`). `relatorio.html` em cada pasta de saída; `out/index.html` com todos os diagnósticos (cidade, índice, contagem de cada situação, link); `pnpm diag:ver` serve `out/` em localhost, só leitura, sem framework.

## Fechamento do passo 5 (29/11/2026)

| Cidade | Achados principais do relatório | Achado manual (achados-piloto.md) |
| --- | --- | --- |
| Piatã | Nenhum problema confirmado; RREO em dia e série completa; anexos de referência todos encontrados | 11.6 RREO: causa desconhecida (ver decisões). |
| Jitaúna | Nenhum problema confirmado | 11.6 RREO: causa desconhecida (ver decisões). |
| Ibitiara | LDO e LOA com link quebrado (404); série do RREO "não verificado" porque a paginação do portal leva a /erro/404 | 3.1, 4.1-4.3 (receitas/despesas da Fator): fora do alcance do M1 hoje. |
| Souto Soares | LDO 2026 ausente; RGF 2º quadr. 2026 ausente; atalho "Patrimônio Municipal" quebrado | LDO 2026 ausente: **reproduzido**. |
| Aiquara | PPA vigente ausente da seção; RREO: 1º, 3º e 4º bimestres de 2026 ausentes da seção | 3.1 receitas: fora do alcance do M1 hoje. |

Lacunas de cobertura (não geram acusação, só "não verificado"): RGF das listagens SAI (Piatã, Jitaúna, Aiquara) sem período reconhecido; receitas e despesas (Fator Sistemas).

## Ideias futuras

- **Consulta à API do SICONFI** (Tesouro Nacional): conferir se o RREO/RGF ausente do portal foi entregue ao Tesouro, como o fundador fez à mão em Aiquara. Seria uma fonte nova de dados; hoje o relatório só afirma o que a ferramenta confere no portal.
- **Câmaras municipais**: fora de escopo até o primeiro contrato.

## Pendências conhecidas

- **Lagoa Real:** a coleta da 3ª rodada terminou em `about:blank`. A correção também trata o redirecionamento para o GitHub como não verificado, mesmo com HTTPS e HTTP 200. Destinos no domínio do município e de fornecedores reconhecidos seguem aceitos.
- O RGF de Souto Soares na seção de LDO foi resolvido pela regra do item na seção errada.
