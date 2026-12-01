# Mercado de portais municipais no PNCP (2025–2026)

> Estudo de 01/12/2026. Base do [Plano Norte 3.0](../strategy/plano-norte.md). Complementa o [estudo dos quatro TRs](../strategy/estudo-trs-2026-12.md).

## 1. Método

- **Fonte:** API pública do PNCP (busca, contratos, compras, itens e resultados), consultada em 01/12/2026 pelo navegador embutido, com uma requisição por vez e cerca de 1 por segundo. A API de busca não respondeu ao terminal nesse dia; as consultas de detalhe responderam só por IPv4.
- **Busca:** seis termos ("site institucional", "portal da transparência", "diário oficial eletrônico", "sítio eletrônico oficial", "portal institucional", "acesso à informação e-sic"), em editais, contratos e atas, até 400 resultados por termo e tipo. Ficaram só os de **esfera municipal**, publicados em **2025 ou 2026**, cuja descrição cita site, portal, transparência, Diário ou e-SIC. Saíram compras com "Portal de Compras Públicas" só no nome da plataforma, saúde, obras, alimentação e contabilidade.
- **Resultado bruto:** 1.124 registros (editais e contratos), dos quais 685 contratos com detalhe.
- **Base limpa de contratos (n = 265):**
  - só prefeituras, sem câmaras (211 contratos de câmaras ficaram de fora);
  - objeto com site, transparência, Diário ou e-SIC/ouvidoria;
  - sem credenciamento de rádio, publicidade, comunicação ou eventos;
  - sem fornecedor público ou associativo: PROCERGS, Secretarias de Estado, EGBA, PRODEB, IMA, associações de municípios e CNM;
  - com vigência e valor informados, e valor mensal abaixo de R$ 20 mil.
- **Valor mensal:** valor global do contrato dividido pelos meses de vigência.
- **Classificação dos módulos:** por palavras do objeto do contrato (site, transparência, Diário, e-SIC/ouvidoria, publicação em DOU ou jornal, e-mail). É aproximada: um objeto que cita a transparência só como finalidade conta como módulo de transparência.
- **Editais com itens e resultados:** todos os da Bahia e parte dos de MG e SP. Os editais restantes da Bahia ficaram de fora por tempo (27 lidos de 62).
- **Limites:**
  - nem toda contratação municipal está no PNCP, e a busca por texto perde objetos escritos de outro jeito;
  - os números servem para ordem de grandeza e comparação entre regiões, não como estatística fechada;
  - os dados brutos ficaram na sessão do navegador e não foram versionados. Para refazer, repetir a busca e os filtros acima.

## 2. Preço mensal dos contratos de prefeituras

| Recorte | n | 25% | Mediana | 75% |
| --- | --- | --- | --- | --- |
| Brasil | 265 | R$ 500 | **R$ 1.280** | R$ 2.800 |
| Nordeste (BA, PE, MA, CE, PB, RN, PI, AL, SE) | 81 | R$ 1.400 | **R$ 2.500** | R$ 4.450 |
| Sul e Sudeste (SP, MG, RS, PR, SC, RJ, ES) | 127 | R$ 320 | **R$ 537** | R$ 1.365 |

**Mediana por UF** (UFs com pelo menos 5 contratos):

| UF | n | Mediana mensal |
| --- | --- | --- |
| MA | 11 | R$ 4.300 |
| BA | 18 | R$ 3.793 |
| CE | 12 | R$ 3.642 |
| PE | 13 | R$ 3.000 |
| PA | 6 | R$ 2.460 |
| SC | 11 | R$ 2.000 |
| AM | 11 | R$ 1.983 |
| RN | 11 | R$ 1.800 |
| GO | 22 | R$ 1.390 |
| PB | 8 | R$ 1.275 |
| MS | 7 | R$ 1.200 |
| ES | 5 | R$ 847 |
| MG | 28 | R$ 600 |
| MT | 7 | R$ 596 |
| SP | 42 | R$ 541 |
| RS | 22 | R$ 490 |
| RJ | 5 | R$ 450 |
| PR | 14 | R$ 450 |

