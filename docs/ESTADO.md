# Estado do projeto

> Atualize ao fim de cada passo. Última atualização: 29/11/2026.

## Onde estamos

- **Marco:** M1 (diagnóstico de venda).
- **Feito e no GitHub:** passos 1 a 5.4 e o passo 6 (relatório em PDF e modo `--lote`), reconstruído depois da perda do notebook.
- **Passo atual:** correções do passo 5, na ordem aprovada 5.8 → 5.10 → 5.9 → 5.7 → 5.6 → 5.5 → fechamento.
- **Concluídos:** 5.8, 5.10, 5.9 (código e nova geração dos 5 relatórios dos pilotos).
- **Próximo:** 5.7 (RGF semestral), após a apresentação dos relatórios dos 5 pilotos.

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
4. **5.7** RGF semestral (municípios até 50 mil habitantes podem publicar por semestre; Cartilha p. 147).
5. **5.6** Paginação por link comum (IPM `?inicio=&final=`, `/rreop/2`): evita "parcial" falso na série histórica.
6. **5.5** Limite de 10 min por cidade (estourou → "não verificado"); depois listagem em cartões (Ibitiara), período por extenso ("SEGUNDO QUADRIMESTRE") e erro de digitação ("QUADIMESTRE"), rótulo trocado ("RREO - 4º QUADRIMESTRE") como "não verificado" em vez de ausência. Piatã não travou: a coleta terminou, mas demorou muito mais que os ~2 min medidos antes; medir onde vai o tempo.
7. **Fechamento:** rodar os 5 pilotos e conferir contra `docs/research/achados-piloto.md`.

## Conferência das correções anteriores (29/11/2026)

| Correção | Situação |
| --- | --- |
| Anexo do RREO pelo título do demonstrativo | **Não feita**: só o cabeçalho "RREO - Anexo N" (`anexos-rreo.ts`). Vai para o 5.10. |
| "Ok" só com página do município ou de fornecedor reconhecido | **Não feita**: dois "atende" errados nos relatórios reais. Vai para o 5.9. |
| Cada item em uma única seção do relatório | **Feita** entre seções; dentro de "não verificados" o mesmo item ainda pode aparecer duas vezes (`pagina:ouvidoria` em Souto Soares). Entra no 5.9. |

## Para conferir na parada do 5.9

- **Aiquara, RREO (29/11/2026):** a listagem padrão do portal apresentou 8 linhas (2025 e 2026) e nenhuma paginação visível. As tentativas pelo filtro de ano (2026, 2024 e 2023) retornaram as mesmas linhas. O [SICONFI](https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?an_exercicio=2026&nr_periodo=4&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%2001&id_ente=2900603) retornou dados do Anexo 1 do 4º bimestre de 2026 para a Prefeitura de Aiquara. A localização no portal municipal e a série de 2023 e 2024 permanecem sem verificação conclusiva. O relatório gerado ainda traz o apontamento automático e deve ficar em revisão antes de qualquer envio.

## Pendências conhecidas (fora da ordem acima)

- `capturas/` (capturas de tela) previsto na spec e ainda não implementado.
- Horários das evidências em UTC; o rodapé usa a data de Brasília.
