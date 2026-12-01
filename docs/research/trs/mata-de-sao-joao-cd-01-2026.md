# Mata de São João/BA: Contratação Direta 01/2026

Pesquisa de mercado para o fundador decidir quando houver mais casos. Não muda prioridade nem arquitetura. **O Termo de Referência completo ainda não chegou.** O aviso diz que ele é enviado por e-mail a quem pedir; este caso fica incompleto até a prefeitura responder.

## Fonte

- **Aviso de prospecção de proposta:** Diário Oficial do Município de Mata de São João, Ano XXI, nº 5012, quinta-feira, 26/11/2026, pp. 19–20 (PDF "AVISO_DE_PROSPECCAO_DE_PROPOSTA.pdf", recebido do fundador em 01/12/2026). Assinado pela Secretaria de Governo.
- **PNCP:** controle 13805528000180-1-000262/2026, publicado em 27/11/2026 às 10h47 (https://pncp.gov.br/app/editais/13805528000180/2026/262). Encontrado pelo monitor interno do PNCP na rodada de 30/11/2026.
- **Contexto:** 44.962 habitantes (IBGE 2025). Índice PNTP 2026 de 97,25%, **selo Diamante**, com 100% dos essenciais. Por isso não está em `alvos-ba.csv`, que reúne só cidades sem selo. A prefeitura vai trocar de site já tendo a nota máxima do PNTP.

## Dados da contratação

| Campo | Valor |
| --- | --- |
| Órgão | Prefeitura Municipal de Mata de São João, Secretaria de Governo, setor de compras (CNPJ 13.805.528/0001-80) |
| Modalidade | Contratação direta nº 01/2026, dispensa por valor (art. 75, II, e § 3º, da Lei 14.133/2021) |
| Forma | Prospecção de propostas por e-mail; a Administração escolhe a mais vantajosa |
| Prazo | Até 23h59 do 3º dia útil após a publicação do aviso (26/11/2026), ou seja, **01/12/2026 às 23h59**, o mesmo prazo registrado no PNCP |
| Envio da proposta e pedido do TR | Por e-mail, ao endereço publicado no aviso (segovpmsj@gmail.com). O Termo de Referência e o modelo de proposta são enviados por esse e-mail. Telefone no aviso: (71) 99946-2779, de segunda a sexta, das 8h às 12h e das 13h às 16h. |
| Valor estimado | Não informado no aviso; no PNCP aparece como R$ 0,00. Por ser dispensa pelo art. 75, II, fica abaixo do limite de valor desse inciso. |
| Vigência | Não informada no aviso |

## Itens e quantidades

**Não informados no aviso;** dependem do TR. O objeto descreve este escopo (p. 19):

- criação, desenvolvimento, implantação e manutenção do **novo website oficial** do município, personalizado e responsivo;
- implantação e licenciamento de **software de veiculação e gerenciamento on-line dos atos** administrativos, financeiros e fiscais, com "link específico do município";
- funções de **edição, diagramação e arte-finalização**, com disponibilização na internet do arquivo digital e monitoramento em tempo real de todas as edições e publicações (diário oficial eletrônico);
- **treinamento** e **hospedagem** de dados oficiais e diversos;
- **portal da transparência**, **diário oficial** e **portal de acesso à informação**.

O objeto também cita as normas que o conjunto deve atender: LC 131/2009, LAI (Lei 12.527/2011), LRF (LC 101/2000), Leis 10.098/2000 e 13.146/2015 (acessibilidade), Decreto 10.540/2020 (Siafic), Marco Civil da Internet (Lei 12.965/2014), LGPD (Lei 13.709/2018), Decreto Municipal 645/2021, Resolução TCM-BA 1.426/2021 e Lei Municipal 800/2021.

## Exigências de habilitação técnica

**Não informadas no aviso.** Atestados, registro no INPI, demonstração ou prova de conceito, se houver, devem estar no TR. Conferir quando ele chegar.

## Item do objeto × o que o produto tem hoje × marco que entrega

Marcos conforme `docs/ARCHITECTURE.md` §12. Até o TR chegar, a tabela segue os trechos do objeto, não itens numerados.

| Trecho do objeto | O que o produto tem hoje (01/12/2026) | Marco que entrega |
| --- | --- | --- |
| Novo website oficial, personalizado e responsivo | Site com home, notícias, páginas, Carta de Serviços, estrutura, busca, mapa e acessibilidade (VLibras, alto contraste, tamanho do texto); Lighthouse móvel 100 na home e na página institucional; identidade cadastrada pela Mencer na implantação | M2a (demonstração local); M2b para o órgão real com domínio próprio |
| Gerenciamento on-line com treinamento | Painel por tarefa, com edição, revisão por outra pessoa e publicação, papéis, versões, auditoria e central de ajuda | M2a; o treinamento é serviço de implantação |
| Hospedagem | Ainda não há ambiente de produção | M2b |
| Veiculação de atos administrativos, financeiros e fiscais | Nada próprio; o site leva a sistemas de terceiros pelos links da barra | M3 (transparência e relatórios fiscais) e M6 (atos no Diário) |
| Edição, diagramação e arte-finalização do diário, com monitoramento das edições | Nada | M6 Diário Oficial (antecipável se o primeiro cliente precisar) |
| Portal da transparência | Links para o sistema de terceiros | M3 Transparência |
| Diário oficial | Link para o sistema de terceiros | M6 |
| Portal de acesso à informação | Páginas informativas do SIC no conteúdo de demonstração; pedido eletrônico em sistema de terceiros | M4 e-SIC e ouvidoria |
| Acessibilidade (Leis 10.098 e 13.146) | Critério 13 do PNTP demonstrável inteiro; axe sem violações | M2a |
| LGPD | Página de proteção de dados, página do encarregado no conteúdo de demonstração, sem cookies de rastreamento | M2a; LGPD documentada no M2b |
| Siafic, TCM-BA e normas municipais | Nada | M3 (adaptador de Siafic) |

## Leitura

O pedido junta site, diário oficial e portal da transparência no mesmo objeto, como em América Dourada, mas aqui sem a publicação em DOU e em jornal. A parte de site institucional é a que o produto cobre hoje. O diário e a transparência dependem do M6 e do M3. O valor, os itens e a habilitação só aparecem com o TR.
