# Revisão de dezembro de 2026: demonstração completa antes da produção

> Aprovada pelo fundador em 01/12/2026 com os ajustes registrados abaixo. A etapa 2 atualiza os documentos e prepara a spec do D1 para aprovação antes de qualquer código.

## 1. Por que revisar

Os dois Termos de Referência em `docs/research/trs/` pedem um **pacote**: site, transparência, acesso à informação, Diário Oficial e, às vezes, envio ao PNCP, protocolo e e-mail. América Dourada exige ainda, no aceite, uma demonstração do sistema funcionando (TR 4.4). Com só o site, o Portal Municipal não disputa nenhum dos dois.

**São só 2 casos.** O TR completo de Mata de São João ainda não chegou; a coluna dela usa o objeto publicado. A frequência abaixo é um sinal, não uma estatística.

### Evidência: o que cada TR pede

| Item | América Dourada (PE 024/2026) | Mata de São João (CD 01/2026) | Frequência |
| --- | --- | --- | --- |
| Site institucional | Sim ("home page institucional", item 6) | Sim (novo website oficial) | 2 de 2 |
| Portal da transparência | Sim (item 6) | Sim | 2 de 2 |
| Acesso à informação (SIC, e-SIC) | Sim (item 6) | Sim ("portal de acesso à informação") | 2 de 2 |
| Diário Oficial eletrônico | Sim (item 2) | Sim (edição, diagramação, publicação) | 2 de 2 |
| Ouvidoria | Sim (item 6 e atestado a.4) | Não citada no aviso | 1 de 2 |
| Gestão dos atos da Lei 14.133 com envio ao PNCP | Sim (item 5; aceite exige Diário integrado ao PNCP) | Não citada | 1 de 2 |
| Protocolo on-line | Sim (objeto e atestado a.2) | Não citado | 1 de 2 |
| E-mail institucional com hospedagem | Sim (item 3) | Não citado | 1 de 2 |
| Cadastro de fornecedores | Sim (item 3) | Não citado | 1 de 2 |
| Publicação no DOU | Sim (item 1, 1.100 cm) | Não | 1 de 2 |
| Publicação em jornal | Sim (item 4, 1.100 cm) | Não | 1 de 2 |
| Hospedagem e treinamento | Implícitos | Sim (citados no objeto) | 2 de 2 |
| Registro dos sistemas no INPI | Sim (itens 2, 3, 5 e 6) | Desconhecido (TR pendente) | 1 de 1 conhecido |
| Atestados de capacidade técnica | Sim (5 parcelas) | Desconhecido | 1 de 1 conhecido |
| Demonstração no aceite | Sim (TR 4.4) | Desconhecido | 1 de 1 conhecido |

O que aparece nos dois: **site, transparência, acesso à informação e Diário**. É o núcleo da oferta.

## 2. Nova estratégia de construção

1. **Demonstração completa primeiro.** Uma versão de demonstração de cada módulo, rodando local com dados fictícios, de ponta a ponta. O objetivo é cumprir uma demonstração exigida em TR e mostrar o pacote numa reunião, sem prometer integração que não existe. Tudo que for de demonstração fica rotulado como tal na tela.
2. **Produção módulo a módulo, só com uma prefeitura interessada.** A regra do Plano Norte continua (seção 12): o M2b e cada módulo em produção só começam com um interessado à frente.
3. **Mesma base do M2a.** Os módulos de demonstração usam o mesmo monorepo, a API com RLS, a auditoria e o painel existentes. Não é protótipo descartável: é a primeira fatia de cada módulo, com escopo cortado.

## 3. Módulos de demonstração

Prazo máximo em **dias de construção** (8 horas). O calendário da seção 8 encaixa esses dias na capacidade semanal restante após as 15 horas de vendas da seção 7.

### D1. Transparência

- **Mostra:** receitas (prevista e arrecadada), despesas (empenhado, liquidado e pago, com credor, elemento e fonte) e a lista de empenhos, com os filtros mínimos do PNTP (exercício, período, órgão, credor, elemento, fonte). Exportação em CSV e JSON. Data da última atualização em cada página. Rotas fixas `/transparencia/...`.
- **Fica de fora:** adaptador de cada fornecedor de Siafic, folha, licitações, contratos, diárias, exportação XLSX e API aberta com OpenAPI.
- **Dados:** **importação de um formato que o sistema contábil já exporta**, validado na spec a partir da MSC do Tesouro e dos leiautes do TCM-BA. Só definir formato próprio se nenhum candidato servir. A demonstração usa arquivos fictícios, com validação e conciliação de totais (empenhado ≥ liquidado ≥ pago).
- **Prazo máximo:** 10 dias.
- **Pronto quando:** um arquivo fictício importado pelo painel aparece no site com os filtros do PNTP; um arquivo com total inconsistente é recusado com relatório; a exportação CSV devolve o mesmo que a tela; o axe dá zero violações.

