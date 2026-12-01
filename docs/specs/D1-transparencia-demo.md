# D1 — Transparência em demonstração

> Aprovada pelo fundador em 01/12/2026 · prazo máximo de 10 dias de construção, com 15 horas semanais protegidas para vendas.
> Primeiro módulo da demonstração completa. Base M2a, dados fictícios e identificação de demonstração no painel e no portal.

## 1. O que a demonstração entrega

O servidor importa arquivos contábeis fictícios no painel, confere totais, publica a carga e abre as mesmas informações no portal. O cidadão consulta receitas, totais de despesas, classificação orçamentária e detalhes dos empenhos. A demonstração parte dos critérios essenciais 3.1, 4.1, 4.2 e 4.3 do PNTP. As fichas do piloto apontaram esses critérios em Ibitiara e o 3.1 em Aiquara. A demonstração evidencia o que o produto consegue mostrar com os dados disponíveis. A consulta de transparência exibe os dados publicados, com data, competência e origem. Nota, selo e indicadores de conformidade ficam fora da interface do D1. A nota estimada é tratada no Radar (D6), e o índice oficial pertence à avaliação do PNTP.

## 2. Pesquisa de formatos e decisão

| Formato | Receitas | Despesas | Empenhos com credor | Decisão |
| --- | --- | --- | --- | --- |
| MSC orçamentária do Tesouro, via Siconfi | A previsão e a realização podem ser apuradas pelas contas e pela natureza da receita, observadas as regras de saldo e movimento da competência. | Permite apurar totais por fase e cruzar natureza da despesa, fontes e classificações disponíveis. | O conjunto público traz saldos e movimentos agregados por conta e atributos complementares. O número do empenho, o credor, o objeto e o procedimento de contratação não são campos desse leiaute. | Útil para conciliação agregada quando a cobertura e a competência forem equivalentes. Importador de MSC fora do D1. |
| SIGA/TCM-BA, arquivos de remessa do sistema contábil | Previsão, atualização de previsão, classificação e arrecadação em arquivos próprios. | Movimentos separados de empenho, liquidação e pagamento, vinculáveis por suas chaves orçamentárias. Dotações e catálogos explicam órgão, unidade, elemento, função e fonte. | O registro Empenho contém número, data, valor, histórico, nome e identificação do credor e referências a licitação ou dispensa. Para completar a modalidade e o procedimento quando aplicáveis, resolver as referências com os arquivos de origem incluídos no conjunto. | **Formato de entrada escolhido para o D1.** Usar arquivos sintéticos no leiaute SIGA de largura fixa, revisão 105 do manual, edição de abril de 2024, com versão 1 no cabeçalho. Ver [mapeamento da amostra](../api/transparencia-leiaute.md). |
| FAROL/TCM-BA | Fontes municipais indicam transição ou uso concomitante com o SIGA. | A versão e o conjunto completo de campos de remessa para um município-alvo ainda precisam de confirmação. | A cobertura analítica e a exportação pelo fornecedor-alvo ainda precisam de uma amostra. | Acompanhar a transição e verificar versão e amostra antes de contratar produção. |

O SIGA é suficiente para o recorte demonstrado. Um fornecedor contábil já documenta exportações de receita e empenho para esse Tribunal. A disponibilidade efetiva, os nomes de arquivos, a versão e a completude do pacote variam por fornecedor e exercício. A amostra sintética valida uma versão específica. Antes de prometer integração em produção, conferir o leiaute vigente no Tribunal e uma remessa anonimizada exportada pelo Siafic do primeiro cliente, incluindo referências procedimentais e estornos. Caso essa remessa use o FAROL, avaliar o formato dele antes de propor alternativa. O D1 usa o arquivo existente do fornecedor como referência e não exige CSV próprio da prefeitura.

Fontes primárias da decisão, consultadas em 01/12/2026.

