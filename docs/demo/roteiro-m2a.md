# Demonstração do Portal Municipal — M2a

**Duração prevista: 5 minutos.** Os dois órgãos, as notícias e os serviços são fictícios. A versão gravada funciona sem áudio e inclui legendas.

## Preparar o ambiente

1. Suba o PostgreSQL com `docker compose -f infra/docker-compose.yml up -d postgres`.
2. Na raiz, rode `pnpm --filter api db:prepare`, `pnpm --filter api db:seed:demo` e `pnpm dev`.
3. Abra o [portal](http://localhost:3000/), o [painel](http://127.0.0.1:5173/) e o [segundo órgão](http://isolamento.localhost:3000/). A credencial local do painel foi gerada em `apps/api/.local/m2a-demo.txt`. Entre no painel antes de compartilhar a tela.
4. No painel, selecione **Prefeitura Municipal de Demonstração**. Deixe a home e o segundo órgão em abas separadas.

## Roteiro

| Tempo | Ação na tela | O que mostrar |
| --- | --- | --- |
| 0:00–0:55 | Abra a home, navegue até a Carta de Serviços e abra **2ª via do IPTU**. Volte e busque por `iptu`. | A busca encontra páginas e notícias. A Carta reúne requisitos, etapas, prazo, canal e custo. |
| 0:55–1:35 | Use Tab para revelar os atalhos. Abra **Acessibilidade**, ligue o contraste e aumente o texto. Abra o VLibras. | Demonstrar que os controles têm foco visível e que o site continua navegável com o widget. |
| 1:35–3:10 | No painel, abra **Notícias** e use **Criar notícia**. Digite um título fictício e um parágrafo. Salve o rascunho e envie para revisão. Publique e abra a home em uma nova requisição. | A edição tem etapas distintas. A notícia aparece na home após a fila revalidar o conteúdo do órgão. |
| 3:10–4:00 | Abra **Auditoria** no painel. Em seguida, consulte a home do segundo órgão. | A publicação gera um evento. O segundo domínio mantém notícias e identidade próprias. |
| 4:00–5:00 | Retire do ar a notícia criada, atualize a home e abra **Ajuda desta tela** no painel. | A notícia sai do portal. O histórico fica disponível no painel, e a ajuda explica cada etapa da publicação. |

A versão gravada, de 59 segundos, resume esse roteiro. A gravação e os relatórios locais ficam em `out/2.8-validacao/`.
