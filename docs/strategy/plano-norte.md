# Plano Norte — Portal Municipal

Nov 28, 2026 · @dudepay

**Versão 2.3 · revisão de demonstração aprovada em 01/12/2026 · próxima revisão no ponto de checagem de 30/04/2027 · horizonte 2027–2028.** Fatos vêm com fonte; estimativas e hipóteses vêm marcadas como tal.

## 1. O norte

**Ser a empresa que organiza a transparência das prefeituras pequenas e, a partir delas, construir a maior base estruturada e comparável sobre a gestão municipal do Brasil.**

### 1.1 Visão

Entrar por uma necessidade concreta, recorrente e exigida por lei, a transparência pública, e evoluir para uma empresa de inteligência sobre gestão municipal. Não começamos por um sistema de gestão completo: esse mercado exige capital, equipe e ciclos de venda longos.

### 1.2 Missão inicial

Oferecer a prefeituras de pequeno e médio porte o **Portal Municipal**, uma plataforma única com site oficial, legislação, Diário Oficial eletrônico, Portal da Transparência, e-SIC, ouvidoria, protocolo on-line e Radar de Conformidade, por R$ 2.500 por mês no pacote completo.

### 1.3 Posicionamento

**A plataforma que mantém a transparência da prefeitura organizada, atualizada, acessível e monitorada o ano inteiro.** Uma solução tradicional entrega o portal e espera pedidos; o Portal Municipal encontra problemas, aponta pendências, acompanha prazos e orienta o servidor.

### 1.4 Regras de governança

- **Regra de ouro:** cada degrau do negócio só começa quando o anterior se sustenta sozinho.
- **Regra das funcionalidades:** nada entra no desenvolvimento sem responder sim a pelo menos uma pergunta:
  1. ajuda a conquistar clientes?
  2. ajuda a reter clientes?
  3. reduz o custo de operação?
  4. cria um ativo para uma receita futura que já dá para validar?

  Se não responder a nenhuma, vai para a lista de ideias futuras.
- **Decisões congeladas** (seção 18) só mudam com justificativa estratégica escrita.

## 2. Tese estratégica

**O problema não é falta de informação, é informação espalhada.** Nas prefeituras pequenas, os dados públicos ficam divididos entre vários sistemas, fornecedores e secretarias. O resultado são páginas desatualizadas, links quebrados, prazos esquecidos e notas baixas no PNTP.

**Por que agora:**

- **Pressão de lei e dos tribunais:** LAI, LRF, LC 131, Decreto 10.540 e a avaliação anual do PNTP, com resultado público prefeitura por prefeitura.
- **Equipes pequenas:** municípios pequenos dependem de vários fornecedores para manter o portal.
- **Concorrência antiquada:** fornecedores regionais usam tecnologia antiga e não fazem monitoramento contínuo.

**Vantagem competitiva**, que não é só tecnologia moderna:

1. **Integração:** vários serviços numa plataforma só.
2. **Monitoramento:** o Radar encontra pendências antes do tribunal.
3. **Inteligência:** comparação com municípios vizinhos e parecidos.
4. **Operação simples:** painel feito para servidores sem conhecimento técnico.
5. **Escala:** um só sistema atende todos os órgãos, com custo baixo por cliente novo.

### 2.1 Estratégia em três camadas (congelada)

| Camada | O quê | Regra |
| --- | --- | --- |
| 1. Negócio principal | Portal Municipal: receita recorrente, contratos públicos, transparência e relacionamento com prefeituras | Prioridade absoluta em 2027; quase toda a receita dos dois primeiros anos |
| 2. Inteligência comercial interna | Monitor do PNCP e comparação entre municípios, usados para conquistar e reter clientes | Desenvolvimento enxuto, só para uso próprio |
| 3. Visão de longo prazo | Inteligência de gestão pública: indicadores, análises, assistente de IA e outros produtos de gestão | Só quando as camadas anteriores sustentarem |

A inteligência de dados é o destino estratégico da empresa, mas nunca pode atrasar a venda e a evolução do portal.

## 3. O produto: Portal Municipal

