# Estado do projeto

> Atualize ao fim de cada passo. Última atualização: 30/11/2026.

## Onde estamos

- **Marco atual:** M2a (base e site de demonstração), passo 2.1, em paralelo ao lote corrigido do M1 (decisão do fundador de 30/11/2026). O 2.2 em diante exige o Docker Desktop instalado e o repositório fora do OneDrive.
- **Feito e no GitHub:** passos 1 a 6 (inclusive as correções 5.5 a 5.12, o fechamento do passo 5 e o passo 6 inteiro: 6.1 a 6.5).
- **Identidade visual do M1:** índice e relatórios HTML/PDF compartilham paleta e tipografia da Mencer. Os cinco pilotos têm versões locais atualizadas a partir do Markdown salvo.
- **M1 congelado:** só recebe correções de erro. Quando um lote aponta erro, a correção passa na frente do M2a.
- **Próxima ação:** terminar o passo 2.1 (esqueleto do monorepo) e conferir com o fundador a 3ª rodada do lote de 10 prefeituras da Bahia.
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
| 30/11/2026 | **M2a começa agora, pelo passo 2.1, em paralelo ao lote corrigido do M1.** O M2a não toca em `apps/diag` nem no que o lote usa; correções do M1 passam na frente. O monitor do PNCP fica como está, aguardando revisão. Spec do M2 na v0.3: Docker e repositório fora do OneDrive como pré-requisitos do 2.2; CSRF (`SameSite=Strict` + `Origin`), proxy do Vite e `@node-rs/argon2` definidos (ARCHITECTURE §6.1); semana 1 redistribuída; calendário e segundo lote do M1 registrados. |
| 29/11/2026 | não atende | 6 | 4 | 2 | Jitaúna, LOA (corrigido no 5.11) e Souto Soares, RREO (corrigido no 5.12). |
| 29/11/2026 | parcial | 3 | 3 | 0 | |
| 30/11/2026 | não atende | 8 | 5 | 3 | Lote de 10 cidades novas da BA. Errados: Apuarema e Taperoá, RREO do 5º bimestre (dia do prazo contado como vencido); Taperoá, LDO 2026 (coluna Período ignorada). Certo com texto errado: Barra da Estiva, RREO (cita o 5º bimestre à toa). Certo com prova errada: Macajuba, PPA (evidência de outra página). |
| 30/11/2026 | parcial | 5 | 2 | 3 | Lote de 10 cidades novas da BA. Errados: Lagoa Real, "sem HTTPS" (coleta falhou, evidência `about:blank`); Macajuba, receitas (link de convênios, 5.1); Macajuba, e-SIC (link externo). |
| 30/11/2026 (2ª rodada) | não atende | 9 | 8 | 1 | Mesmo lote, depois das 6 correções. Errado: Lagoa Real, LOA (conclusão certa, prova `about:blank`). Macajuba, RREO e RGF de 2026: certos (o fundador abriu os 106 registros). |
| 30/11/2026 (2ª rodada) | parcial | 4 | 2 | 2 | Errados: Macajuba, série histórica de RREO e RGF (2024 tem 6/6 e 3/3 nas páginas seguintes da tabela, que mostra 15 de 106 registros). |

**Lote de 30/11/2026: 13 achados, 7 certos e 6 errados.** A ferramenta ainda não está pronta para cidades novas. Correções feitas em 30/11/2026 (M1, correção de erro), cada uma com fixture real que falha antes e passa depois: prazo inclusivo (e1def96); coluna Período/Ano e "Lei Orçamentária de AAAA" (de6c98a); página que não carregou não vira achado (6fac844); transferências/convênios não são receitas (8ab3c32); link quebrado só no domínio do município ou de fornecedor reconhecido, com a Sudoeste Informática cadastrada para manter o achado certo de Souto Soares (2057cdb); evidência é a listagem examinada, com a espera por estabilidade corrigida para páginas com uma tabela de dados e outra vazia (3591aed). O mesmo lote roda de novo com --sem-cache (o cache guardava as leituras erradas); o monitor do PNCP pode avançar em paralelo conforme autorização do fundador. A conferência do lote corrigido continua pendente para o M2a, e depois vem um segundo lote com outras 10 cidades.

## Decisões recentes

| Data | Decisão |
| --- | --- |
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

- Nenhuma em aberto. (O RGF de Souto Soares na seção de LDO foi resolvido pela regra do item na seção errada.)