- Tesouro Nacional. [Metadados das informações orçamentárias da MSC](https://www.tesourotransparente.gov.br/ckan/dataset/c590d53d-c06b-4319-b81b-8762c89b6207/resource/c02cefb7-3fde-4e37-aedd-fb8fd2edbdb6/download/metadadosmscorcamentaria.pdf).
- Diretoria de Informática do TCM-BA. [Manual de arquivos para importação do SIGA, versão 105, abril de 2024, cópia hospedada por terceiro](https://pt.scribd.com/document/813770612/Layout-Arquivo-Importacao). Conferidos os registros de previsão, arrecadação, empenho, liquidação e pagamento. A edição vigente para o exercício do primeiro cliente será confirmada com o TCM.
- Pública Informática. Notas do próprio fornecedor documentam a exportação no Siafic. [Itens da receita](https://docs.publica.inf.br/display/eprelease/02.08.00) e [carga de empenho e órgão no SIGA](https://docs.publica.inf.br/display/eprelease/02.24.00).
- Superintendência de Estudos Econômicos e Sociais da Bahia. [Origem dos dados de finanças públicas no SIGA](https://www.ba.gov.br/sei/bfp-financas-publicas).
- Câmara de Água Fria. [TR com referência à transição de SIGA para FAROL](https://camaraaguafria.ba.gov.br/dispensa-no-005-2024-termo-de-referencia/).

## 3. Carga e conciliação

- Selecionar os arquivos de remessa de uma entidade e um exercício. O painel apresenta versão, entidade, unidades gestoras, exercício, competências, arquivos recebidos e faltantes. Uma carga de histórico pode conter vários meses do mesmo exercício. A demonstração importa a série selecionando cargas de exercícios diferentes.
- Ler o cabeçalho e os registros de detalhe na largura em bytes do leiaute. Conferir versão, comprimento, tipo de registro, data, identificação, valores monetários em centavos e referências. Documentar a codificação adotada na amostra, o conjunto mínimo de arquivos, offsets, referências e exemplos em `docs/api/transparencia-leiaute.md` durante a implementação.
- Mapear previsão original e suas alterações, natureza e arrecadação efetiva, inclusive ingressos extraordinários quando aplicáveis ao recorte e representados na fonte. Separar previsão do exercício de receitas arrecadadas no período. Considerar estornos com o sinal e a competência da origem. Exibir zero somente quando o conjunto recebido sustentar o zero.
- Mapear empenho por chave da fonte, incluindo unidade gestora, unidade orçamentária, órgão, exercício e número, conforme o arquivo. Resolver estágios, classificações, credor e vínculo com o procedimento de contratação. A projeção pública expõe nome e identificador público do credor e, para pessoa física, CPF mascarado. Dados pessoais fora da projeção, como endereço e dados bancários, ficam fora do modelo público, dos exports e dos relatórios de validação.
- Calcular cada estágio líquido de estornos, com valor em centavos. Para o mesmo conjunto de empenhos e na mesma data de corte, conciliar acumulados e verificar empenhado ≥ liquidado ≥ pago. Conferir os totais da prévia com os totais de controle do lote sintético, por competência, unidade e estágio. Totais de fluxos mensais por data de cada estágio podem cruzar meses e não recebem essa desigualdade isoladamente. Identificar o recorte na tela e na exportação.
- Rejeitar erros de leiaute, duplicidade conflitante, vínculo obrigatório ausente, entidade divergente e diferença de conciliação. Mostrar arquivo, registro, campo e motivo. Se modalidade ou número forem exigidos para um empenho licitável, a origem precisa sustentá-los. Quando a legislação dispensar o procedimento, usar a fundamentação registrada na fonte. O fluxo da demonstração precisa de pelo menos um empenho com procedimento resolvido.
- Validar em staging e publicar em transação após confirmação de um usuário autorizado no órgão da sessão. Uma carga recusada preserva a publicação vigente. A mesma carga reapresentada é idempotente por órgão e hash. Uma carga corrigida altera só as unidades e competências declaradas, preserva as demais e registra a versão anterior para auditoria. O evento registra origem, versão, hash, escopo, usuário, data e decisão de publicação.
- Aplicar RLS com FORCE às tabelas do D1 e usar o contexto de órgão existente no painel e nas rotas públicas. O segundo órgão de teste mantém resultados próprios. Origem de dados, data da última publicação e competência coberta têm significados distintos e aparecem como tal.

## 4. Consulta pública e evidências

| Seção | Dados e filtros | Cartilha PNTP 2026 |
| --- | --- | --- |
| `/transparencia/receitas` | Previsão e realização, exercício e mês ou período. Exibir classificação por natureza conforme os dados importados. | 3.1, pp. 65–70 |
| `/transparencia/despesas` | Empenhado, liquidado e pago na mesma página e arquivo, com exercício e mês ou período. Detalhar unidade orçamentária, função, subfunção, categoria econômica, grupo, elemento e fonte, por código e descrição. Filtros de categoria, grupo e elemento, mais órgão e fonte. | 4.1, pp. 74–76, e 4.2, pp. 77–79 |
| `/transparencia/empenhos` | Número, data, credor, valor, objeto e identificação do procedimento originário quando aplicável. Filtros por número, nome e identificador público do credor, mês, exercício, órgão, elemento e fonte. A busca de pessoa física usa o identificador mascarado disponível no site, sem expor o CPF integral. | 4.3, pp. 80–82 |

Cada página tem data da publicação da carga, competência dos dados, origem e marca visível de demonstração. As amostras cobrem o exercício da demonstração e três anteriores, distinguindo dados ausentes de valores zerados. CSV e JSON usam os mesmos filtros, ordenação e campos públicos da consulta, incluem todas as linhas do recorte e trazem indicação de dado fictício. CSV recebe proteção contra fórmulas. A atualização de dados de demonstração evidencia o fluxo de publicação. A frequência e a série efetivamente entregues em produção dependem da fonte contábil e da cobertura validada na implantação. A referência de atualidade do PNTP não substitui o prazo de transparência do Decreto 10.540.

Fontes locais. [Cartilha PNTP 2026](../research/cartilha-pntp-2026.pdf) e [achados do piloto](../research/achados-piloto.md).

## 5. Critérios de aceite

1. Importar pelo painel um conjunto SIGA sintético. A prévia mostra a cobertura e os totais independentes da amostra. Depois de publicar, as três seções e os detalhes de empenho mostram esses valores e a origem.
2. Uma duplicidade conflitante, uma referência ausente ou total inconsistente é recusado com relatório legível. A rodada publicada continua visível. Repetir a mesma carga preserva contagens, dados e versão publicada.
3. Conferir o recorte filtrado da tela contra CSV e JSON, incluindo mais de uma página, um credor com CPF mascarado, exercício anterior, despesa com origem procedimental e estorno.
4. Teste com PostgreSQL real confirma o isolamento entre os órgãos nas cargas, nos dados e nos exports, e a autorização da publicação. Uma consulta pública usa apenas a última carga publicada do órgão resolvido pelo host.
5. Demonstrar o percurso gravado desde o painel até o portal. Axe sem violações nas três consultas e na tela de carga. Os filtros e a exportação são operáveis por teclado.

## 6. Ordem e limites

- Dias 1–2. Confirmar os registros do leiaute 105, montar amostra sintética e totais de controle, documentar o mapeamento.
- Dias 3–5. Recepção, validação, staging, conciliação, publicação, auditoria e testes de isolamento.
- Dias 6–8. Consultas públicas, detalhes, filtros, CSV e JSON.
- Dias 9–10. Históricos sintéticos, testes de ponta a ponta, acessibilidade e gravação.

Integração direta com fornecedores, importador de MSC, FAROL, dados reais, folha, seção de licitações e contratos, diárias, XLSX e API aberta com OpenAPI ficam fora do D1. Usar as ferramentas da base M2a. Se a documentação e a amostra não permitirem fechar o recorte dentro do prazo, registrar a lacuna e devolver a decisão antes de trocar o formato ou alargar o escopo.
