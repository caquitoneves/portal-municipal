# Estudo de TRs de dezembro de 2026: como as prefeituras compram e o que isso pede da Mencer

> **01/12/2026. Incorporado ao [Plano Norte 3.0](plano-norte.md)** a pedido do fundador, junto com o [estudo do PNCP](../research/mercado-pncp-2026-12.md). As decisões da seção 6 viraram a seção 21 do Plano Norte e continuam pendentes. Os preços da seção 4 foram substituídos pela tabela por item do Plano Norte (seção 7), calibrada com o PNCP.

## 1. Base

Quatro processos reais, cada um registrado em `docs/research/trs/`:

| Caso | UF | Forma | Valor | Objeto | PNTP 2026 |
| --- | --- | --- | --- | --- | --- |
| [América Dourada, PE 024/2026](../research/trs/america-dourada-pe-024-2026.md) | BA | Pregão, lote único | Sigiloso | Diário, transparência, SIC/e-SIC, ouvidoria, site, atos da Lei 14.133 com PNCP, e-mail, DOU e jornal | 85,4%, sem selo |
| [Mata de São João, CD 01/2026](../research/trs/mata-de-sao-joao-cd-01-2026.md) | BA | Dispensa por e-mail | Não informado (TR pendente) | Site, Diário, transparência, acesso à informação | 97,25%, Diamante |
| [Itambé, DE 0143/2026](../research/trs/itambe-de-0143-2026.md) | BA | Dispensa eletrônica, lote único | R$ 21.644,89 por 3 meses | Site com LAI, Diário com certificação e carimbo do tempo, e-mail, DOU e jornais | 76,42%, sem selo |
| [Ouro Branco, PE 041/2026](../research/trs/ouro-branco-pe-041-2026.md) | MG | Pregão, 2 itens | R$ 28.456,63 por 12 meses | Site institucional, com transparência, e-SIC e ouvidoria no quadro da prova de conceito | 75,54%, Prata |

**Quatro casos ainda são pouco.** As frequências abaixo são sinais, não estatística. Os números de Argirita e do aditivo de Ouro Branco vieram de uma pesquisa do ChatGPT que ainda não conferimos; aparecem marcados como hipótese.

## 2. O que os casos mostram

### 2.1 Dois formatos de compra

1. **Portal como software:** site, às vezes com transparência, com implantação e mensalidade em itens separados. Exemplos: Ouro Branco e, pela hipótese, Argirita.
2. **Pacote de publicidade legal:** software do portal e do Diário mais publicação em DOU e jornal, às vezes com e-mail, num lote único. Exemplos: América Dourada e Itambé. Em Itambé, **52% do valor é publicação em DOU e jornal** e só 40% é software.

Na Bahia, 2 dos 3 casos são do segundo formato. Os dois vedam subcontratação ou consórcio. Pela regra da revisão de dezembro (§4), a Mencer fica fora deles.

### 2.2 Preço de referência por módulo

| Fonte | Item | Por mês |
| --- | --- | --- |
| Itambé | Site com LAI e LC 131 | R$ 2.156,75 |
| Itambé | Diário Oficial (licença) | R$ 2.166,67 |
| Ouro Branco | Site com suporte e hospedagem | R$ 2.163,33 |
| Ouro Branco, contrato atual (hipótese) | Site | R$ 1.590 |
| Argirita (hipótese) | Site / transparência | R$ 943 / R$ 700 |

Implantação como item próprio: R$ 2.496,67 em Ouro Branco, paga só na conclusão. Pela hipótese de Argirita, R$ 1.300 a R$ 1.400 por módulo.

**Leitura:** a referência de cerca de **R$ 2.160 por módulo por mês** aparece em dois estados, em plataformas diferentes. O pacote completo do Plano Norte, R$ 2.500 por mês por cinco módulos mais o Radar, fica **abaixo** da soma desses itens: só site e Diário em Itambé dão R$ 4.323. A conclusão do ChatGPT de que os "R$ 2.500 já superam a referência de Ouro Branco" compara o pacote inteiro com um item só. O que os casos mostram é outra coisa: **as prefeituras compram por item**, e a proposta precisa caber na tabela de itens de cada TR.

### 2.3 Atestado é o gargalo, também em dispensa

Nos três casos com a habilitação conhecida, há atestado de capacidade técnica:
- **América Dourada:** 5 parcelas.
- **Ouro Branco:** SaaS com hospedagem, implantação com migração e capacitação, e **pelo menos 6 meses de suporte**.
- **Itambé:** está no TR, que é uma dispensa, mas não no aviso.