**Por combinação de módulos** (Brasil, sem publicação em DOU ou jornal):

| Módulos no objeto | n | 25% | Mediana | 75% |
| --- | --- | --- | --- | --- |
| Só site | 98 | R$ 382 | R$ 962 | R$ 2.201 |
| Site e transparência | 42 | R$ 461 | R$ 1.075 | R$ 1.913 |
| Site e e-SIC/ouvidoria | 12 | R$ 1.050 | R$ 1.400 | R$ 1.610 |
| Site, transparência e e-SIC/ouvidoria | 30 | R$ 1.279 | R$ 1.996 | R$ 3.000 |
| Só transparência | 23 | R$ 2.074 | **R$ 3.100** | R$ 4.752 |
| Transparência e e-SIC/ouvidoria | 14 | R$ 1.363 | R$ 2.848 | R$ 3.493 |
| Só Diário | 12 | R$ 288 | R$ 472 | R$ 850 |
| Site e Diário | 15 | R$ 330 | R$ 500 | R$ 910 |

**Vigência** (330 contratos de prefeituras antes da limpeza de valor): 253 entre 7 e 12 meses, 15 entre 13 e 24 meses, 19 acima de 24 meses, 6 entre 4 e 6 meses e 7 com até 3 meses. **O contrato típico é anual.**

## 3. Leitura dos preços

1. **O Nordeste paga cerca de 5 vezes mais que o Sul e o Sudeste:** mediana de R$ 2.500 contra R$ 537 por mês. Em MG e SP há muita oferta barata (hospedagem e site por R$ 100 a R$ 600 por mês).
2. **Transparência vale mais que site.** "Só transparência" tem mediana de R$ 3.100 por mês; "só site", de R$ 962. O site virou mercadoria; a transparência, que pesa no PNTP e nos tribunais, é o que se paga.
3. **O pacote do Plano Norte 2.x (R$ 2.500 por mês) está na mediana do Nordeste e acima do 75º percentil do Sul e do Sudeste.** Na Bahia, ele fica abaixo da mediana (R$ 3.793). Em Minas e em São Paulo, fica 4 vezes acima da mediana.
4. **A Definição do Produto falava em mediana de R$ 36 mil por ano** (20 contratos). É compatível com a Bahia (cerca de R$ 45 mil por ano), não com o país (cerca de R$ 15 mil).

## 4. Quem vende

O mercado é **fragmentado**: na base limpa, os 265 contratos se dividem entre 147 fornecedores, e 106 deles aparecem com um contrato só. Os 10 maiores somam 80 contratos. Os maiores na amostra (contando também câmaras e outras UFs):

| Fornecedor | Onde | Contratos | O que vende |
| --- | --- | --- | --- |
| **IMAP, Instituto Municipal de Administração Pública** (CNPJ 05.277.208/0001-76) | BA e SE | 28 (prefeituras e câmaras), cerca de R$ 963 mil | Transparência, Diário próprio, publicação em jornal e "sistema de apoio à governança do controle interno, com painel de monitoramento contínuo". Em Estância/SE, o objeto chama o produto de "Software **SAI** – Sistema de Acesso à Informação": é a plataforma SAI que o M1 identifica em Piatã, Jitaúna, Adustina, Almadina, Aramari, Brejões e Nordestina |
| NucleoGov Assessoria e Tecnologia | GO, MG, TO | 29 | Site e transparência, de R$ 900 a R$ 3.000 por mês |
| Rorato & Molero | SP, PR, RS, SC, PA | 9 | Site e Diário baratos (R$ 75 a R$ 2.000 por mês) |
| Assesi Brasil | MA, CE | 7 | Site, transparência e e-SIC, de R$ 850 a R$ 5.200 por mês |
| CETASP | PE, PB, AL | 8 | Transparência e e-SIC, de R$ 680 a R$ 4.880 por mês |
| IBDM Modernização | BA, MS, RS, SP | 4 contratos, mais 2 editais vencidos na BA | Diário e publicação legal (Ituaçu; editais de Cícero Dantas e Campo Alegre de Lourdes) |
| Empresa Gráfica da Bahia (EGBA) | BA | 5 + inexigibilidades | Publicação dos atos no caderno municipal do Diário Oficial do Estado, por inexigibilidade |
| Portal Soluções | MG | 1 na amostra (Alvinópolis, R$ 1.271 por mês) | Site. Confirma a presença da empresa citada no caso de Ouro Branco |