### D2. e-SIC e SIC

- **Mostra:** pedido de informação sem exigir documento (critério 12.4 do PNTP), número de protocolo, acompanhamento por link, prazo da LAI (20 dias, mais 10 com justificativa) calculado com feriados de `rules/`, resposta, recurso em 1ª instância, aviso por e-mail (Mailpit) e relatório estatístico anual. Página do SIC com unidade, contatos e horário.
- **Fica de fora:** 2ª instância de recurso, login gov.br, respostas públicas com anonimização e envio real de e-mail.
- **Dados:** pedidos fictícios criados pela própria demonstração.
- **Prazo máximo:** 7 dias.
- **Pronto quando:** um pedido feito no site recebe protocolo, aparece no painel do papel `sic` com o prazo certo (testado com feriado e prorrogação), é respondido e o cidadão vê a resposta pelo link; o relatório anual conta os pedidos fictícios.

### D3. Ouvidoria

- **Mostra:** manifestações da Lei 13.460 (reclamação, denúncia, sugestão, elogio, solicitação), protocolo, prazo de 30 dias prorrogável por mais 30, resposta e relatório de gestão simples. Página com o atendimento presencial.
- **Fica de fora:** "simplifique", denúncia anônima com sigilo reforçado e integração com o Fala.BR.
- **Dados:** manifestações fictícias.
- **Prazo máximo:** 3 dias, reaproveitando protocolo, prazo e avisos do D2.
- **Pronto quando:** uma manifestação percorre registro, prazo, resposta e relatório, com o papel `ouvidor`.

### D4. Diário Oficial

- **Mostra:** matérias (`editor`), aprovação (`publicador`), montagem da edição (`diario_responsavel`) com numeração sequencial sem buracos, fechamento em PDF, publicação, verificação pública pelo código da edição e errata como nova matéria.
- **Fica de fora, e aparece escrito na tela:** PDF/A validado, assinatura ICP-Brasil e carimbo do tempo. A edição de demonstração sai em **PDF comum, sem assinatura**, com a marca "Edição de demonstração". O worker do pg-boss gera o PDF com Playwright fora da requisição HTTP. O serviço Java (PDF/A e PAdES, §6.4 da ARCHITECTURE) só entra com o primeiro cliente, depois do teste de 3 dias previsto no §13.
- **Dados:** matérias fictícias.
- **Prazo máximo:** 8 dias.
- **Pronto quando:** uma edição com três matérias fecha, gera PDF, aparece em `/diario-oficial`, a verificação pública confirma o SHA-256 do arquivo e uma tentativa de alterar a edição publicada falha no banco.

### D5. Envio ao PNCP

- **Mostra:** a partir de uma matéria do Diário do tipo aviso de licitação ou extrato de contrato, o sistema monta os dados no formato do Manual de Integração do PNCP e envia, ou registra o envio.
- **Fica de fora:** envio em produção. Para enviar ao PNCP de verdade, o órgão (ou o sistema dele) precisa estar credenciado; isso depende de cada prefeitura.
- **Dados:** matérias fictícias do D4.
- **Prazo máximo:** 5 dias.
- **Pronto quando:** o envio vai para o ambiente de treinamento do PNCP, **se o credenciamento permitir**; se não permitir, o pacote gerado é validado contra o esquema do manual e o painel mostra "pronto para envio", sem dizer que foi enviado. A premissa é conferida no primeiro dia (seção 10).

### D6. Radar PNTP

- **Mostra:** as regras do M1 rodando sobre o próprio portal de demonstração. Nota estimada, critérios atendidos e pendentes em ordem de importância, com evidência e explicação de como resolver, numa tela do painel. Nunca promete nota nem selo.
- **Fica de fora:** robô agendado, alertas de prazo da LRF, níveis assistido e documental e relatório mensal.
- **Dados:** o portal de demonstração, lido pelo robô do M1.
- **Prazo máximo:** 4 dias.
- **Pronto quando:** o painel mostra a nota estimada do portal de demonstração com cada pendência ligada à página da Cartilha, e uma pendência corrigida no conteúdo some na rodada seguinte.

