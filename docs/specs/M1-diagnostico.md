# M1 — Diagnóstico de venda (especificação)

> Status: aprovada para início · 29/11/2026 · revisão 29/11/2026 (remove "seria selo", anexo do RREO ausente passa a "parcial", comparáveis por código IBGE, `--ibge` resolve a URL pelo CSV) · revisão 29/11/2026 (essenciais pendentes contam itens de verificação, não critérios)
> Marco: M1 do `docs/ARCHITECTURE.md` (§12). Nada de M2+ aqui.

## 1. Objetivo

Automatizar o diagnóstico que hoje é feito à mão: dado o portal de uma prefeitura, produzir em poucos minutos um relatório com o resultado oficial do PNTP 2026, o que continua pendente hoje (com evidência) e a comparação com municípios parecidos. O relatório vira o primeiro e-mail ao controlador interno.

## 2. Uso

```bash
pnpm --filter diag dev -- https://www.piata.ba.gov.br --ibge 2924306
pnpm --filter diag dev -- --ibge 2924306            # URL vem do CSV oficial
pnpm --filter diag dev -- --lote alvos.csv          # vários municípios
```

Com `--ibge` sozinho, a URL do portal vem da coluna `site` do CSV oficial, normalizada (ex.: `WWW.PIATA.BA.GOV.BR` vira `https://www.piata.ba.gov.br`). Se a URL for passada explicitamente, ela tem prioridade sobre a do CSV.

Arquivo do `--lote` (mesmo padrão do CSV oficial): cabeçalho obrigatório com a coluna `ibge` e, opcionalmente, `url`; separador `;` (ou `,`); linhas em branco e iniciadas por `#` são ignoradas. URL vazia usa a do CSV oficial. O caminho é relativo à pasta onde o comando foi digitado. As prefeituras rodam uma por vez; um erro numa delas não interrompe as demais, e o resumo final lista o que concluiu, o que teve a coleta incompleta e o que falhou (código de saída 1 se alguma não concluiu).

```csv
ibge;url
2924306;
2930808;https://www.soutosoares.ba.gov.br
```

Flag `--sem-cache`: força uma nova coleta, ignorando o cache em `.cache/` (chaveado por URL, com a data da coleta).

Saída em `out/<cidade>-<ibge>-<aaaa-mm-dd>/`, com o nome da cidade normalizado em minúsculas e sem acentos (ex.: `piata-2924306-2026-11-29`):

- `relatorio.md` — para leitura e para colar no corpo do e-mail;
- `relatorio.html` — o mesmo relatório para abrir no navegador, com os links das capturas;
- `relatorio.pdf` — gerado pela impressão do próprio Playwright (sem serviço Java);
- `evidencias.json` — cada verificação com URL, data/hora, resultado e trecho de prova (o código interno de cada item fica só aqui);
- `resumo.json` — cidade, índice e contagem de cada situação, para o índice dos diagnósticos;
- `capturas/` — captura de tela de cada achado "não atende" e "parcial", citada no relatório (PDF não é capturado; o relatório diz por quê).

`out/index.html` lista todos os diagnósticos (cidade, índice, contagem de cada situação e link) e é regerado a cada diagnóstico. `pnpm diag:ver` serve a pasta `out/` em `http://127.0.0.1:4173/`, só para leitura (GET/HEAD), sem framework.

No relatório, cada item aparece com nome legível e critério do PNTP ("11.9 — LDO do exercício vigente"), a situação por extenso (atende, não atende, parcial, não verificado), datas no horário de Brasília ("29/11/2026, 22:03") e os fornecedores em uma linha ("Fornecedores: Fator Sistemas (transparência), IPM (e-SIC)").

## 3. Etapas

### 3.1 Resultado oficial (sem rede)

- Ler `rules/pntp/resultados/2026.csv` (separador `;`, UTF-8 com BOM). Colunas: `codigo;entidade;uf;municipio;ibge;poder;esfera;indice_2022..2026;nivel_2022..2026;essenciais_2022..2026;site`.
- Filtrar a **prefeitura** (`poder = Executivo`, `entidade` começa com "Prefeitura") pelo `ibge`. Se `--ibge` vier sem URL, resolver a URL pela coluna `site`, normalizada.
- Calcular: índice 2026, nível e **quantidade de itens de verificação essenciais pendentes**, a partir do percentual de essenciais sobre o total configurável (38 em 2026). Teste dedicado: falha se o percentual de essenciais de alguma prefeitura do CSV não corresponder a um número inteiro de itens sobre esse total.
- **Correção (29/11/2026):** a versão original desta spec dizia que o total de 38 era de "critérios essenciais". Estava errado: são 38 **itens de verificação** (disponibilidade, atualidade, série histórica, gravação, filtro) dos **12 critérios essenciais** do Executivo (Cartilha PNTP 2026, Tabela 1, p. 39). Prova no CSV: há prefeituras com mais de 12 essenciais pendentes. O CSV não diz quais itens ficaram pendentes, então o relatório não os lista.
- Histórico 2022–2026 e tendência.

### 3.2 Comparáveis