**O IMAP/SAI é o concorrente que mais importa para a Mencer.**
- Está nas cidades do funil do M1.
- Vende na Bahia contratos de R$ 18 mil a R$ 210 mil por ano.
- Já oferece ao controle interno um "painel de monitoramento contínuo", que é a promessa do Radar.
- Por exemplo: Lauro de Freitas, R$ 30 mil por ano; Guaratinga, R$ 65 mil por ano; Apuarema, R$ 18 mil por ano; Aurelino Leal, dispensa aberta em 10/11/2026.

## 5. Como a Bahia compra (editais de 2025–2026 lidos)

Foram 21 editais de prefeituras e câmaras da Bahia com itens: 9 pregões, 9 dispensas e 3 inexigibilidades (EGBA).
- **12 dos 21 incluem publicação em DOU, jornal ou Diário do Estado.**
- Os editais grandes são quase só publicação legal: Capim Grosso (R$ 548.584, 95% em itens de publicação), Conceição da Feira (R$ 449.730, 92%), Macaúbas (R$ 257.805, 93%), Mucuri (R$ 188.601, 77%), Cícero Dantas (R$ 153.309, 81%; IBDM venceu com 3% de desconto) e Rodelas (R$ 125.800, 76%). Andorinha (R$ 255.672) tem 23% em publicação.
- Os editais só de software são pequenos: Apuarema (R$ 18 mil), Guaratinga (R$ 21 mil; IMAP venceu por R$ 12 mil) e Campo Alegre de Lourdes (R$ 25 mil; venceu por R$ 7,8 mil).
- **"Apoio à governança do controle interno"** já é uma categoria de compra na Bahia, com dispensas em Apuarema, Aurelino Leal e Guaratinga e contrato em Lauro de Freitas.

## 6. Preço homologado e preço estimado

Nos editais com resultado (20, de todo o país):
- **Dispensas:** em 9 de 16, o valor homologado foi **igual** ao estimado, ou até 1% abaixo. Nas outras 7, o desconto foi de 21% a 90%.
- **Pregões:** 3 com resultado, com descontos de 3% (Cícero Dantas), 69% (Blumenau) e 75% (Orlândia).
- **Inexigibilidade (EGBA):** sem desconto.

**Leitura:** em metade das dispensas, quem vence é quem já estava na pesquisa de preços. Isso reforça o trilho de demanda gerada: a Mencer precisa estar na pesquisa de preços (com proposta formal), e não só disputar o aviso. Os pregões cortam o preço quando há disputa de verdade. A amostra de pregões é pequena.

## 7. O que muda para a Mencer

1. **A região manda no preço.** O plano de começar pela Bahia está certo, mas o segundo mercado é o resto do Nordeste (MA, CE, PE e, com menos dados, RN, SE, AL e PI), não Minas Gerais nem São Paulo.
2. **Liderar pela transparência, com o Radar, para o controle interno.** É o módulo mais caro e o que tem dono de orçamento na prefeitura. Site sozinho é mercadoria e não sustenta o preço.
3. **O concorrente principal na Bahia já vende monitoramento ao controle interno.** O diferencial do Radar precisa ser mostrado na prática: nota estimada, evidência e achado conferido. Não basta dizer "monitoramento".
4. **Publicação legal é o grosso do dinheiro nos editais grandes da Bahia.** É uma decisão de negócio a tomar com dados (ver o Plano Norte 3.0, seção 21).
5. **Em dispensa, estar na pesquisa de preços vale mais que dar lance.**