### D7. Protocolo on-line

- **Mostra:** abertura de requerimento pelo site com número, anexos, tramitação entre setores no painel, despacho, conclusão e consulta pública pelo número.
- **Fica de fora:** assinatura digital de documentos, processo eletrônico completo e integração com outros sistemas.
- **Dados:** requerimentos fictícios.
- **Prazo máximo:** 5 dias, reaproveitando protocolo e anexos do D2.
- **Pronto quando:** um requerimento aberto no site tramita por dois setores e o cidadão vê cada etapa pelo número.

**Total: 42 dias de construção.**

## 4. O que não vamos construir

DOU, jornal, hospedagem de e-mail institucional e cadastro de fornecedores ficam fora do produto. A Mencer não participa de lote que os inclua se o edital vedar consórcio ou subcontratação. A revenda de e-mail será reavaliada após a análise de 5 TRs. A tabela preserva as alternativas avaliadas na proposta.

| Item | Fora do produto | Parceria | Revenda |
| --- | --- | --- | --- |
| **Publicação no DOU** | **Prós:** nenhum esforço; não é software. **Contras:** perde o lote global quando ele vem junto. | **Prós:** a agência parceira publica e fatura à parte. **Contras:** só serve quando o edital permite subcontratar; em América Dourada, consórcio é vedado (TR 8.3.2.1). | **Prós:** entra no preço do pacote. **Contras:** é serviço de intermediação, com responsabilidade por prazo de publicação legal e margem baixa. |
| **Publicação em jornal** | Igual ao DOU. | Igual ao DOU, com jornal regional. | Igual ao DOU. |
| **Hospedagem de e-mail institucional** | **Prós:** sem suporte de e-mail, que é trabalhoso. **Contras:** perde o item quando vem no lote. | **Prós:** provedor parceiro atende direto. **Contras:** dois fornecedores para a prefeitura. | **Prós:** revenda de um provedor conhecido, com margem pequena e baixo esforço; a página institucional já lida com o domínio. **Contras:** a Mencer vira primeiro atendimento de e-mail. |
| **Cadastro de fornecedores** | **Prós:** fica com o sistema de compras da prefeitura. **Contras:** perde o item no lote. | **Prós:** fornecedor de compras parceiro. **Contras:** mesmo problema de subcontratação. | Não se aplica. Poderia virar funcionalidade pequena no futuro, mas não entra agora (regra das funcionalidades, Plano Norte 1.4). |

Em qualquer caminho, vale a regra de integridade: não participamos de lote cujo escopo não conseguimos entregar, e nunca sugerimos TR que favoreça a nossa solução.

## 5. Trilha de habilitação

Datas propostas. O que depende de terceiros (Junta, contador, INPI) leva a data do pedido, não a da conclusão.