O caminho "dispensa primeiro, sem atestado" só funciona quando a prefeitura escreve um TR que não pede atestado. Isso é mais provável quando a demanda nasceu do nosso diagnóstico do que quando chegamos a um processo já aberto.

Com a exigência de 6 meses, **um contrato assinado em abril só gera atestado útil em outubro**. A revisão de dezembro falava em "meio do ano".

### 2.4 Demonstração é regra

Os três casos com TR conhecido pedem demonstração:
- **América Dourada:** no aceite.
- **Itambé:** antes da entrada em operação, com certificação e carimbo do tempo.
- **Ouro Branco:** prova de conceito eliminatória, **presencial**, em até 3 dias úteis após os lances, com 37 requisitos obrigatórios.

A estratégia de demonstração completa (D1 a D7) vai na direção certa. O quadro de Ouro Branco mostra o nível de detalhe esperado.

### 2.5 Exigências de operação que tocam regras do Plano Norte

| Exigência | Onde | Regra do Plano Norte afetada |
| --- | --- | --- |
| Solução em até 48 h, resposta em 2 a 4 h, disponibilidade de 99,5% | Ouro Branco | 9.2: "primeira resposta não é resolução" e prazo de resolução não garantido |
| Chamado também por telefone | Ouro Branco (o telefone é uma das portas) | 9.1: sem telefone |
| Treinamento e prova de conceito só presenciais | Ouro Branco | 7 e 9.4: tudo por escrito, reunião opcional |
| Implantação em 60 dias, com migração sem dicionário de dados | Ouro Branco | 9.4: 30 dias **após receber os dados**. Compatível, mas a migração não tem ferramenta nem preço |
| Certificação digital e carimbo do tempo no Diário | Itambé | 11 e ARCHITECTURE §6.4: carimbo (ACT) só "quando contratarmos uma" |
| Contrato de 3 meses, com dotação dividida entre dois anos | Itambé | 7.3: "dezembro é ruim para vender". Há contratos-ponte no fim do ano |

## 3. Como a Mencer funciona, à luz disso

Proposta de desenho, em cinco partes.

1. **Funil em dois trilhos.**
   - **Trilho A, demanda gerada:** diagnóstico, e-mail, resposta, demonstração e dispensa. É o único trilho que pode gerar o **primeiro** contrato sem atestado. Continua sendo o principal até o primeiro atestado.
   - **Trilho B, demanda aberta:** editais achados pelo monitor. Até haver atestado, serve para **aprender** preço, requisitos e concorrentes, não para disputar. Cada TR novo vai para `docs/research/trs/` com a mesma estrutura.
2. **O primeiro contrato é desenhado para gerar o atestado certo.** O escopo cobre o que os atestados pedem: SaaS de portal institucional e transparência com hospedagem, implantação com migração e capacitação, e suporte. A vigência é de 12 meses ou mais. O atestado parcial é pedido aos 6 meses de execução satisfatória. A prefeitura escreve o TR e decide (Plano Norte 8.3); nós descrevemos a necessidade, sem direcionar.
3. **Oferta por item, na língua do TR.** A tabela comercial passa a ter os itens que os TRs usam:
   - implantação e migração (item único, pago na conclusão);
   - licença do site com acesso à informação;
   - licença da transparência;
   - licença do Diário;
   - licença de e-SIC e ouvidoria.

   O Radar entra em todos, sem custo à parte (Plano Norte 3.1). O "pacote completo" vira a soma dos itens, com desconto, desde que caiba no limite da dispensa.
4. **Kit de prova de conceito.** Os quadros de requisitos reais viram uma lista de conferência para as specs D2 a D7. A meta é responder "atende" a cada obrigatório com uma tela mostrada, nunca com uma promessa.
5. **Operação compatível com os TRs.** Os prazos de atendimento, o canal e o presencial precisam de uma regra decidida **antes** da primeira proposta (seção 6).

## 4. Primeiras contas de preço (hipótese a testar)

Usando as referências da seção 2.2 e mantendo o custo do Plano Norte 10.1:

| Configuração | Implantação | Por mês | Primeiro ano | Cabe no limite da dispensa de 2026 (R$ 65.492,11)? |
| --- | --- | --- | --- | --- |
| Site com acesso à informação | R$ 2.000 | R$ 1.500 | R$ 20.000 | Sim |
| Site e transparência | R$ 3.000 | R$ 2.500 | R$ 33.000 | Sim |
| Site, transparência e Diário | R$ 4.000 | R$ 3.800 | R$ 49.600 | Sim |
| Completo (com e-SIC e ouvidoria) | R$ 4.500 | R$ 4.300 | R$ 56.100 | Sim, com pouca folga; o somatório anual da prefeitura pode impedir |

