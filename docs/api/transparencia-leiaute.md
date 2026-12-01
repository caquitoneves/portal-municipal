# Transparência D1 — leiaute SIGA da demonstração

A amostra cobre a revisão 105 do manual de abril de 2024. No cabeçalho da remessa, o valor do campo versão é **1**. Essa diferença faz parte do teste. A amostra valida o recorte do D1 e usa dados inteiramente fictícios. A compatibilidade com remessas de uma prefeitura exige a versão e uma amostra do exportador dela.

Fonte dos campos e comprimentos. [Manual de arquivos para importação do SIGA, TCM-BA, cópia hospedada por terceiro](https://pt.scribd.com/document/813770612/Layout-Arquivo-Importacao).

## Arquivo e codificação

Os intervalos abaixo são de bytes com início em zero e fim inclusivo. A amostra em [apps/api/test/fixtures/d1-siga-105](../../apps/api/test/fixtures/d1-siga-105/) usa uma codificação de byte único, com os caracteres acentuados na interseção entre ISO-8859-1 e Windows-1252, e termina as linhas com CRLF. O leitor aceita CRLF e LF e mantém os campos como bytes. A codificação de uma remessa real será validada com o exportador antes de decodificar nomes para publicação. Os nomes dos arquivos incluem a competência só para facilitar a leitura da amostra. O tipo de arquivo vem do cabeçalho.

- Cabeçalho de 162 bytes. Tipo `0` em 0, identificador da tabela em 1–15, data de geração em 16–25, hora em 26–33, versão em 34–37, sistema em 38–47, código da gestora em 48–51, nome em 52–151 e sequência em 152–161.
- Detalhe com tipo `1` em 0, comprimento pela tabela e sequência nos 10 últimos bytes.
- Rodapé de 11 bytes. Tipo `9` em 0 e sequência em 1–10. A numeração começa em 1 no cabeçalho e inclui o rodapé.
- Datas dos detalhes em `ddmmaaaa`. Competências em `aaaamm`. Valores em centavos inteiros, sem separador decimal. Preservar os códigos de referência como texto. O número de empenho pode vir com espaços à esquerda.

## Mapeamento da amostra

| Arquivo | Bytes | Campos usados no D1 |
| --- | ---: | --- |
| `PrevRec` | 57 | Exercício 1–4, gestora 5–8, item 9–26, valor 27–42, critério 43–46 |
| `AprevRec` | 64 | Exercício 1–4, gestora 5–8, item 9–26, tipo acréscimo/redução 27, valor 28–43, competência 44–49, critério 50–53 |
| `RecArrec` | 360 | Gestora 1–4, item 5–22, competência 23–28, conta 29–62, valor 63–78, data 79–86, critério 87–90, CO 346–349 |
| `EstorRec` | 368 | Gestora 1–4, item 5–22, competência 23–28, conta 29–62, data de origem 63–70, valor 71–86, data do estorno 87–94, critério 95–98, CO 354–357 |
| `EspRec` | 204 | Gestora 1–4, item 5–22, descrição 23–172, natureza no TCM 173–184, exercício 185–188, fonte 190–193 |
| `EspDesp` | 136 | Gestora 1–4, elemento do gestor 5–12, elemento no TCM 13–20, descrição 21–120, exercício 121–124 |
| `Orgao` | 96 | Exercício 1–4, gestora 5–8, órgão 9–12, descrição 13–62 |
| `UnidOrca` | 99 | Exercício 1–4, gestora 5–8, unidade 9–12, descrição 13–62, órgão 69–72 |
| `Fonte` | 107 | Gestora 1–4, fonte do gestor 9–12, descrição 13–92, exercício 93–96 |
| `Empenho` | 500 | Gestora 1–4, unidade 5–8, empenho 9–18, processo 19–54, exercício 55–58, fonte 64–67, elemento 82–89, valor 90–105, histórico 106–360, data 362–369, credor 386–435, competência 436–441, identificação 442–455, tipo de pessoa 456, órgão 457–460, dispensa 461–476, função 478–479, subfunção 480–483, indicador sujeito à licitação 489 |
| `LiqEmp` | 77 | Unidade 1–4, empenho 5–14, gestora 15–18, data 19–26, valor com sinal 27–42, exercício do empenho 43–46, competência 47–52, órgão 53–56 |
| `PagEmp2` | 142 | Gestora 1–4, unidade 5–8, empenho 9–18, data 19–26, exercício de origem 27–30, valor 31–46, competência de pagamento 110–115, órgão 116–119, indicador de restos a pagar 130 |
| `Licitaca` | 616 | Gestora 1–4, processo 5–40, objeto 147–446, código da modalidade 463–464, edital 483–498, competência 499–504 |

O vínculo de liquidação e pagamento usa gestora, unidade, órgão, exercício de origem e número do empenho. O vínculo com `Licitaca` usa gestora e número do processo. O exemplo usa um único processo identificável na amostra e preserva o código bruto da modalidade. A descrição das modalidades requer o catálogo aplicável. A identificação numérica preenchida com zeros pertence à amostra fictícia.

## Totais de controle

| Recorte | Cálculo | Esperado |
| --- | --- | ---: |
| Previsão de 2025 após alteração | R$ 100.000,00 + R$ 5.000,00 | R$ 105.000,00 |
| Arrecadação líquida em 12/2025 | R$ 85.000,00 − R$ 1.000,00 | R$ 84.000,00 |
| Empenho 42, exercício de origem 2025 | Valor empenhado | R$ 10.000,00 |
| Liquidação líquida em 12/2025 | R$ 8.000,00 − R$ 1.000,00 | R$ 7.000,00 |
| Pagamento em 01/2026 do empenho 42/2025 | Pagamento de restos a pagar | R$ 6.000,00 |

A conferência acumulada desse empenho, em 31/01/2026, resulta em R$ 10.000,00 ≥ R$ 7.000,00 ≥ R$ 6.000,00. A consulta de fluxos por competência deve atribuir o pagamento a 01/2026 e manter o exercício do empenho em 2025. A publicação valida os registros e os totais antes de atualizar as competências declaradas. As revisões anteriores permanecem na trilha. O armazenamento público recebe somente a projeção com o CPF mascarado. A série fictícia completa e os catálogos complementares entram com as telas do D1.