**Uma plataforma única, multi-órgão, que substitui três ou quatro fornecedores da prefeitura.** Cada órgão tem domínio, visual, usuários e dados próprios, mas todos rodam no mesmo sistema. O design das telas está no canvas [Portal Municipal — design](https://claude.ai/artifact/Y1JAEUev3c5AAJEp17Fhu8).

| Módulo | O que entrega | Exigência que atende |
| --- | --- | --- |
| Site oficial | Páginas, notícias, estrutura organizacional, Carta de Serviços, busca, acessibilidade com VLibras, central de ajuda | Lei 13.460, eMAG e WCAG, itens institucionais do PNTP |
| Legislação e atos | Leis, decretos e portarias com situação de vigência, relações entre atos e busca | Itens de legislação do PNTP |
| Diário Oficial eletrônico | Edições em PDF/A assinadas em ICP-Brasil, verificação pública, erratas. Opcional onde a associação de municípios já tem diário; só é ativado depois da lei municipal que o institui | Publicidade dos atos |
| Portal da Transparência | Importa dados do Siafic (o primeiro adaptador é o do primeiro cliente) ou organiza links para o portal do fornecedor, sem apresentar isso como integração; filtros, exportação em CSV, JSON e XLSX, API aberta | LC 131, LRF, Decreto 10.540, PNTP |
| e-SIC e ouvidoria | Protocolo, prazos, recursos, avisos por e-mail, relatórios estatísticos | LAI e Lei 13.460 |
| Protocolo on-line | Requerimentos, anexos, tramitação entre setores e acompanhamento | Atendimento ao cidadão |
| Radar de Conformidade | O Painel PNTP rodando o ano inteiro (detalhe em 3.1) | Diferencial central |

A demonstração reúne os módulos em ambiente local com dados fictícios e identificação visível. A produção do M2b e de cada módulo começa com uma prefeitura interessada, com implantação e aceite por entrega.

A plataforma dá os meios; a prefeitura continua responsável pelo conteúdo, pelas respostas e pela aprovação dos atos.

### 3.1 Radar de Conformidade, o centro do produto

Transforma os critérios de transparência em regras monitoradas o ano todo:

- nota estimada, critérios atendidos e pendentes, em ordem de importância, com evidências;
- monitoramento automático do portal: links quebrados, páginas fora do ar, documentos ausentes, dados desatualizados;
- alertas de prazos da LRF (RREO bimestral e RGF quadrimestral) e de documentos com validade vencida;
- explicação de como resolver cada pendência, para a prefeitura resolver sozinha sem abrir chamado;
- critérios versionados por ciclo do PNTP, histórico de evolução e relatório mensal automático.

**O Radar fica no pacote completo, não é módulo premium.** É ele que faz o cliente perceber valor todo mês e dificulta a troca de fornecedor: trocar um site é fácil, trocar o acompanhamento da transparência não é.

**Três níveis de verificação.** Nem todo critério do PNTP pode ser conferido por máquina, então o Radar separa:

| Nível | O que cobre | Como |
| --- | --- | --- |
| Automático | Links, disponibilidade, presença de documentos, atualização de páginas, formatos | Robô, todo dia |
| Assistido | Critérios que exigem ler e interpretar o conteúdo | O Radar aponta, uma pessoa confere |
| Documental | Evidências que só a prefeitura tem | A prefeitura envia ou confirma |

**Não prometemos nota nem selo.** A nota é estimada sobre o que conseguimos verificar, sem pretender reproduzir o trabalho do avaliador; a avaliação oficial é dos tribunais. Os alertas ajudam, mas não substituem a responsabilidade dos servidores.

## 4. Mercado e concorrência

**No PNTP 2026, 3.810 das 5.268 prefeituras avaliadas (72,3%) ficaram sem selo; a média nacional de todos os 10.879 órgãos avaliados foi 69,6%** ([Esmael Morais](https://www.esmaelmorais.com.br/prefeituras-sem-selo-transparencia-2026/), [Atricon](https://pntp.atricon.org.br/)). Isso mostra a dor, mas nem toda prefeitura sem selo é cliente imediato.

**Público-alvo:** prefeituras de até cerca de 50 mil habitantes, sem selo ou com selo Prata, com portal antigo ou vários fornecedores. O filtro comercial considera tamanho, contrato vigente, fornecedor atual, possibilidade de contratação e esforço de implantação, e dá preferência a prefeituras com controlador interno de carreira, que continua no cargo quando o prefeito muda e defende a renovação.

### 4.1 Estados-alvo

| Estado | Nota média 2026 | Situação | Prioridade |
| --- | --- | --- | --- |
| Bahia | 63,38% (municípios) | Só 31 prefeituras certificadas entre 342 órgãos municipais avaliados; Diário feito por fornecedores privados; um só tribunal para todos os municípios (TCM-BA) | 1ª |
| Minas Gerais | cerca de 57% | 853 municípios; o tribunal fala em auditorias para quem vai mal; já existe Diário da associação | 2ª (sem o módulo de Diário) |
| São Paulo | 66,9% (todos os órgãos); 68,5% (prefeituras) | 645 prefeituras, só 37 com selo Ouro ou Diamante; fornecedores mais fortes | 3ª |
| Rio de Janeiro | 62,5% | 62 das 92 prefeituras sem homologação | Reserva |
| Alagoas | 55,1% | Poucas instituições certificadas | Reserva |
| Paraíba | 46,45% | Pior estado do país | Reserva |
| Sergipe, Tocantins, Rondônia, Goiás, Pará, Pernambuco, DF, Espírito Santo, Acre, Paraná | de 79,5% a 92,6% | Notas altas | Só como troca de fornecedor |

Os números são do ciclo 2026 e precisam ser atualizados a cada ciclo. Faltam dados de 2026 de RS, SC, MS, MA, PI, RN, AM, AP e RR. Mata de São João, a primeira dispensa que achamos, já tem Selo Diamante: lá o argumento é preço e qualidade.

### 4.2 Concorrência

- **Fornecedores regionais** com tecnologia antiga, geralmente um para cada módulo.
- **Portal Modelo do Interlegis**, gratuito e usado por mais de 1.200 câmaras: por isso câmaras ficam fora do foco, salvo para serviços complementares.
- **Diários de associações de municípios** em MG, PE, SC, GO e PI: por isso o Diário é opcional.

Não competimos só por preço: vendemos integração, monitoramento, diagnóstico, implantação padronizada e atendimento registrado. Não tentamos substituir o que já atende bem o órgão.

## 5. Inteligência de dados

**O portal é a porta de entrada; o ativo de longo prazo é uma base municipal organizada, comparável e confiável.** As fontes são públicas: Siconfi (Tesouro Nacional), PNCP, PNTP e os próprios municípios.

**Começa pequeno, sem esperar clientes.** Os dados públicos cobrem todos os municípios, mas normalizar o país inteiro antes de vender seria um projeto enorme. Por isso, em etapas:

1. Dados nacionais só para o diagnóstico simples (transparência, receitas, despesas, compras, evolução das notas).
2. Qualidade e normalização aprofundadas nos estados prioritários.
3. Histórico confiável dos municípios que entram no funil comercial.
4. Expansão conforme a demanda e a capacidade de processar.

### 5.1 Duas camadas de dados

| Camada | O que é | Regra |
| --- | --- | --- |
| A. Dados públicos de cada município | O que a prefeitura tem de publicar | Aberto, por obrigação legal, inclusive pela nossa API |
| B. Inteligência consolidada | Padronização, normalização, cruzamento de fontes, histórico, indicadores, metodologia e ferramentas de consulta | Propriedade da empresa; não é liberada de graça |

Não reivindicamos exclusividade sobre informação pública nem impedimos sua reutilização legítima. O valor está no trabalho feito em cima dela.

### 5.2 Dado público não é dado confiável

Fontes públicas atrasam, têm campos errados, classificações diferentes e divergências entre si. Toda informação consolidada carrega fonte original, data de coleta, período de referência, data da última atualização e um indicador de qualidade. O sistema distingue dado ausente, dado não publicado e coleta que falhou. Tudo respeita a LGPD, a finalidade e nunca expõe dados pessoais protegidos.

### 5.3 Expansão futura

Com a base madura: indicadores de desempenho municipal, comparação fiscal, alertas de inconsistência, inteligência para consórcios e relatórios para gestores. Só quando houver demanda paga, disposição de pagamento comprovada e capacidade de manter.

## 6. Inteligência comercial interna

**O monitor do PNCP é uma ferramenta de uso exclusivamente interno e vem depois da ferramenta de diagnóstico: o diagnóstico cria demanda, o monitor acha demanda já aberta. Ele pode economizar tempo de prospecção, mas não pode atrasar o produto.**

Versão mínima, com limite de uma semana de trabalho:

- consulta manual à API do PNCP pelo painel local;
- filtros de criação, desenvolvimento, implantação e reformulação de sites e portais, por UF ou Brasil todo e valor;
- histórico local e resumo diário em HTML.

Fica para depois, só quando o uso pedir: preços praticados, fornecedores vencedores, contratos perto do vencimento e análise do histórico. O sinal mais valioso, mais adiante, é o contrato de portal que vence em cerca de 90 dias: é sinal, não garantia de nova contratação.

### 6.1 Política de inteligência comercial proprietária

O monitor do PNCP e das demais fontes públicas serve só para a nossa prospecção e planejamento. **Não desenvolvemos nem vendemos um produto de prospecção de contratos públicos para empresas que disputam os mesmos clientes:** isso fortaleceria nossos concorrentes. Listas de alvos, alertas de vencimento e diagnósticos comerciais ficam dentro da empresa. Isso não restringe o acesso de ninguém às fontes originais. Vender inteligência no futuro continua possível, mas sobre gestão, indicadores e comparação entre municípios, nunca sobre prospecção de contratos.

## 7. Modelo comercial e entrada

**Assinatura mensal pela plataforma, infraestrutura, manutenção, atualizações e suporte previsto em contrato, sem taxa de implantação.** O preço vem de 20 contratos reais, com medianas de R$ 36 mil por ano para prefeituras e R$ 23 mil para câmaras ([Definição do Produto](https://claude.ai/artifact/U1z3X1KSj2TkBB7bx92dAQ)).

| Plano | Preço de referência por mês | Para quê |
| --- | --- | --- |
| Portal Municipal completo | R$ 2.500 | Oferta prioritária: todos os módulos e o Radar |
| Site e acesso à informação | cerca de R$ 1.200 | Entrada, não foco: dispensas que pedem só o site ou em que o somatório impede o pacote completo, onde concorrentes cobram de R$ 6 mil a R$ 35 mil por ano. Gera atestados para os pregões |
| Câmara Municipal | R$ 1.700 | Fora do foco; só onde não houver Portal Modelo atendendo bem |
| Diário Oficial avulso | a definir | Estados sem diário associativo forte |
| Publicação assistida | a definir após o piloto | Pacote de horas à parte, com escopo e contratação próprios |

Os preços são referências a testar no mercado. O custo da implantação entra na conta de rentabilidade de cada contrato.

### 7.1 Canais de venda

Tudo por escrito, sem ligações:

1. **Prospecção por e-mail** ao controlador interno e à secretaria de administração, que respondem pelo PNTP, com o diagnóstico anexado.
2. **Oportunidades públicas:** dispensas e pregões achados pelo monitor do PNCP e pelas plataformas de compras.
3. **Referências regionais:** cada cliente com boa evolução vira caso para os vizinhos e, depois, atestado para pregões.

### 7.2 Diagnóstico gratuito, a máquina de vendas

Mostra a situação do portal, a nota estimada pelo nosso monitoramento (deixando claro que não é a avaliação oficial), os critérios essenciais pendentes, links quebrados, dados desatualizados, a média de municípios comparáveis e as principais oportunidades de melhoria, sempre com fontes, critérios, período de coleta e metodologia. Só comparamos municípios de porte e estrutura parecidos, com dados do mesmo período. Sem linguagem alarmista e sem prometer que a contratação elimina riscos perante o tribunal.

**Começa à mão.** Antes da ferramenta, os 5 primeiros diagnósticos são feitos manualmente em prefeituras da Bahia, e os e-mails são escritos à mão, com o diagnóstico no corpo do texto. Eles mostram o que a ferramenta precisa ter, que tom funciona e se o controlador interno responde.

### 7.3 Processo comercial

1. Selecionar municípios compatíveis.
2. Coletar os dados públicos.
3. Gerar o diagnóstico.
4. Enviar o primeiro e-mail ao controlador interno e à secretaria de administração.
5. Demonstrar o portal e enviar a proposta.
6. Participar do procedimento de contratação.
7. Implantar, em fases quando o contrato começar antes de todos os módulos estarem prontos, e acompanhar a evolução.

**Calendário:** dezembro é mês de fechar contas, ruim para vender; janeiro abre o orçamento e o novo limite da dispensa; o questionário do PNTP costuma ficar aberto de abril a maio. A janela de urgência vai de janeiro a abril.

## 8. Contratação pública

**Entramos pela dispensa por valor e pela demanda que nós mesmos geramos, mas nos preparamos para pregões desde o primeiro dia.**

### 8.1 Dispensa por valor (art. 75, II, da Lei 14.133)

- **O limite de 2026 é R$ 65.492,11** ([Decreto 12.807/2025](https://planalto.gov.br/ccivil_03/_Ato2023-2026/2025/Decreto/D12807.htm)). O pacote completo, R$ 30 mil por ano, cabe nele. O valor é atualizado todo ano e precisa ser conferido antes de cada proposta.
- **Há volume:** só a busca por "site institucional" no PNCP trouxe 24 contratações publicadas em outubro e novembro de 2026, a maioria por dispensa, de R$ 3,5 mil a R$ 64 mil por ano ([PNCP](https://pncp.gov.br/api/search/?q=%22site%20institucional%22&tipos_documento=edital&ordenacao=-data&pagina=1&tam_pagina=30&status=todos)).
- **Somatório:** a lei soma o que a mesma unidade gestora gasta no ano com objetos do mesmo ramo de atividade ([TCU](https://licitacoesecontratos.tcu.gov.br/5-10-2-1-dispensa-em-razao-do-valor/)). Prefeitura que já gasta muito com software pode precisar de pregão. Fracionar para caber no limite é proibido.
- **Dispensa não é escolha livre:** a prefeitura justifica, pesquisa preços, publica um aviso e aceita outras propostas; em geral vence o menor preço que cumpre o Termo de Referência.

### 8.2 Pregões, atas e consórcios

- **Pregões desde o início:** cadastro nas plataformas, habilitação, modelos de proposta e documentos técnicos prontos em janeiro. Pregões costumam exigir atestados de capacidade técnica, que os primeiros contratos vão gerar.
- **Habilitação:** e-CNPJ A1 e CNAEs até 11/12; balanço com o contador e pedido de registro de uma versão da plataforma Portal Municipal no INPI até 18/12; certidões até 08/01; SICAF até 15/01; plataformas e revisão jurídica até 29/01. Listar os módulos na descrição do escopo do pedido. Registro por módulo só quando um TR o exigir expressamente.
- **Escopo de lotes:** publicação no DOU e em jornal, hospedagem de e-mail institucional e cadastro de fornecedores ficam fora do produto. A Mencer não participa de lote que inclua esses itens quando o edital vedar consórcio ou subcontratação. A revenda de e-mail será reavaliada após a análise de 5 TRs.
- **Carona é complemento, não motor:** a [Lei 14.770/2023](https://planalto.gov.br/ccivil_03/_Ato2023-2026/2023/Lei/L14770.htm) permite municípios aderirem a atas municipais, mas cada adesão fica limitada a 50% do quantitativo registrado e exige demonstrar vantagem ([TCU](https://licitacoesecontratos.tcu.gov.br/5-9-4-sistema-de-registro-de-precos-2/)); o TCE-SP ainda impõe ordem de preferência territorial ([APM](https://apaulista.org.br/wp-content/uploads/2026/07/Nota-Tecnica-APM-32-2026.pdf)).
- **Consórcios intermunicipais** escalam melhor: um processo atende vários municípios. Entram depois das primeiras referências.

### 8.3 Integridade

Não direcionamos Termos de Referência. Materiais de apoio descrevem a necessidade da prefeitura, sem exigências que favoreçam só a nossa solução; a prefeitura elabora, justifica e aprova os próprios documentos. Antes do primeiro contrato, a estratégia passa por um advogado especializado em licitações. Este plano não é parecer jurídico.

### 8.4 Vigência e troca de gestão

Contrato público não tem renovação automática: prorrogar exige ato formal da prefeitura. A defesa contra a troca de gestão (eleições municipais de 2028) acontece na assinatura:

- propor vigência inicial mais longa: serviço contínuo pode durar até 5 anos (art. 106 da Lei 14.133), prorrogável até 10 (art. 107);
- cláusula de transição assistida, para a prefeitura não ficar sem portal numa troca de fornecedor;
- preferência por prefeituras com controlador interno de carreira.

Em dispensa por valor, confirmar com o advogado como o limite se aplica a contratos de mais de um ano antes de propor vigência longa.

## 9. Atendimento e operação

**Atendimento é parte do produto: a prefeitura compra a tranquilidade de cumprir a lei sem ter um técnico só para isso.**

### 9.1 Canais

Todos escritos: central de ajuda, e-mail e WhatsApp em texto no começo; portal de chamados a partir do M6. Sem telefone. Tudo fica registrado, o que também protege a prefeitura e nós numa auditoria.

### 9.2 SLA

**Horário de atendimento:** dias úteis, das 8h às 18h (horário de Brasília), exceto feriados nacionais. Os prazos contam só dentro desse horário. Fora dele, quedas são detectadas pelo monitoramento automático e tratadas no melhor esforço.

| Prioridade | O que caracteriza | Primeira resposta |
| --- | --- | --- |
| Crítica | Site, Diário ou transparência fora do ar para todos os visitantes | 4 h úteis |
| Alta | Função com prazo legal travada (publicação, e-SIC) e sem alternativa | 8 h úteis |
| Normal | Dúvida de uso, ajuste de conteúdo, erro com alternativa | 1 dia útil |
| Baixa | Sugestão, melhoria | 3 dias úteis |

Primeira resposta não é resolução: o prazo de resolução é informado no chamado, caso a caso, e não é garantido. Os prazos são parâmetros a validar no piloto antes de irem para contrato.

### 9.3 Matriz de responsabilidades

| Quem | Responde por |
| --- | --- |
| Prefeitura | Conteúdo, veracidade dos dados, assinatura dos atos, decisão de publicar |
| Portal Municipal | Plataforma no ar, segurança, backups, prazos técnicos, suporte, atualização com mudanças do PNTP |
| Juntos | Implantação, migração, treinamento, correções apontadas pelo Radar |

**Publicação assistida:** podemos montar e revisar uma publicação a pedido, mas quem aprova e assina é sempre um servidor da prefeitura.

### 9.4 Implantação padrão

Processo escrito, com reunião opcional e cada decisão registrada por escrito. A meta de 30 dias conta a partir do recebimento dos dados, acessos e materiais da prefeitura. Quando o contrato começa antes de todos os módulos estarem prontos, a implantação segue em fases, com cronograma e aceite por entrega definidos no contrato.

1. Termo de início com responsáveis, cronograma e lista do que a prefeitura precisa enviar
2. Diagnóstico PNTP inicial
3. Domínio e hospedagem configurados
4. Migração do site antigo e dos atos
5. Importação das fontes (sistema contábil, folha, licitações)
6. Certificado digital e Diário Oficial configurados
7. Treinamento dos servidores, gravado e escrito
8. Primeira publicação acompanhada
9. Segundo diagnóstico, mostrando a evolução
10. Aceite formal da implantação ou da fase

### 9.5 Crescimento da equipe

- **No começo:** o fundador atende tudo, com a central de ajuda reduzindo dúvidas repetidas.
- **Com mais clientes:** portal de chamados, base de respostas, implantação padronizada.
- **Primeira contratação** para suporte e implantação: quando houver as três condições, e não ao atingir um número de prefeituras. As condições são receita recorrente que pague o salário com folga, volume de chamados que tire o fundador do produto e processo escrito para treinar a pessoa.

### 9.6 Retenção

Relatório mensal de transparência para o prefeito e o controle interno, alertas antes dos prazos legais e um diagnóstico antes de cada ciclo do PNTP. A renovação se defende com evidência de evolução, não com relacionamento.

| No lançamento (M1) | Depois (M6) |
| --- | --- |
| Central de ajuda, e-mail, WhatsApp em texto | Portal de chamados próprio (cerca de uma semana de trabalho), relatório mensal, checklist de implantação no painel |

## 10. Financeiro

**Cada contrato rende cerca de 77% de margem de contribuição; o desafio é volume, não margem.**

### 10.1 Economia por cliente (por mês)

|  | Pacote completo | Só site |
| --- | --- | --- |
| Mensalidade | R$ 2.500 | R$ 1.200 |
| Impostos (Simples, \~10,6%) | R$ 264 | R$ 127 |
| Suporte estimado | R$ 264 | R$ 132 |
| Infraestrutura | R$ 50 | R$ 50 |
| **Contribuição** | **R$ 1.922 (76,9%)** | **R$ 891 (74,3%)** |

Implantação: cerca de 40 horas por prefeitura, o equivalente a R$ 1.760. Infraestrutura e ferramentas: teto de R$ 3 mil por mês. Só a infraestrutura começa perto de zero no M1 e fica em cerca de R$ 300 a 600 por mês com o primeiro cliente (ARCHITECTURE.md, seção 9). Contador, certificado digital, jurídico e despesas comerciais ficam fora desse teto e serão orçados em dezembro.

### 10.2 Tributação

O Anexo III do Simples (cerca de 6% a 11%) depende do fator R: folha dos últimos 12 meses de pelo menos 28% da receita. Pró-labore ajuda, mas não garante sozinho. Sem fator R, vai para o Anexo V (cerca de 15,5% a 18%). Validar com contador antes do primeiro contrato.

### 10.3 Cenários para 2027

|  | Pessimista | Base | Otimista |
| --- | --- | --- | --- |
| Contratos até dezembro | 5 | 21 | 50 |
| Por pregão (média de R$ 1.300 / 1.700 / 2.200 por mês) | 4 | 14 | 32 |
| Por dispensa (pacote completo, R$ 2.500) | 1 | 7 | 18 |
| Receita recorrente anual em dezembro (ARR) | cerca de R$ 100 mil | cerca de R$ 490 mil | cerca de R$ 1,4 mi |
| Recebido em 2027 | R$ 17 mil | R$ 93 mil | R$ 290 mil |

As vendas começam em abril (seção 13). O ARR sai da composição: pregões têm preço médio menor, porque a disputa derruba o preço e mistura pacote completo e só site; dispensas entram no pacote completo. O dinheiro chega devagar: os contratos entram ao longo do ano e a prefeitura paga depois do aceite. 2027 constrói a receita recorrente; 2028 é o ano em que ela aparece no caixa.

### 10.4 Metas

- **Firme:** 10 contratos até dezembro de 2027.
- **Estendida:** R$ 600 mil de ARR. Fica acima do cenário base: exige mais dispensas no pacote completo ou mais pregões ganhos.
- **Equilíbrio:** dois contratos completos (R$ 3.844 de contribuição) cobrem a infraestrutura fixa; dois só site (R$ 1.782) não cobrem. O equilíbrio operacional completo depende da composição dos planos e das despesas administrativas. O pró-labore só conta como coberto depois de uma projeção mensal de caixa: margem alta não é caixa disponível.

### 10.5 Reserva pessoal e ponto de não retorno

**Reserva pessoal:** sem custo de vida pessoal a cobrir, por prazo indeterminado, até a empresa dar estrutura financeira sólida. Isso tira a pressa financeira, mas não o prazo.

**Ponto de não retorno interno, em 30/04/2027:** se até essa data não houver 60 diagnósticos enviados, pelo menos 5 respostas de controladores internos e 1 contrato assinado, o fundador para de construir e passa todo o tempo em vendas até resolver o canal, ou revisa a tese. A falta de pressão financeira não é motivo para adiar essa data.

## 11. Arquitetura

**Tecnologia que um auditor do Tribunal de Contas ou um avaliador do PNTP elogie: rápida, acessível, segura e rastreável.**

&#91;embedded content: arquitetura do Portal Municipal · 9 partes\]

| Camada | Escolha |
| --- | --- |
| Sites públicos | Next.js (App Router, ISR por tag) |
| Painel administrativo | React com Vite, TanStack Router e Query |
| Interface | shadcn/ui sobre Radix, Tailwind |
| API | NestJS (Fastify) com contratos em Zod |
| Dados | PostgreSQL 16, Drizzle, RLS por órgão, filas com pg-boss |
| Documentos | Serviço Java 21 (Spring Boot): PDF/A com OpenHTMLtoPDF e PDFBox, validado no veraPDF; assinatura PAdES ICP-Brasil com EU DSS |
| Infraestrutura | AWS São Paulo (ECS Fargate, RDS, S3 com Object Lock), Cloudflare para domínios das prefeituras |
| Qualidade | Playwright, axe e Lighthouse CI em cada mudança |

- **Segurança e LGPD:** dados de cada órgão isolados no banco, backups em São Paulo.
- **Trilha de auditoria:** tabela só de inclusão (o usuário da aplicação não tem permissão de alterar nem apagar), cada registro encadeado por hash ao anterior e exportado todo dia para o S3 com Object Lock em modo compliance. Qualquer alteração quebra a cadeia e fica detectável. Os PDFs do Diário ficam no mesmo armazenamento imutável.
- **Fontes externas:** um adaptador independente por fonte (sistema contábil, folha, PNCP), com histórico de importações e indicador de qualidade. Uma fonte quebrada não derruba as outras.
- **Acessibilidade:** axe e Lighthouse em cada mudança, mais teste manual por teclado e com leitor de tela (NVDA e TalkBack) antes de cada marco. A meta é WCAG 2.2 AA e eMAG 3.1, comprovada por teste manual, não só por ferramenta.
- **Desempenho:** Core Web Vitals no percentil 75 dos visitantes reais (LCP abaixo de 2,5 s, INP abaixo de 200 ms, CLS abaixo de 0,1), Lighthouse acima de 95 em celular simulado no CI e monitoramento contínuo em produção.
- **Serviço de documentos em Java:** entra só com o Diário (M6, ou antes se o primeiro cliente precisar), que exige PDF/A e assinatura ICP-Brasil. Até lá, tudo roda em Node.

Detalhes em ARCHITECTURE.md e PROJECT\_STRUCTURE.md.

## 12. Construção

| Ordem | Demonstração local | Prazo máximo em dias de construção |
| --- | --- | --- |
| 1 | D1 Transparência | 10 |
| 2 | D2 e-SIC e SIC | 7 |
| 3 | D3 Ouvidoria | 3 |
| 4 | D6 Radar PNTP | 4 |
| 5 | D4 Diário Oficial | 8 |
| 6 | D5 Envio ao PNCP | 5 |
| 7 | D7 Protocolo on-line | 5 |

A base é o M2a, precedido pelo M1 de diagnóstico e pelo monitor interno já disponível. A demonstração usa dados fictícios e funciona de ponta a ponta. O M2b e a produção de cada módulo começam com uma prefeitura interessada. A ativação do Diário real depende da lei municipal. As **15 horas semanais de venda protegidas** cobrem e-mails, lotes, respostas e propostas e são inegociáveis. O restante da semana fica livre para construção. Se uma semana ceder parte das 15 horas de vendas para construção, a semana seguinte começa pelas vendas.

## 13. Entrada no mercado

O primeiro alvo é uma dispensa de escopo pequeno, de preferência numa prefeitura do funil com controlador interno de carreira. Priorizar site, transparência ou SIC, isolados ou numa combinação que a Mencer consiga implantar. Uma oportunidade compatível com o M2a pode avançar desde já. O primeiro atestado deve documentar os serviços de fato executados.

| Semana de referência | Demonstração | Uso comercial |
| --- | --- | --- |
| 01/02/2027 | Site com D1 Transparência, D2 e-SIC/SIC e D3 Ouvidoria | Reunião para uma primeira contratação de escopo pequeno |
| 15/03/2027 | Pacote integrado com Diário e fluxo de preparação ou envio confirmado ao PNCP, mais o Radar D6 | Reunião sobre um pacote de escopo compatível. Conferir separadamente a habilitação, as entregas e a forma de aceite do edital |
| 05/04/2027 | Gravação da demonstração completa, também com Protocolo | Apresentação do conjunto de módulos |

- **Dezembro de 2026:** cinco diagnósticos enviados em 01/12. Documentação e spec do D1, construção após aprovação, e-CNPJ, CNAEs, contador e um pedido de registro de software.
- **Janeiro de 2027:** D1 e D2; certidões, SICAF, plataformas e revisão jurídica. Começar lotes semanais de 10 cidades.
- **Fevereiro:** D3, D6 e D4. Conferir os lotes e registrar os envios efetivos enquanto avançam respostas e propostas.
- **Março:** fechar D4, D5 e D7; manter lotes, conferência, envios e propostas.
- **Abril:** gravar a demonstração completa, formalizar propostas e conferir a meta em 30/04. Depois dos cinco primeiros, faltam 55 envios. A 42% de cidades aproveitadas e um envio por cidade, estimamos 14 lotes de 10. Ajustar pelo rendimento observado, somar achados revisados do Radar e continuar após fevereiro até os 60 envios.
- **A partir do primeiro contrato:** implantação em fases, produção dos módulos contratados e obtenção dos primeiros atestados após execução satisfatória.


## 14. Metas e indicadores

**Acompanhar todo mês, por etapa do funil:** diagnósticos enviados, respostas, propostas formais e contratos, cada etapa com sua taxa de conversão. Também: contratos ativos, receita recorrente, tempo de implantação, chamados por cliente e evolução da nota estimada.

| Quando | Meta |
| --- | --- |
| Dezembro de 2026 | 5 diagnósticos manuais e 5 e-mails enviados |
| Abril ou maio de 2027 | Primeiro contrato |
| Junho de 2027 | 3 prefeituras |
| Dezembro de 2027 | 10 contratos (firme), 20 (estendida) |

**Teste de canal em 22/12/2026:** após os 5 diagnósticos de 01/12 e 5 retornos de acompanhamento, se houver zero respostas, usar os mesmos 5 diagnósticos para testar um canal alternativo (LinkedIn institucional ou indicação por associação). Reservar até 10 tentativas no bloco de vendas e registrar destinatário, canal e resposta. Com pelo menos uma resposta, ampliar o canal. Com zero, revisar destinatário, mensagem e oferta antes de ampliar novos disparos. Os acompanhamentos não entram na contagem de diagnósticos enviados. A coleta de diagnósticos segue o calendário e o ponto de checagem permanece em 30/04.

**Ponto de checagem e de não retorno em 30/04/2027:** 60 diagnósticos enviados, pelo menos 5 respostas de controladores internos e 1 contrato assinado. A meta mede os resultados do funil, independentemente das horas trabalhadas. Abaixo disso, vale a regra da seção 10.5. É também a data da próxima revisão deste plano.

### 14.1 Gate de qualidade do M1 antes da escala de janeiro

- **Coleta e envio são verificações diferentes.** Rodar lotes de 10 e registrar falhas de coleta e verificações inconclusivas separadamente.
- **80% é indicador interno, não autorização de envio.**
- **Envio em janeiro:** 1 a 3 achados conferidos por cidade, com URL, data e conclusão limitada à evidência. “Parcial” confirmado pode entrar. “Não atende” sem prova suficiente fica de fora.
- **Calibração em lote inédito:** medir certos/conferidos por categoria. Se “parcial” ficar abaixo de 80%, revisar a categoria e segurar os casos duvidosos. A meta de 60 diagnósticos enviados permanece.
- O placar de lotes anteriores não estima a taxa atual.

## 15. Riscos

| Risco | Resposta |
| --- | --- |
| Construir rápido demais e chegar a abril com produto e sem clientes | Diagnóstico antes do portal; cada marco com um interessado à frente; ponto de não retorno (seção 10.5) |
| Controlador interno não responde e-mail frio | Testado em dezembro com 5 e-mails à mão; mudar tom, destinatário ou canal antes de escalar |
| Somatório impede a dispensa | Pregões preparados desde janeiro; plano só site de R$ 1.200 |
| Falta de atestados para pregões | Primeiros contratos, inclusive só site, geram os atestados |
| Contrato assinado antes de todos os módulos prontos | Implantação em fases, com cronograma e aceite por entrega no contrato |
| Monitor ou base de dados atrasando o produto | Monitor depois do M1, versão mínima com limite de uma semana; coleta nacional só para o diagnóstico simples |
| Dispensa decidida por menor preço | Diagnóstico cria a demanda antes da contratação; plano só site para disputar preço |
| Troca de gestão nas eleições de 2028 | Vigência mais longa, transição assistida, controlador de carreira, relatório mensal com a evolução documentada (seção 8.4) |
| Atraso no pagamento | Sem custo de vida pessoal a cobrir; contratos com aceite claro |
| Dados ruins das fontes | Adaptadores isolados, indicador de qualidade, aviso à prefeitura |
| Fundador sobrecarregado no suporte | Central de ajuda, implantação padronizada, contratação nas três condições da seção 9.5 |
| SLA prometido sem capacidade | Horário definido; prazos validados no piloto antes de irem para contrato |
| Promessa de nota ou selo | Sempre "nota estimada", com os três níveis de verificação explícitos; o PNTP é avaliado pelos tribunais |
| Escopo inferido de apenas dois TRs | Rever prioridades com novas evidências e preservar as 15 horas semanais de vendas protegidas |
| Demonstração confundida com produção | Indicar o ambiente na tela e contratar implantação por fases |
| Credenciamento de treinamento no PNCP | Verificar no primeiro dia do D5. Se indisponível, mostrar pacote validado como pronto para envio |
| Certificado do INPI insuficiente para um TR | Conferir a redação do TR e registrar por módulo apenas mediante exigência expressa |
| Lote fechado com itens fora do produto | Aplicar a regra da seção 8.2 |
| Diário sem lei municipal | Condicionar a ativação em produção à lei do órgão |
| Prefeitura já tem selo Diamante | Avaliar a oportunidade por preço e qualidade do serviço |
| Risco jurídico na contratação | Revisão por advogado de licitações; nenhum TR direcionado |

## 16. Expansão

&#91;embedded content: degraus de expansão\]

- **Módulos sobre a base instalada:** cada módulo novo precisa resolver uma obrigação legal ou um problema que a prefeitura já paga para resolver (regra de feature, seção 1).
- **Inteligência de gestão pública:** painéis comparativos para prefeituras, câmaras e consórcios, cerca de R$ 2 milhões por ano. Nunca venda de prospecção para fornecedores.
- **IA somente leitura:** respostas sobre os dados da própria prefeitura, sem publicar nem alterar nada sozinha.
- **Gestão completa** (contabilidade, folha, tributos): não entra em 2027. Só depois de base, equipe e caixa.
- **Ecossistema** (parceiros, integrações pagas): só quando cada lado pagar pelo que recebe.

## 17. Projeções de longo prazo

Hipóteses, não metas.

| Degrau | Receita anual | Margem | Equipe |
| --- | --- | --- | --- |
| Portal | R$ 0,6 a 3 mi | Alta | 2 a 6 pessoas |
| Inteligência | Cerca de R$ 2 mi (sem venda a fornecedores) | 70% a 85% | 3 a 8 pessoas |
| Gestão completa | R$ 10 a 30 mi ou mais | 20% a 35% | 15 a 40 pessoas |

**Referências reais de contratos:** [Caetés, R$ 65,4 mil](https://pncp.gov.br/api/search/?q=%22site%20institucional%22&tipos_documento=edital&ordenacao=-data&pagina=1&tam_pagina=30&status=todos), Conceição do Coité, cerca de R$ 87 mil, e Itapeva, R$ 3,1 milhões (sistema de gestão).

**Saída estratégica:** uma base grande de prefeituras com receita recorrente e dados consolidados é atraente para empresas de gestão pública. Não é o plano, mas é uma opção que o plano preserva.

## 18. Decisões consolidadas

- **Produto:** pacote site, Diário Oficial, transparência e Radar PNTP; Radar em três níveis de verificação; nota sempre "estimada"; câmaras fora do foco em 2027.
- **Ordem de execução:** diagnóstico, monitor interno e base M2a, seguidos de D1 → D2 → D3 → D6 → D4 → D5 → D7 para demonstração. Produção por módulo com uma prefeitura interessada.
- **Comercial:** dispensa primeiro, pregões preparados desde janeiro; diagnóstico gratuito como entrada; plano só site de R$ 1.200 como entrada e gerador de atestado, não como foco; preferência por controlador interno de carreira; venda antes do pacote completo só com implantação em fases; nenhum TR direcionado.
- **Contrato:** sem renovação automática; vigência mais longa e transição assistida (seção 8.4).
- **Inteligência comercial:** o monitor do PNCP é interno, mínimo e vem depois do diagnóstico; nunca vendemos prospecção de contratos a outras empresas.
- **Operação:** atendimento só escrito, em dias úteis das 8h às 18h; SLA validado no piloto; a prefeitura aprova e assina toda publicação; implantação padrão em 30 dias após o recebimento dos dados.
- **Métrica comercial:** quatro números separados (diagnósticos, respostas, propostas formais, contratos); ponto de não retorno em 30/04/2027.
- **Tecnologia:** stack da seção 11; serviço Java só com o Diário; um adaptador por fonte; dados de cada órgão isolados; trilha de auditoria encadeada e imutável.
- **Dados:** coleta nacional só para o diagnóstico simples; profundidade nos estados prioritários e no funil.
- **Expansão:** três camadas congeladas; gestão completa fora de 2027; feature nova só com obrigação legal ou dor paga.

## 19. Próximos passos

**Empresa**

- [ ] Incluir os CNAEs 6201-5/01, 6202-3/00, 6203-1/00, 6311-9/00, 6319-4/00 e 6209-1/00
- [ ] Certidões negativas e e-CNPJ
- [ ] Cadastro no SICAF e nas plataformas de pregão
- [ ] Confirmar o balanço e a tributação com o contador; revisar a estratégia com advogado de licitações
- [ ] Pedir um registro do software Portal Municipal no INPI

**Produto**

- [x] Diagnóstico manual de 5 prefeituras da Bahia
- [x] M1: ferramenta de diagnóstico de venda
- [x] Monitor interno do PNCP, versão mínima
- [ ] Aprovar a spec do D1 e seguir o calendário da seção 13

**Comercial**

- [x] Primeiros 5 diagnósticos enviados em 01/12/2026
- [ ] Rodar e revisar lotes até completar 60 diagnósticos enviados
- [ ] Lista das primeiras prefeituras-alvo, marcando as que têm controlador interno de carreira
- [ ] Pedir o TR a Mata de São João
- [ ] Modelos de proposta, apresentação e documentos de habilitação

**Ferramentas e gestão**

- [ ] Orçar os custos administrativos fixos (contador, certificado, ferramentas, jurídico)
- [ ] Simulador de patrimônio e planilha de funil atualizados todo mês
- [ ] Revisão deste plano no ponto de checagem de 30/04/2027

## 20. Fontes

**Mercado e PNTP:** [Atricon](https://atricon.org.br) · [Esmael Morais](https://esmaelmorais.com.br) · [Acesse Política (BA)](https://acessepolitica.com.br) · [Diário do Comércio (MG)](https://diariodocomercio.com.br) · [Libertas (MG)](https://libertas.com.br) · [Radar da Transparência (SP)](https://radardatransparencia.org) · [Leonardo Concon (SP)](https://leonardoconcon.com.br) · [Correio da Manhã (RJ)](https://correiodamanha.com.br) · [TNH1 (AL)](https://tnh1.com.br) · [O Povo (PB)](https://opovo.com.br) · [Itamaraju Notícias (Mata de São João)](https://itamarajunoticias.com.br) · [Interlegis](https://interlegis.leg.br)

**Contratação:** [Decreto 12.807/2025](https://planalto.gov.br/ccivil_03/_Ato2023-2026/2025/Decreto/D12807.htm) · [TCU, dispensa por valor](https://licitacoesecontratos.tcu.gov.br/5-10-2-1-dispensa-em-razao-do-valor/) · [TCU, registro de preços](https://licitacoesecontratos.tcu.gov.br/5-9-4-sistema-de-registro-de-precos-2/) · [Lei 14.770/2023](https://planalto.gov.br/ccivil_03/_Ato2023-2026/2023/Lei/L14770.htm) · [APM, nota técnica 32/2026](https://apaulista.org.br/wp-content/uploads/2026/07/Nota-Tecnica-APM-32-2026.pdf) · [PNCP, busca](https://pncp.gov.br/api/search/?q=%22site%20institucional%22&tipos_documento=edital&ordenacao=-data&pagina=1&tam_pagina=30&status=todos)

**Documentos internos:** Definição do Produto · [Design do Portal](https://claude.ai/artifact/Y1JAEUev3c5AAJEp17Fhu8) · [Simulador de patrimônio](https://claude.ai/artifact/7nKfh672YMbG58k7w9jYwk) · ARCHITECTURE.md · PROJECT\_STRUCTURE.md
