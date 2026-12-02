# D5 — Envio ao PNCP em demonstração

Timebox de cinco dias. As 15 horas semanais de vendas permanecem protegidas. O manual do PNCP informa que a manutenção exige credenciamento, autenticação e vínculo com o órgão também no fluxo de integração. O ambiente de treinamento é documentado, mas a demonstração usa dados fictícios e roda localmente sem credenciais. [Manual de integração v2.6, §5](https://pncp.gov.br/manual/pt-br/latest/singlehtml/#autenticacao-autorizacao)

## Preparação e validação

- Editores e administração preparam o processo em `/licitacoes`. O operador pode partir de um aviso ou extrato publicado no Diário do mesmo órgão ou cadastrar o processo no painel. O vínculo com o Diário fica registrado.
- O recorte inclui pregão eletrônico em modo aberto (modalidade 6, instrumento 1, amparo 1, disputa 1) e dispensa por valor com disputa (modalidade 8, instrumento 2, amparo 19, disputa 4). Códigos conferidos nas tabelas públicas de domínio. [Amparos legais](https://pncp.gov.br/api/pncp/v1/amparos-legais) · [Modalidades](https://pncp.gov.br/api/pncp/v1/modalidades)
- O validador confere CNPJ, unidade compradora, números de origem, ano, objeto, sequência e campos dos itens, ordem das datas em hora de Brasília e os dois PDFs. Edital (2) ou aviso (1) é o documento inicial. Termo de Referência (4) é o anexo adicional. O recorte usa estimativa pública, sem SRP ou margens de preferência. [Inserir contratação](https://pncp.gov.br/manual/pt-br/latest/contratacao/inserir_contratacao.html) · [Inserir documento](https://pncp.gov.br/manual/pt-br/latest/contratacao/inserir_documento_a_uma_contratacao.html)
- Para a dispensa de uma prefeitura no exercício 2026, o total do processo precisa ser inferior ao limite de R$ 65.492,11. O recorte não mede o somatório anual por ramo nem a instrução jurídica do processo. [Lei 14.133/2021, art. 75](https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm#art75) · [Decreto 12.807/2025](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/decreto/d12807.htm)

## Fila, acervo e Radar

O pacote técnico mostra o corpo `compra`, os metadados do PDF inicial e do TR e as operações descritas no manual. A confirmação vincula a impressão digital do pacote. A fila do pg-boss processa a versão validada por órgão de forma idempotente. Os estados são rascunho, validado, enfileirado, simulação concluída, enviado e erro. A demonstração completa a simulação com um código de controle local, sem transição para Enviado e sem gerar endereço externo fictício. A trilha encadeada registra a emissão do recibo local.

O acervo público da demonstração expõe apenas processos com simulação concluída, com data, situação, código local, anexos e exportação do recorte em CSV e JSON. Os filtros são modalidade, ano, situação das propostas e palavra-chave. O Radar mede a antecedência da publicação local e verifica os anexos. O vínculo oficial permanece pendente quando só existe o recibo local.

## Aceite

Cobrir validação e recusa, fila e idempotência, recibo e trilha, fontes do Diário, acervo, download, exportação e isolamento com PostgreSQL real. Percorrer painel e portal em desktop e celular com axe zero.
