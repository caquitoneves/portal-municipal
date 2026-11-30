# Estado do projeto

> Atualize ao fim de cada passo. Última atualização: 29/11/2026.

## Onde estamos

- **Marco:** M1 (diagnóstico de venda).
- **Feito e no GitHub:** passos 1 a 5.4 e o passo 6 (relatório em PDF e modo `--lote`), reconstruído depois da perda do notebook.
- **Passo atual:** correções do passo 5, na ordem 5.8 → 5.10 → 5.9 → 5.11 → 5.12 → 5.7 → 5.6 → 5.5 → fechamento. O 5.11 e o 5.12 entraram antes do 5.7 pela regra aprovada (erros que já aconteceram em relatórios reais vêm antes dos possíveis).
- **Concluídos:** 5.8, 5.10, 5.9 (código e nova geração dos 5 relatórios dos pilotos), 5.11, 5.12, 5.7, 5.6, 5.5.
- **Próximo:** decisão do fundador sobre os 5 relatórios do fechamento (ver "Fechamento do passo 5").

## Prazo

**M1 pronto para diagnósticos em escala no início de janeiro de 2027**, quando abre a janela de vendas do Plano Norte (seção 7.3: janeiro a abril). Se algum subpasso do 5.5 (cartões, período por extenso) ameaçar esse prazo, o caso vira "não verificado" e a melhoria fica para depois.

## Meta que manda nas prioridades (Plano Norte, seções 10.5 e 14)

Até 30/04/2027: 60 diagnósticos enviados, pelo menos 5 respostas de controladores internos e 1 contrato assinado ou 2 propostas formais. O M1 precisa de 1 a 3 achados **certos** por cidade; cobertura vem depois de eliminar resultados errados.

## Decisões recentes

| Data | Decisão |
| --- | --- |
| 29/11/2026 | Plano Norte versionado em `docs/strategy/plano-norte.md`, só leitura, fonte de verdade de negócio. |
| 29/11/2026 | O "total de essenciais = 38" do CSV conta **itens de verificação** dos 12 critérios essenciais do Executivo (1.1, 1.2, 3.1, 3.2, 4.1, 4.2, 4.3, 11.5, 11.6, 11.8, 11.9, 11.10), não critérios. O relatório passa a dizer "N itens de verificação essenciais pendentes (de 38)". Corrige um erro da spec original (passo 5.8). |
| 29/11/2026 | O CSV não diz qual item essencial ficou pendente: o relatório não adivinha. |
| 29/11/2026 | Câmaras fora de escopo até o primeiro contrato (ideia futura: o mesmo CSV traz as câmaras, com 26 itens essenciais). |
| 29/11/2026 | Cartilha PNTP: consultar só a página do critério em implementação e citar a página no código ou no teste. |
| 29/11/2026 | Formato do `--lote`: CSV com `ibge` e `url` opcional (spec M1, seção 2). |

## Plano (ordem aprovada em 29/11/2026)

Primeiro os erros que já apareceram em relatórios reais, depois os possíveis. Cada subpasso: teste com fixture real que falha antes e passa depois; commit e push com este arquivo atualizado.