São números para o fundador reagir, não preços aprovados.
- O piso de cada linha precisa passar pela conta de margem do 10.1, com a implantação de cerca de 40 horas.
- Os mínimos de Argirita (R$ 700 a R$ 943 por mês), se confirmados, mostram que um pregão disputado pode derrubar a mensalidade para menos da metade da referência.

## 5. Mudanças propostas no Plano Norte (aguardam aprovação)

- **4.2 Concorrência:** registrar o modelo "agência de publicidade legal + software" na Bahia e a referência de cerca de R$ 2.160 por módulo.
- **7 Modelo comercial:** trocar "sem taxa de implantação" por implantação como item próprio, paga na conclusão, como os TRs pedem. Trocar a tabela de planos pela oferta por item da seção 3.3.
- **7.3 Calendário:** registrar os contratos-ponte de dezembro.
- **8.1 e 8.2:** atestado como gargalo também em dispensa; atestado de 6 meses de suporte; os dois trilhos do funil.
- **9.1, 9.2 e 9.4:** a regra que o fundador decidir sobre prazo de solução, telefone e presencial (seção 6).
- **10.1 e 10.3:** refazer a economia por cliente com a oferta por item e o caixa da implantação paga na conclusão.
- **15 Riscos:**
  - prova de conceito presencial com quadro moldado pelo produto de outro fornecedor;
  - atestado só depois de 6 meses;
  - custo da ACT para o carimbo do tempo;
  - migração sem dicionário de dados.
- **18 e 19:** novas decisões e próximos passos.

## 6. Decisões do fundador

1. **Publicação legal (DOU e jornal).** Três opções:
   - (a) Manter fora e aceitar perder os lotes da Bahia que a incluem.
   - (b) A Mencer executar ela mesma: cadastro próprio na Imprensa Nacional e compra de espaço em jornal. Isso não é subcontratação, mas dá margem baixa e responsabilidade por prazo legal.
   - (c) Decidir com 10 TRs.

   **Recomendação: (c).** Hoje são 2 de 3 na Bahia, uma amostra pequena demais para mudar o produto.
2. **Prazo de solução e disponibilidade em contrato.** Aceitar algo como "solução em 48 horas úteis para falha crítica e 99,5% ao mês" ou manter o Plano Norte 9.2, sem prazo de resolução garantido. Sem essa decisão, a Mencer não responde a um TR como o de Ouro Branco.
3. **Presencial.** Aceitar treinamento e prova de conceito presenciais e definir até que distância. Sugestão: só na Bahia até o primeiro atestado.
4. **Telefone.** Os TRs vistos aceitam e-mail e portal, e o telefone aparece só como mais uma porta. Sugestão: manter tudo por escrito e não disputar TR que exija telefone como único canal.
5. **Oferta por item e implantação cobrada à parte** (seções 3.3 e 4).
6. **Migração como ferramenta.** Ter um importador de acervo (notícias, páginas e anexos com as datas originais, a partir de SQL ou de raspagem do site antigo) depois do D1. Responde "sim" à regra das funcionalidades (1.4: conquistar clientes). Spec própria, se aprovado.
7. **Monitor do PNCP no trilho B.** Guardar os itens e os preços unitários de cada compra encontrada, para a tabela da seção 2.2 crescer sozinha, dentro do limite de uma semana do Plano Norte 6.

## 7. Processos abertos agora

| Processo | Data | Decisão sugerida | Por quê |
| --- | --- | --- | --- |
| Itambé, DE 0143/2026 | Lances em 07/12/2026 | Não disputar | Lote com DOU, jornais e e-mail, subcontratação vedada, atestado no TR, Diário com certificação e carimbo sem produto pronto |
| Ouro Branco, PE 041/2026 | Propostas até 14/12/2026 | Não disputar; acompanhar o resultado | Sem atestado de 6 meses; prova de conceito presencial em MG com 37 obrigatórios. Depois do pregão, ler a ata de lances, o resultado da prova de conceito e a habilitação, para saber quem venceu e por quanto |
| América Dourada, PE 024/2026 | Lances em 14/12/2026 | Não disputar (já registrado) | Atestados, INPI e itens fora do produto |

## Fontes

- `docs/research/trs/` (os quatro casos, com páginas e itens citados).
- PNCP, compra 18295329000192/2026/128 e o arquivo 6 (TR), consultados em 01/12/2026.
- Dispensa eletrônica 0143/2026 de Itambé, PDF recebido do fundador em 01/12/2026.
- `rules/pntp/resultados/2026.csv`.
- Plano Norte (seções 3.1, 6, 7, 8, 9, 10, 15, 18 e 19) e `docs/strategy/revisao-2026-12.md`.