| Até | Item | Detalhe |
| --- | --- | --- |
| 11/12/2026 | **e-CNPJ A1** | Também é exigido para assinar o pedido no INPI: o sistema do INPI aceita só assinatura com certificado ICP-Brasil e recusa a assinatura gov.br ([guia básico do INPI](https://www.gov.br/inpi/pt-br/servicos/programas-de-computador/guia-basico)). |
| 11/12/2026 | **CNAEs** | Pedir a inclusão dos CNAEs do Plano Norte (seção 19): 6201-5/01, 6202-3/00, 6203-1/00, 6311-9/00, 6319-4/00 e 6209-1/00. |
| 18/12/2026 | **Contador: balanço** | América Dourada pede balanço dos dois últimos exercícios, ou balanço de abertura para empresa com menos de um ano (TR 8.5). Confirmar o que a Mencer consegue apresentar. |
| 18/12/2026 | **Registro do software no INPI** | Código 730, **R$ 210,00**. A tabela de programas de computador não tem coluna de desconto, então ME/EPP paga o mesmo ([tabela de retribuições de programas de computador](https://www.gov.br/inpi/pt-br/servicos/programas-de-computador/NovaTabeladeRetribuiesINPI_SOFTWARE_versofinal.pdf); Portaria GM/MDIC nº 110/2025, Portaria INPI/PR nº 10/2025 e apostila de 31/10/2025). Prazo: "Após a confirmação do pagamento, o tempo para seu registro ser publicado é de até 10 dias, contados da data do pedido do registro" ([guia básico](https://www.gov.br/inpi/pt-br/servicos/programas-de-computador/guia-basico)). O pedido leva o resumo hash do código-fonte (o código não é enviado) e a Declaração de Veracidade assinada com certificado ICP-Brasil. Validade de 50 anos (Lei 9.609/1998, art. 2º, § 2º). O registro não é obrigatório por lei (mesmo artigo, § 3º), mas o TR de América Dourada o exige. Decisão: um pedido para a plataforma **Portal Municipal**, com os módulos listados na descrição do escopo e o hash do código da versão depositada. Registro por módulo só quando um TR exigir explicitamente. |
| 08/01/2027 | **Certidões** | Federal e dívida ativa da União, FGTS, trabalhista, estadual, municipal e falência. As de 30 dias vencem rápido: renovar antes de cada proposta. |
| 15/01/2027 | **SICAF** | Cadastro no Compras.gov.br. |
| 29/01/2027 | **Plataformas de pregão** | Licitações-e2 do Banco do Brasil (usada em América Dourada) e as que aparecerem no monitor do PNCP. |
| 29/01/2027 | **Advogado de licitações** | Revisar a estratégia, a vigência em dispensa e o uso de parceria ou subcontratação (Plano Norte 8.3). |

**Primeiro atestado.** Pregões como o de América Dourada pedem atestados que a Mencer ainda não tem. Três caminhos, que podem correr juntos:

1. **Plano "só site" em dispensa** (R$ 1.200 por mês, Plano Norte 7), numa prefeitura do funil. É o caminho já previsto.
2. **Contrato pequeno de um módulo**, por exemplo transparência ou e-SIC numa prefeitura que já tem site, também por dispensa.
3. **Cliente de direito privado real.** América Dourada aceita atestado emitido por pessoa jurídica de direito privado (TR 8.6, a). Só vale se o serviço for real e prestado.

Um atestado só sai depois de algum tempo de execução satisfatória. Contrato em abril tende a dar atestado no meio do ano. Até lá, a entrada é por dispensa, como o Plano Norte já prevê.

## 6. O que não muda

- **Ponto de não retorno em 30/04/2027:** 60 diagnósticos enviados, pelo menos 5 respostas de controladores e 1 contrato assinado.
- **M1 em escala em janeiro:** lotes de 10 cidades, a partir dos 19 de `lote_nov`.
- **Bloco semanal de vendas,** fixo e protegido.
- **Integridade:** nenhum TR direcionado; a prefeitura escreve, justifica e aprova os próprios documentos.
- **Produção só com interessado:** o M2b e cada módulo em produção esperam uma prefeitura.
- **Diário depende de lei municipal:** o módulo só é ativado em produção depois da lei que o institui.

## 7. Horas de vendas protegidas

**15 horas semanais inegociáveis para vendas**, cobrindo e-mails, lotes, respostas e propostas. O restante da semana fica livre para construção.

Se a construção consumir parte das 15 horas protegidas de uma semana, a semana seguinte começa pelas vendas. No ponto de checagem de 30/04, vale a regra do Plano Norte 10.5 sem exceção.

## 8. Nova ordem e calendário

**Ordem:**
1. D1 Transparência: aparece nos dois TRs e reúne critérios essenciais do PNTP.
2. D2 e-SIC e SIC: aparece nos dois TRs.
3. D3 Ouvidoria: barata depois do D2.
4. D6 Radar: é o diferencial do produto e reaproveita o M1.
5. D4 Diário: aparece nos dois TRs, mas é o mais longo.
6. D5 PNCP: depende do D4.
7. D7 Protocolo: aparece só em América Dourada.

**Calendário (semanas começando na segunda-feira, datas de referência planejadas; preservar 15 horas semanais para vendas):**

| Semana | Construção | Vendas e habilitação |
| --- | --- | --- |
| 07/12 | Etapa 2 (documentos) e spec do D1 | e-CNPJ, CNAEs, contador |
| 14/12 | D1 (3 dias) | Pedido no INPI; e-mails do bloco semanal |
| 21/12 (Natal) | D1 (2 dias) | Certidões |
| 28/12 (Ano-Novo) | Pausa | Pausa |
| 04/01 | D1 (3 dias) | 1º lote do M1 (`lote_nov`); conferir, enviar e registrar |
| 11/01 | D1 (2 dias, fecha) e D2 (1 dia) | 2º lote; conferir e enviar; SICAF |
| 18/01 | D2 (3 dias) | 3º lote; conferir e enviar |
| 25/01 | D2 (3 dias, fecha) | 4º lote; conferir e enviar; plataformas e advogado |
| 01/02 | D3 (3 dias, fecha) | 5º lote; conferir e enviar |
| 08/02 (Carnaval) | D6 (2 dias) | 6º lote; conferir e enviar |
| 15/02 | D6 (2 dias, fecha) e D4 (1 dia) | 7º lote; conferência, envios e respostas |
| 22/02 | D4 (3 dias) | 8º lote; conferência, envios e propostas |
| 01/03 | D4 (3 dias) | 9º lote; conferência, envios e propostas |
| 08/03 | D4 (1 dia, fecha) e D5 (2 dias) | 10º lote; conferência, envios e propostas |
| 15/03 | D5 (3 dias, fecha) | 11º lote; conferência, envios e propostas |
| 22/03 (Sexta-feira Santa) | D7 (2 dias) | 12º lote; conferência, envios e propostas |
| 29/03 | D7 (3 dias, fecha) | 13º lote; conferência, envios e propostas |
| 05/04 | Gravação da demonstração completa | 14º lote estimado; contabilizar envios e formalizar propostas |
| 12/04 | Folga para atrasos | Lote adicional se faltar envio; propostas formais |
| 19/04 (Tiradentes) | Folga para atrasos | Lote adicional se faltar envio; propostas formais |
| 26/04 | Nada novo | Completar envios pendentes; ponto de checagem em 30/04 |

A meta de 30/04/2027 é **60 diagnósticos enviados**. Com 5 enviados em 01/12/2026, faltam 55. Com 42% das cidades retornando um achado e supondo um envio por cidade aproveitada, cada lote de 10 rende cerca de 4,2 envios. A estimativa inicial é de 14 lotes de 10 cidades, 8 além dos seis iniciais. Os achados revisados no Radar podem reduzir esse número. Se a conversão em envios for menor, serão necessários mais lotes. Conferir semanalmente o saldo de envios efetivos, deduplicar municípios e continuar os lotes após fevereiro até a meta. Se o funil pedir, a ordem futura pode ser revista pelo fundador conforme os TRs e as respostas.

## 9. Mudanças por documento

Cada mudança só é aplicada na etapa 2, depois da aprovação.

**Plano Norte (`docs/strategy/plano-norte.md`):**
- **1.2 e 3:** incluir o protocolo on-line na lista de módulos e registrar a estratégia de demonstração completa antes da produção.
- **6:** atualizar o monitor, que agora é painel local e resumo em HTML.
- **8.2:** acrescentar a trilha de habilitação com INPI e balanço.
- **12:** trocar a lista de marcos M3 a M6 pelos módulos de demonstração D1 a D7, mais a produção módulo a módulo.
- **13:** novo calendário de dezembro a abril.
- **15:** novos riscos da seção 10 desta proposta.
- **18:** nova ordem de execução.
- **19:** novos próximos passos (INPI, contador, advogado).

**ARCHITECTURE (`docs/ARCHITECTURE.md`):**
- **§6.4:** modo de demonstração do Diário, com PDF comum sem assinatura; o serviço Java continua para a produção.
- **§6.5:** leiaute padrão de importação como primeiro caminho; o adaptador por Siafic fica para a produção.
- **§6.6:** escopo de demonstração do e-SIC e da ouvidoria.
- **Novo §6.12 `protocol`:** protocolo on-line.
- **Novo item em §6.11:** adaptador de envio ao PNCP, separado do de leitura.
- **§12:** tabela de marcos com D1 a D7.
- **§13:** riscos de credenciamento no PNCP e de registro no INPI.
- Cabeçalho: versão nova, que deixa de estar "congelada".

**PROJECT_STRUCTURE (`docs/PROJECT_STRUCTURE.md`):**
- Módulos `protocol/` e `gazette/` (demonstração) na árvore da API; rotas `/protocolo` e `/diario-oficial` no site.
- `rules/deadlines/` e `rules/holidays/` passam a ser usados no D2.
- Leiaute de importação documentado em `docs/api/transparencia-leiaute.md`.

**CLAUDE.md e AGENTS.md (no mesmo commit):**
- Seção "Marco atual" com os módulos de demonstração, a regra das 15 horas semanais de vendas protegidas e a ordem de D1 a D7.

**ESTADO.md:**
- Nova ordem, próximo passo (spec do D1) e o registro desta decisão.

**Specs novas, uma por módulo:**
- `docs/specs/D1-transparencia-demo.md`
- `docs/specs/D2-esic-demo.md`
- `docs/specs/D3-ouvidoria-demo.md`
- `docs/specs/D4-diario-demo.md`
- `docs/specs/D5-pncp-demo.md`
- `docs/specs/D6-radar-demo.md`
- `docs/specs/D7-protocolo-demo.md`

**Mudanças técnicas e dependências:**

| Mudança | Precisa de dependência nova? |
| --- | --- |
| Importação de dados contábeis | Validação com Zod, que já está na stack. O leiaute de entrada será o formato externo selecionado na spec do D1. |
| Exportação CSV e JSON | Não. |
| Exportação XLSX | Sim (biblioteca de planilha). **Fora da demonstração**; perguntar quando entrar. |
| API aberta com OpenAPI | Sim: `@asteasolutions/zod-to-openapi`, já citada no §6.5 mas ainda não instalada. Fora da demonstração. |
| PDF do Diário de demonstração | Playwright no worker de pg-boss. A requisição da API enfileira o job e devolve o estado da edição. |
| PDF/A e assinatura ICP-Brasil | Não é dependência nova na decisão (Java, PDFBox, veraPDF e EU DSS já estão no §3), mas é um serviço novo e exige certificado A1 de teste, que é pago. Fora da demonstração. |
| Envio ao PNCP | Não. HTTP com o `fetch` do Node. Depende de credenciamento. |
| Prazos com feriados | Não. Regras em `rules/`, como já previsto. |
| Avisos por e-mail | Não. Mailpit já está no Compose. |

## 10. Riscos e premissas

- **Só dois casos.** A estratégia pode estar respondendo a uma amostra pequena. A cada TR novo, `docs/research/trs/` cresce, e a ordem dos módulos pode mudar.
- **Demonstração não é produção.** Mostrar o pacote completo cria a expectativa de que tudo está pronto. Resposta: rótulo "demonstração" na tela, proposta com implantação em fases e aceite por entrega (Plano Norte 9.4).
- **Construção comendo as vendas.** 42 dias de construção é muito para um fundador sozinho. Resposta: 15 horas semanais protegidas para vendas, lotes do M1 que rodam sem acompanhamento e o ponto de não retorno sem exceção.
- **Credenciamento no PNCP desconhecido.** Não sabemos se o ambiente de treinamento aceita envio sem o credenciamento de um órgão. **Premissa a conferir no 1º dia do D5.** Se não aceitar, o D5 mostra o pacote validado, nunca um envio que não aconteceu.
- **INPI por sistema ou por plataforma.** América Dourada pede "registro dos sistemas" em quatro itens. Não sabemos se um registro da plataforma basta. Resposta: registrar a plataforma agora e avaliar a cobertura do certificado em cada TR. Pedido por módulo só diante de exigência expressa.
- **Atestados.** Sem atestado, pregões como o de América Dourada ficam fora de alcance em 2027. A entrada por dispensa continua sendo o caminho até o meio do ano.
- **Lote global com itens que não fazemos.** Quando o lote inclui DOU, jornal, e-mail ou cadastro de fornecedores e o edital veda consórcio ou subcontratação, a Mencer fica fora.
- **Diário depende de lei municipal.** Sem a lei que institui o Diário eletrônico, o módulo não entra em produção. A demonstração não depende dela.
- **Dispensa por valor.** O limite de 2026 é R$ 65.492,11 (Plano Norte 8.1); o de 2027 sai por decreto e precisa ser conferido antes de cada proposta. O pacote completo cabe, mas o somatório anual da prefeitura pode impedir.
- **Mata de São João tem selo Diamante.** Uma prefeitura que já tem nota máxima troca de fornecedor por preço e qualidade, não por transparência. O argumento de venda muda nesses casos.

## Fontes

- `docs/research/trs/america-dourada-pe-024-2026.md` e `docs/research/trs/mata-de-sao-joao-cd-01-2026.md`.
- INPI, [guia básico de programa de computador](https://www.gov.br/inpi/pt-br/servicos/programas-de-computador/guia-basico) e [tabela de retribuições de programas de computador](https://www.gov.br/inpi/pt-br/servicos/programas-de-computador/NovaTabeladeRetribuiesINPI_SOFTWARE_versofinal.pdf), consultados em 01/12/2026.
- [Lei 9.609/1998](https://www.planalto.gov.br/ccivil_03/leis/l9609.htm), art. 2º, §§ 2º e 3º.
- `docs/strategy/plano-norte.md` (seções 1.4, 7, 8, 10.5, 12, 13 e 19), `docs/ARCHITECTURE.md` (§§ 3, 6 e 12 a 14) e `docs/PROJECT_STRUCTURE.md`.