1. ~~**5.8** "N itens de verificação essenciais pendentes (de 38)" no relatório, na spec e no ARCHITECTURE.md.~~ Feito.
2. ~~**5.10** Anexo do RREO pelo título do demonstrativo.~~ Feito. O erro real estava em **Jitaúna** (não em Piatã, que já reconhecia todos os anexos pelo OCR): o Contabilis escreve "Anexo I", "Anexo VI", "ANEXO VIII" em romanos, e só os anexos 4 e 14 eram achados. Agora: romanos no cabeçalho e, como reserva, o título do demonstrativo no topo da página (caso real: OCR leu "Anexo III" como "Anexo Il!").
3. ~~**5.9**~~ Feito no código ("atende" só com fonte no domínio do município ou de fornecedor; renúncia não conta como receitas; uma evidência por categoria e item numa só seção, com prioridade problema > prova > incerteza; atalho quebrado com página válida vira item `atalho:`). Os 5 relatórios foram regerados em Markdown e PDF. Texto original: "Atende" só com página do município ou de fornecedor reconhecido, e só da categoria certa; cada item uma única vez no relatório. Erros reais: e-SIC de Souto Soares aceito com a página genérica do gov.br; "receitas" de Ibitiara aceito com a página de renúncia de receita. **Ao fim: parar e mostrar os 5 relatórios regerados.**
4. ~~**5.11**~~ Feito. LOA de Jitaúna: "não atende" falso. A coluna de ano mostra 2025 (ano da lei) e a descrição diz "para o exercício financeiro de 2026". Agora vale também a frase explícita "exercício (financeiro) de AAAA" nas outras células da linha do instrumento (nunca uma data solta).
5. ~~**5.12**~~ Feito. Rótulo trocado no RREO de Souto Soares ("RREO - 4º QUADRIMESTRE -2026", 22/09/2026, na listagem do RREO): hoje vira "4º bimestre de 2026 não está na listagem" (não atende falso). Passa a "não verificado", citando o item. Puxado do 5.5.
6. ~~**5.7**~~ Feito. RGF semestral: "semestre" passa a ser período reconhecido; o regime do RGF é o do período mais recente da listagem; na série histórica, um ano conta como completo em qualquer dos dois regimes (troca de quadrimestral para semestral). Sem caso real nos pilotos: teste com listagem sintética no layout real da IPM. Texto original: RGF semestral (municípios até 50 mil habitantes podem publicar por semestre; Cartilha p. 147).
7. ~~**5.6**~~ Feito. Paginação por link comum: as listagens de RREO/RGF leem as páginas numeradas (até 10 extras) pelo coletor; se uma não abrir, "não atende"/"parcial" viram "não verificado". Souto Soares, 2023: de 2/6 para 5/6 (o 4º bimestre está escrito "4º MIMESTRE -2023", fica para o 5.5). Fixture real da página 2 obtida pelo coletor (DOM renderizado: a página crua do servidor não fecha as linhas com </tr>). Texto original: Paginação por link comum (IPM `?inicio=&final=`, `/rreop/2`): evita "parcial" falso na série histórica.
8. ~~**5.5**~~ Feito. Limite de 10 min por cidade (ao estourar, o navegador e o OCR são fechados e o relatório sai com "coleta do portal não concluída", sem acusação). Listagem em cartões (Ibitiara: cada "Data da Publicação" ligada ao período do próprio cartão). Período por extenso ("SEGUNDO QUADRIMESTRE") e "QUADIMESTRE". Rótulo ambíguo ("4º MIMESTRE", a uma letra de bimestre e de semestre) não é adivinhado: vira "indefinido" e, se puder completar o ano ou o período exigido, o resultado é "não verificado". Dois testes antigos que exigiam conclusões falsas agora provam que lacunas reais continuam apontadas.
9. **Fechamento:** rodar os 5 pilotos e conferir contra `docs/research/achados-piloto.md`.

## Conferência das correções anteriores (29/11/2026)

| Correção | Situação |
| --- | --- |
| Anexo do RREO pelo título do demonstrativo | **Não feita**: só o cabeçalho "RREO - Anexo N" (`anexos-rreo.ts`). Vai para o 5.10. |
| "Ok" só com página do município ou de fornecedor reconhecido | **Não feita**: dois "atende" errados nos relatórios reais. Vai para o 5.9. |
| Cada item em uma única seção do relatório | **Feita** entre seções; dentro de "não verificados" o mesmo item ainda pode aparecer duas vezes (`pagina:ouvidoria` em Souto Soares). Entra no 5.9. |

## Para conferir na parada do 5.9

- **Aiquara, RREO (29/11/2026):** a listagem padrão do portal apresentou 8 linhas (2025 e 2026) e nenhuma paginação visível. As tentativas pelo filtro de ano (2026, 2024 e 2023) retornaram as mesmas linhas. O [SICONFI](https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?an_exercicio=2026&nr_periodo=4&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%2001&id_ente=2900603) retornou dados do Anexo 1 do 4º bimestre de 2026 para a Prefeitura de Aiquara. A localização no portal municipal e a série de 2023 e 2024 permanecem sem verificação conclusiva. O relatório gerado ainda traz o apontamento automático e deve ficar em revisão antes de qualquer envio.