- Mesmo Território de Identidade (BA), identificado pelo **código IBGE** (não pelo nome do município) a partir de `rules/territorios/ba.json`. Hoje o arquivo tem 2 territórios; completar os 27 é tarefa separada (fonte: SEI-BA). Prefeitura fora dos territórios cadastrados: o relatório diz "comparáveis não disponíveis", nunca aproxima ou inventa.
- Listar os comparáveis com índice e selo, a média do território e quem ganhou selo com índice menor (o argumento mais forte encontrado em campo).

### 3.3 Verificações no portal (Playwright)

Para cada verificação: resultado `atende | parcial | nao_atende | nao_verificado`, URL, data/hora, trecho de prova.

1. **Site:** abre? HTTPS válido? Tempo de resposta.
2. **Plataforma:** identificar o fornecedor pelo HTML, domínios de assets e chamadas de rede (ex.: `sai2.io.org.br` = SAI; `transparencia.fatorsistemas.com.br` = Fator Sistemas; `ipmbrasil.org.br`; `sgouve.com.br`). Lista em `rules/plataformas.yaml`.
3. **Links do menu de transparência:** quantos respondem com erro (4xx/5xx) ou não abrem.
4. **Páginas-chave** (heurística por texto do link + URL): receitas, despesas, RREO, RGF, LDO, LOA, PPA, e-SIC, ouvidoria, LGPD/encarregado. Para cada uma: existe? data da última atualização mostrada?
5. **LDO/LOA/PPA:** o exercício vigente está listado? (achado real: Souto Soares lista LDO 2022, 2023, 2024 e 2027, mas não a de 2026.)
6. **RREO e RGF — verificação de conteúdo:**
   - listar os relatórios por ano e bimestre/quadrimestre;
   - atualidade: o último período exigível foi publicado em até 30 dias após o fim do período;
   - série histórica: os 3 anos anteriores completos;
   - **anexos:** baixar o PDF, extrair texto (pdf.js) e detectar "Anexo N"; se o PDF não tiver texto, renderizar as páginas no Chromium do próprio Playwright (sem canvas nativo) e aplicar OCR (tesseract.js, português), guardando o resultado em cache e medindo o tempo; comparar com `rules/lrf/rreo-anexos.yaml`. **Enquanto `rreo-anexos.yaml` não for validado contra o Manual de Demonstrativos Fiscais da STN, anexo ausente resulta em `parcial`, nunca em `nao_atende`;**
   - achado real: em Piatã o RREO do 6º bimestre de 2025 é a edição do Diário Oficial (35 páginas, sem texto pesquisável), não o relatório do sistema contábil — hipótese principal para a reprovação no 11.6.

### 3.4 Adaptadores por plataforma

O HTML de cada fornecedor é diferente. Criar `apps/diag/src/platforms/<nome>.ts` com uma interface comum (`listRreo()`, `listLdo()`, `findPages()`...) e um adaptador genérico de fallback.

- **SAI:** app Angular; a lista de RREO fica em `transparencia.<municipio>.ba.gov.br/rreo`, paginada; o PDF só é requisitado ao clicar em "Visualizar arquivo" (abre um modal com pdf.js), em `https://sai2.io.org.br/Handler.ashx?f=f&query=<guid>.pdf`. Capturar a URL pelas requisições de rede do Playwright.
- **Fator Sistemas:** consultas em `transparencia.fatorsistemas.com.br/dados/<consulta>.php?id=pm_<municipio>` (ex.: `receita.php`, `diarias.php`). Os dados carregam por script depois da página.

## 4. Relatório

Estrutura do `relatorio.md`:

1. **Resumo em 3 linhas:** "índice X%, acima da faixa do [nível] (Y%); o selo não veio por N itens de verificação essenciais pendentes (de 38)." Sem lista de itens: o CSV oficial não informa quais são, e o relatório não adivinha.
2. **Comparação** com o território (só mostrar se os vizinhos estiverem melhores).
3. **Até 3 achados principais**, cada um com evidência e link.
4. **Lista completa** (seção separada, para enviar só quando o controlador pedir).
5. **Rodapé fixo:** "Conferência automática em [data]. Não é a avaliação oficial do Tribunal de Contas nem do PNTP. Nota estimada, sem promessa de nota ou selo."

Regra: o relatório diz **o quê** (público), nunca **como resolver** (isso é produto pago).

## 5. Critérios de aceite

- [ ] Roda nas 5 prefeituras do piloto e reproduz os achados manuais de `docs/research/achados-piloto.md`.
- [ ] Menos de 10 minutos por prefeitura, com cache.
- [ ] Toda linha do relatório tem fonte e data; nada marcado "atende" sem prova.
- [ ] Testes com fixtures salvos (HTML e PDFs) passam sem rede.
- [ ] `pnpm lint` e `pnpm test` verdes.

## 6. Fora de escopo

Banco de dados, servidor, interface web, login, envio de e-mail, monitor do PNCP (vem depois do M1), qualquer módulo do M2+.

## 7. Ordem sugerida de implementação

1. Monorepo pnpm + `apps/diag` + Vitest + ESLint/Prettier.
2. Leitura do CSV do PNTP + resumo oficial + comparáveis (sem rede) — já gera um relatório útil.
3. Playwright: site, plataforma, links do menu, páginas-chave.
4. LDO/LOA/PPA.
5. RREO/RGF com extração de anexos (texto, depois OCR).
6. Relatório em PDF e modo lote.
