# Demonstração do Portal Municipal — M2a

**Duração prevista: 5 minutos.** Os dois órgãos, as notícias e os serviços são fictícios. A versão gravada funciona sem áudio e inclui legendas.

## Preparar o ambiente

1. Suba o PostgreSQL com `docker compose -f infra/docker-compose.yml up -d postgres`.
2. Na raiz, rode `pnpm --filter api db:prepare`, `pnpm --filter api db:seed:demo` e `pnpm dev`.
3. Abra o [portal](http://demo.localhost:3000/), o [segundo órgão](http://isolamento.localhost:3000/) e o painel duas vezes: uma janela normal e outra anônima (http://127.0.0.1:5173/). As contas locais ficam em `apps/api/.local/m2a-demo-papeis.txt`: entre com a conta de **edição** na janela normal e com a de **publicação** na anônima. Quem envia para revisão não pode publicar, por isso a demonstração usa duas pessoas.
4. Deixe a home e o segundo órgão em abas separadas.

## Roteiro

| Tempo | Ação na tela | O que mostrar |
| --- | --- | --- |
| 0:00–0:50 | Na home, digite `iptu` na busca. Depois abra a Carta de Serviços e **2ª via do IPTU**. | A busca leva aos serviços. A Carta reúne requisitos, etapas, prazo, canal de atendimento e custo (Cartilha PNTP, 14.3, p. 183). O caminho da página aparece no topo (13.2, p. 177). |
| 0:50–1:30 | Use Tab para revelar os atalhos. Abra **Acessibilidade**, ligue o alto contraste e aumente o texto. Abra o VLibras. | Símbolo em destaque (13.1, p. 176), alto contraste (13.3, p. 178), redimensionamento (13.4, p. 179) e o VLibras pelo teclado. |
| 1:30–2:30 | Janela de edição: no Início, **Nova notícia**. Escreva título e parágrafo fictícios, salve e **Enviar para revisão**. | Etapas Rascunho → Em revisão → No site. A conta de edição não vê "Publicar" e fica com "Aguardando publicador". |
| 2:30–3:30 | Janela de publicação: a notícia está em **Aguardando revisão** no Início. Clique em **Revisar e publicar**, depois em **Publicar no site**, e confirme. Atualize a home. | O painel pede confirmação antes de publicar. A notícia aparece na home em cerca de 3 s. |
| 3:30–4:15 | Na notícia, abra **Versões** e, com a conta de administração, **Auditoria**. Consulte a home do segundo órgão. | A publicação fica registrada. O segundo domínio mantém notícias e identidade próprias. |
| 4:15–5:00 | Janela de publicação: **Tirar do site** e confirme. Atualize a home. Abra **Ajuda desta tela**. | A notícia sai do portal e o histórico fica no painel. A ajuda explica cada etapa. |

Percursos conferidos automaticamente em 01/12/2026 com as contas de edição e publicação: criar, enviar, publicar e tirar do site. A notícia chegou à home 3,1 s após a confirmação. O registro fica em `out/m2a-fechamento/resultado-verificacao.json`, e as capturas em `out/m2a-fechamento/capturas/`.

A gravação de 59 segundos em `out/2.8-validacao/` é anterior à V8 e precisa ser refeita com este roteiro.