## Revisão dos 5 relatórios regerados (29/11/2026)

| Cidade | Achado no relatório | Conferência |
| --- | --- | --- |
| Souto Soares | LDO 2026 ausente da listagem | Certo (reproduz o achado manual e o 11.9 reprovado no PNTP). |
| Souto Soares | RREO: 4º bim. 2026 não está na listagem | **Errado**: está, com rótulo "4º QUADRIMESTRE". Corrigido no 5.12 (vira "não verificado", citando o item). |
| Souto Soares | RGF: 2º quadr. 2026 não está na listagem | Mantido. A listagem do RGF não tem o 2º quadrimestre de 2026, e o item trocado da listagem do RREO tem o número 4 (é o RREO do 4º bimestre, não um RGF). A prefeitura publica o RGF por quadrimestre (tem o 1º de 2026), então o RGF semestral do 5.7 não se aplica a ela. |
| Jitaúna | LOA 2026 ausente | **Errado**: corrigido no 5.11. |
| Aiquara | PPA vigente ausente | Certo: a listagem só tem "PPA 2022 - 2025 EM EXECUÇÃO". O PNTP aprovou o 11.8, então o avaliador pode ter achado o PPA em outro lugar; o trecho já diz que outros canais não foram verificados. |
| Aiquara | RREO: 4º bim. 2026 não está na listagem | Em revisão (ver acima). |
| Ibitiara | LDO e LOA com link quebrado (404) | Certo (rota /erro/404 do próprio site). |
| Piatã | Nenhum achado confirmado | Coerente com o caso: o problema do 11.6 é o conteúdo do PDF, que fica "não verificado" enquanto a lista de anexos for rascunho. |

## Fechamento do passo 5 (29/11/2026)

Rodada dos 5 pilotos com o código atual (cache; coleta de 1 a 11 s por cidade; Piatã sem cache de páginas e PDFs: 194 s).

| Cidade | Achados principais do relatório | Achado manual (achados-piloto.md) |
| --- | --- | --- |
| Piatã | Nenhum problema confirmado; RREO em dia e série completa; anexos "não verificado" (lista de anexos em rascunho) | 11.6 RREO: o problema é o conteúdo do PDF do Diário. Reproduzido só como "não verificado" enquanto `rules/lrf/rreo-anexos.yaml` não for validado. |
| Jitaúna | Nenhum problema confirmado; LOA 2026 corrigida (5.11) | 11.6 RREO: idem Piatã. |
| Ibitiara | LDO e LOA com link quebrado (404); série do RREO "não verificado" porque a paginação do portal leva a /erro/404 | 3.1, 4.1-4.3 (receitas/despesas da Fator): fora do alcance do M1 hoje. |
| Souto Soares | LDO 2026 ausente; RGF 2º quadr. 2026 ausente; atalho "Patrimônio Municipal" quebrado | LDO 2026 ausente: **reproduzido**. |
| Aiquara | PPA vigente ausente da listagem; RREO 4º bim. 2026 ausente da listagem (em revisão: está no SICONFI) | 3.1 receitas: fora do alcance do M1 hoje. |

Correção feita no fechamento: um link de paginação que cai em 404 suave (Ibitiara, `/rreop/2` → `/erro/404`) era lido como página vazia e gerava "parcial" falso na série histórica; agora a conclusão fica "não verificado", com o motivo.

Lacunas de cobertura (não geram acusação, só "não verificado"): RGF das listagens SAI (Piatã, Jitaúna, Aiquara) sem período reconhecido; receitas e despesas (Fator Sistemas); anexos do RREO enquanto a lista não for validada contra o MDF da STN.

## Pendências conhecidas (fora da ordem acima)

- `capturas/` (capturas de tela) previsto na spec e ainda não implementado.
- Horários das evidências em UTC; o rodapé usa a data de Brasília.
