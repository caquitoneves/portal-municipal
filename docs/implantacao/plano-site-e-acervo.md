# Fechamento do site e estudo do acervo

## Ordem de trabalho

1. **Fechar a demonstração do M2a.** Fazer a checagem manual com NVDA do painel de acessibilidade e do VLibras. Medir no build de produção uma página institucional, além de conferir os percursos do cidadão e a publicação com as contas de edição e publicação. Atualizar o checklist do M2a com o que foi observado.
2. **Preparar a demonstração orientada ao PNTP.** Para cada recurso, registrar a referência da Cartilha, a evidência visível e o que depende do conteúdo ou de sistemas da prefeitura.
3. **[Estacionado até haver cliente]** **Ensaiar a migração local.** Usar conteúdo fictício com a estrutura de um acervo antigo. O primeiro ensaio deve produzir um relatório de conversão, um mapa de URLs e uma amostra revisável.
4. **[Estacionado até haver cliente]** **Definir a primeira ampliação do site.** Priorizar arquivo de notícias pesquisável por período e categoria, caso o volume do ensaio mostre dificuldade de encontrar publicações antigas. Decidir sobre anexos e imagens no corpo a partir dos formatos que ficam pendentes na conversão.

**Decisão do fundador (01/12/2026):** só os itens 1 e 2 seguem agora. Os itens 3 e 4 e o estudo de migração abaixo ficam estacionados até haver cliente, porque até o fim de janeiro de 2027 só entra código que sirva ao funil do Plano Norte (diagnóstico → e-mail → resposta → proposta). O M2b começa quando houver um cliente. Uma mudança na arquitetura exige uma decisão registrada.

## O que mostrar na demonstração do PNTP

| O que a prefeitura precisa | O que mostrar | Limite da evidência |
| --- | --- | --- |
| Um portal navegável | Busca, navegação, mapa do site e caminho das páginas | Os exemplos demonstram o funcionamento. A evidência de uma avaliação depende do que está publicado no órgão real. |
| Acessibilidade | Símbolo de acessibilidade, contraste, redimensionamento e navegação por teclado. Registrar o teste com NVDA e VLibras. | Referências do critério 13, conforme o checklist do M2a. |
| Orientação ao cidadão | Carta de Serviços com requisitos, etapas, prazo, canal e custo. Estrutura com responsável, endereço, horário e contato. | O site oferece os campos e a navegação. A prefeitura preenche e mantém as informações. |
| Acesso aos sistemas institucionais | Links de Transparência, e-SIC, Ouvidoria, Diário e Legislação, quando configurados | O link demonstra um caminho de acesso. A cobertura e a atualidade dos dados devem ser verificadas no destino. |

Evidência para a demonstração deve trazer URL, tela esperada e o percurso para reproduzir. A matriz descreve o que o produto entrega e o que depende da prefeitura. Os códigos dos demais critérios entram após conferência na Cartilha aplicável.

**Matriz completa, com a página da Cartilha de cada critério:** [matriz-pntp-m2a.md](../demo/matriz-pntp-m2a.md) (01/12/2026).

## Estudo da migração de notícias (estacionado até haver cliente)

| Origem | Primeira opção | O que conferir |
| --- | --- | --- |
| WordPress | Exportação WXR e cópia das mídias | O XML traz conteúdo e referências. Os próprios arquivos de mídia precisam ser fornecidos separadamente. |
| CMS de fornecedor | Exportação oficial em formato estruturado e pacote dos arquivos | Confirmar se inclui identificadores, URLs públicas, datas, categorias, capas e anexos. |
| Site com apenas páginas públicas | Inventário via sitemap e amostra de páginas, com autorização e revisão do conteúdo a reaproveitar | Registrar lacunas de cobertura. Conferir arquivos ausentes, paginação, datas e conteúdo sem equivalente no editor. |

A simulação deve inventariar endereço e identificador de origem, título, data original, categoria, corpo, capa e texto alternativo, anexos e links internos. O relatório classifica cada item como **pronto para revisão**, **precisa de ajuste** ou **não convertido**, com motivo e URL de origem. A conversão usa conteúdo em blocos e aponta galerias, imagens no corpo, PDFs e embeds que o formato atual não consiga representar.

O **Importador de Acervo foi adiado para o primeiro cliente**, com 3–5 dias reservados ao acervo real. O schema já guarda `original_published_at` como data editorial original opcional e `published_at` como publicação no Portal Municipal. A home usa a data original quando existe. O pipeline de importação começa após a conferência do formato de origem e a aprovação da spec.

No ensaio, cada notícia fica em rascunho até revisão. Rodar a mesma amostra duas vezes deve manter um registro por identificador de origem, no órgão correto. O teste inclui URL já ocupada, foto ausente, arquivo inválido e link interno legado. O mapa identifica o destino de cada URL, guarda exceções e pode alimentar redirecionamentos permanentes na implantação.

### Resultado esperado do primeiro ensaio

- Inventário com contagem por situação.
- Amostra do acervo com datas, capas, links e pendências de conversão.
- Mapa de URLs antigas e novas.
- Lista curta de mudanças necessárias antes de uma migração real.

## Referências

- [Briefing da implantação](briefing.md)
- [Checklist de acessibilidade do M2a](../demo/checklist-acessibilidade-m2a.md)
- [Formato de exportação do WordPress](https://developer.wordpress.org/cli/commands/export/)
- [Mapeamento e redirecionamento de URLs, Google Search Central](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
