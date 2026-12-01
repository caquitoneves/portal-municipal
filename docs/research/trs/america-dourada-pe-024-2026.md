# América Dourada/BA: Pregão Eletrônico 024/2026

Pesquisa de mercado para o fundador decidir quando houver mais casos. Não muda prioridade nem arquitetura.

## Fonte

- **Edital e Termo de Referência (Anexo I):** PDF "024 - EDITAL DIARIO OFICIAL.pdf", 55 páginas, recebido do fundador em 01/12/2026. Texto extraído com o `pdfjs-dist` do M1; as páginas citadas abaixo são as do PDF.
- **PNCP:** controle 13891536000196-1-000030/2026, publicado em 30/11/2026 às 18h33 (https://pncp.gov.br/app/editais/13891536000196/2026/30), consultado em 01/12/2026. Processo de origem na plataforma Licitações-e2 do Banco do Brasil (https://licitacoes-e2.bb.com.br/aop-inter-estatico/visualizar-processo-publico/1104942).
- **Contexto:** 15.572 habitantes (IBGE 2025). Índice PNTP 2026 de 85,4%, nível Elevado, com 92,11% dos essenciais. É uma das cidades do 1º lote do M1 de 30/11/2026, com 2 achados "parcial" (`situacao_funil` = `lote_nov`).

## Dados da contratação

| Campo | Valor |
| --- | --- |
| Órgão | Prefeitura Municipal de América Dourada, Secretaria de Administração e Fazenda (CNPJ 13.891.536/0001-96) |
| Modalidade | Pregão eletrônico, processo administrativo 168/2026 (p. 1) |
| Critério e disputa | Menor preço global, lote único; modo de disputa aberto (pp. 1 e 3) |
| Plataforma | Licitações-e2 (Banco do Brasil) |
| Propostas | De 30/11/2026, às 8h, até 14/12/2026, às 9h30, no horário de Brasília (p. 1). No PNCP, o início das propostas aparece como 30/11/2026 às 14h. |
| Sessão de lances | 14/12/2026, às 10h (p. 1) |
| Impugnação e esclarecimento | Até 3 dias úteis antes da abertura (item 14.1, p. 26) |
| Valor estimado | Sigiloso até o fim dos lances (art. 24 da Lei 14.133/2021; TR 3.3, p. 30). No PNCP aparece como R$ 0,00. |
| Vigência | 12 meses a partir da publicação do contrato, prorrogável até 10 anos (TR 7.1, p. 33). Serviço contínuo (TR 2.2, p. 29). |
| Participação | Tratamento favorecido a ME/EPP (item 5.5, p. 4). Consórcio não admitido (TR 8.3.2.1, p. 34). Sem garantia de proposta nem de contrato (TR 8.7 e 8.8, p. 36). |

## Itens e quantidades (TR 3.1, pp. 29–30)

| Item | Descrição resumida | Unidade | Quantidade |
| --- | --- | --- | --- |
| 1 | Publicações no Diário Oficial da União (licitações, editais, extratos, contratos, aditivos, convênios) | cm | 1.100 |
| 2 | Diário Oficial do Município: locação, licenciamento e suporte de software, **com registro no INPI** | mês | 12 |
| 3 | Software de gestão: criação e hospedagem de e-mails institucionais, cadastro de fornecedores, plataforma de envio integrada ao Diário Oficial para os arquivos de publicidade legal, **com registro no INPI** | mês | 12 |
| 4 | Publicações em jornal de grande circulação estadual (avisos, extratos, aditivos) | cm | 1.100 |
| 5 | Software de gestão e divulgação dos atos da Lei 14.133/2021 **com integração automática ao PNCP**, **com registro no INPI** | mês | 12 |
| 6 | Portal da transparência: software para a LAI, SIC, e-SIC, ouvidoria e **home page institucional**, **com registro no INPI** | mês | 12 |

O objeto também cita "software de protocolo on-line" (p. 1), e o atestado a.2 pede experiência com protocolo eletrônico, mas a tabela de itens não traz um item próprio de protocolo.

## Exigências de habilitação técnica e de aceite

- **Atestados de capacidade técnica** (edital 10.9.4, p. 19; TR 8.6, pp. 35–36): um ou mais, de pessoa jurídica de direito público ou privado, com serviços semelhantes às parcelas relevantes. Pode somar atestados (b), e não se exige identidade integral com o objeto (f). A Administração pode pedir contratos e notas fiscais em diligência (d). As cinco parcelas são:
  - a.1 publicação de atos oficiais em diários oficiais ou jornais de grande circulação;
  - a.2 sistema de protocolo eletrônico e gerenciamento de documentos;
  - a.3 sistema de gerenciamento e divulgação de atos administrativos, licitações e contratos;
  - a.4 sistema de gestão de ouvidoria;
  - a.5 gerenciamento e hospedagem de e-mails institucionais.
- **Declaração de infraestrutura e equipe** para implantação, manutenção e suporte (e).
- **INPI:** os itens 2, 3, 5 e 6 exigem "comprovação de registro dos sistemas no INPI". O edital não diz em que momento a comprovação é pedida (proposta, habilitação ou aceite).
- **Demonstração no aceite** (TR 4.4, p. 32): para receber o objeto, o sistema precisa demonstrar quatro coisas:
  - a criação do Diário Oficial do Município;
  - a página institucional ligada aos e-mails institucionais com o domínio do município;
  - o SIC e a ouvidoria integrados à página institucional;
  - a integração do Diário Oficial com o PNCP para envio automático das publicações.

  É exigência de aceite, não de habilitação.
- **Amostra:** o edital prevê amostra só "caso o Termo de Referência exija" (9.13, p. 16); o TR não exige.
- **Qualificação econômico-financeira:** balanço patrimonial dos dois últimos exercícios, ou balanço de abertura para empresa com menos de um ano (TR 8.5, p. 35).

## Item do TR × o que o produto tem hoje × marco que entrega

Marcos conforme `docs/ARCHITECTURE.md` §12. "Fora do roteiro" quer dizer que nenhum marco prevê o item.

| Item do TR | O que o produto tem hoje (01/12/2026) | Marco que entrega |
| --- | --- | --- |
| 1. Publicações no DOU | Nada. É serviço de intermediação de publicação, não software. | Fora do roteiro |
| 2. Diário Oficial do Município | Nada em produção. | M6 Diário Oficial (antecipável se o primeiro cliente precisar) |
| 3. E-mails institucionais com hospedagem | Nada. | Fora do roteiro |
| 3. Cadastro de fornecedores | Nada. | Fora do roteiro |
| 3. Plataforma de envio integrada ao Diário | Nada. | M6 (matérias e edições) |
| 4. Publicações em jornal | Nada. É serviço de intermediação. | Fora do roteiro |
| 5. Gestão dos atos da Lei 14.133 com envio automático ao PNCP | Nada. O PNCP entra no roteiro só como fonte de leitura (§6.11), e licitações e contratos só como consulta na transparência (§6.5). | Fora do roteiro |
| 6. Home page institucional | Site com painel, publicação revisada e acessibilidade (M2a, demonstração local). | M2b para o primeiro órgão real, com domínio próprio |
| 6. Portal da transparência (LAI) | Links para o sistema de transparência de terceiros. | M3 Transparência |
| 6. SIC, e-SIC e ouvidoria | Páginas informativas do SIC e da ouvidoria no conteúdo de demonstração; pedidos e manifestações ficam em sistema de terceiros. | M4 e-SIC e ouvidoria |
| Registro dos sistemas no INPI (itens 2, 3, 5 e 6) | A Mencer não tem registro de programa de computador no INPI. | Ação administrativa, fora dos marcos |
| Atestados a.1 a a.5 | A Mencer ainda não tem contrato público, logo nenhum atestado. | Só depois do primeiro contrato |
| Demonstração no aceite (TR 4.4) | Página institucional: sim. SIC e ouvidoria integrados: só como páginas. E-mails no domínio: não. Diário com envio ao PNCP: não. | M2b, M4 e M6, mais o envio ao PNCP, que está fora do roteiro |

## Leitura

O lote é único e de menor preço global, então quem vence precisa entregar os seis itens. Desses, dois são serviços de publicação em DOU e jornal, que não são software. O que mais se aproxima do produto hoje é a home page institucional do item 6. O padrão do edital é o pacote "Diário Oficial + publicações + portal" de um fornecedor só, com registro no INPI e atestados.
