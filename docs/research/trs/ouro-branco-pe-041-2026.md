# Ouro Branco/MG: Pregão Eletrônico 041/2026

Pesquisa de mercado. Não muda prioridade nem arquitetura; alimenta o [estudo de TRs de dezembro](../../strategy/estudo-trs-2026-12.md).

## Fonte

- **PNCP:** compra 2026/128 do CNPJ 18.295.329/0001-92 (https://pncp.gov.br/app/editais/18295329000192/2026/128), consultada pela API em 01/12/2026. Dados da compra, itens e lista de arquivos.
- **Termo de Referência:** arquivo 6 da compra ("TERMO_DE_REFERENCIA_SITE", 69 páginas), baixado do PNCP em 01/12/2026. Texto extraído com o `pdfjs-dist`. O Estudo Técnico Preliminar (arquivo 2) e o mapa de riscos (arquivo 4) devolveram erro 422 do PNCP e não foram lidos.
- **Contexto:** Ouro Branco/MG (IBGE 3145901). Índice PNTP 2026 de 75,54%, **selo Prata**, com 100% dos essenciais.
- **Pesquisa do ChatGPT (01/12/2026), não conferida por nós:** a fornecedora atual seria a Portal Soluções Ltda., com aditivo de R$ 6.360 por 4 meses (R$ 1.590 por mês) até 20/02/2027. A mesma empresa teria vencido o Pregão 014/2024 de Argirita/MG, com quatro itens que somaram R$ 22.416 no primeiro ano: implantação do site por R$ 1.300 (referência R$ 1.500), implantação da transparência por R$ 1.400 (referência R$ 1.600), licença mensal do site por R$ 943 (referência R$ 943,33) e licença mensal da transparência por R$ 700 (referência R$ 800). A API do PNCP parou de responder durante a conferência. **Tratar esses números como hipótese até conferir a homologação de Argirita e o aditivo de Ouro Branco.** O nome do arquivo 4, "Mapa_de_Riscos_Ouro_Branco_PORTAL_SOLUCAO", é compatível com essa hipótese, mas não a prova.

## Dados da contratação

| Campo | Valor |
| --- | --- |
| Órgão | Prefeitura Municipal de Ouro Branco/MG, Secretaria Municipal de Governo |
| Modalidade | Pregão eletrônico 041/2026, processo 143/2026 (Lei 14.133, art. 28, I) |
| Objeto | Licenciamento e gestão de site institucional, com suporte técnico e operacional e hospedagem em data center |
| Plataforma | BLL Compras |
| Propostas | 02/12/2026, às 8h, até 14/12/2026, às 8h (PNCP) |
| Valor estimado | **R$ 28.456,63** para implantação e 12 mensalidades (TR 13.1) |
| Vigência | 12 meses, serviço contínuo, prorrogável (TR 1.4 e 3.3) |
| Participação | Exclusiva ME/EPP (PNCP). Subcontratação vedada; o data center de terceiros não conta como subcontratação (TR 4.3). Sem garantia (TR 4.4). Sem vistoria (TR 4.5) |
| Situação em 01/12/2026 | "Divulgada no PNCP"; os dois itens "Em andamento", sem resultado |

## Itens (PNCP)

| Item | Descrição | Qtd. | Unitário | Total |
| --- | --- | --- | --- | --- |
| 1 | Implantação e treinamento: criação, migração, implantação e treinamento | 1 | R$ 2.496,67 | R$ 2.496,67 |
| 2 | Licenciamento, suporte, hospedagem, manutenção e atualizações | 12 meses | R$ 2.163,33 | R$ 25.959,96 |

## Exigências

- **Atestado** (TR 8.27): SaaS de portal institucional e/ou transparência com hospedagem e gestão de conteúdo; implantação com migração e capacitação; **suporte e manutenção por pelo menos 6 meses**. Pode somar atestados concomitantes.
- **Prova de conceito eliminatória** (TR 4.6 e Anexo I): só a primeira colocada, pronta em até **3 dias úteis** após os lances, **presencial na sede da prefeitura, vedada a forma remota**. Se reprovada, chama a segunda. O quadro tem **37 requisitos obrigatórios** e 26 desejáveis. Entre os obrigatórios estão:
  - e-SIC com prazos e relatórios, ouvidoria, licitações, contratos, emendas, parcerias com OSC, prestação de contas e processo seletivo;
  - assinatura de documentos, importação e conversão de arquivos, vídeos do YouTube e log de operações;
  - data center com ISO/IEC 27001.

  Apesar do objeto falar só em "site institucional", o quadro cobre boa parte da transparência.
- **Prazos de implantação** (TR 5.1): plano de implantação e leiaute em 15 dias; implantação com migração e produção em **60 dias**; capacitação em 15 dias depois da produção. A capacitação é **só presencial**, vedado o treinamento remoto.
- **Migração** (Anexo I): os dados atuais vêm em script SQL (inserts no padrão SQL Server) com os anexos, **sem dicionário de dados**. Conteúdo, anexos e **datas originais** precisam ser preservados.
- **Atendimento** (TR 5.3): resposta em até 4 horas para corretivas e 2 horas para suporte operacional; solução em até 48 horas; **disponibilidade mínima de 99,5% ao mês**. O chamado pode ser aberto por e-mail, portal ou telefone.
- **Pagamento** (TR 7): a implantação é paga só depois da conclusão e da capacitação; as mensalidades, só a partir da entrada em produção, com relatório mensal de atendimento e disponibilidade.
- **LGPD** (TR 11): registro individual rastreável dos tratamentos e comunicação de incidente em até 24 horas.

## Leitura

- **A Mencer não pode disputar em 14/12.** Não tem atestado, e menos ainda com 6 meses de suporte. A demonstração não cobre os 37 obrigatórios (faltam e-SIC, ouvidoria, emendas, OSC, assinatura e licitações). A prova de conceito é presencial em MG, com 3 dias úteis de prazo.
- **Sinais que valem além deste caso:**
  1. A referência de **R$ 2.163 por mês** é praticamente a mesma de Itambé, num estado e numa plataforma diferentes.
  2. **Implantação é item separado e pago na conclusão**, o que mostra o custo de caixa da implantação.
  3. A prova de conceito com quadro de requisitos é a forma prática de eliminar quem não tem produto pronto. Esse quadro costuma espelhar o produto de quem ajudou a escrever o TR (hipótese, ver Fonte).
  4. A migração "sem dicionário de dados" é trabalho real, que precisa de ferramenta e de preço.
