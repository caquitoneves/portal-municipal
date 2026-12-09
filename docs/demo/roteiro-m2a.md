# Demonstração do Portal Municipal — M2a

**Duração prevista: 5 minutos.** Os dois órgãos, as notícias e os serviços são fictícios. A versão gravada funciona sem áudio e inclui legendas.

## Preparar o ambiente

1. Suba o PostgreSQL com `docker compose -f infra/docker-compose.yml up -d postgres`.
2. Na raiz, com o `pnpm dev` parado, rode `pnpm demo:reset --confirmar` e depois `pnpm dev`. O comando recria o banco local, aplica as migrações, roda o seed (52 itens publicados, série SIGA de 2022 a 2025 e jan/2026) e esvazia o Mailpit. As senhas das contas fictícias não mudam. Sem `--confirmar`, ele só lista os órgãos que seriam apagados.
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
| 4:15–5:00 | Janela de publicação: **Tirar do site** e confirme. Atualize a home. Abra **Central de Ajuda**. | A notícia sai do portal e o histórico fica no painel. A Central de Ajuda reúne o guia do fluxo editorial. |

Percursos conferidos automaticamente em 01/12/2026 com as contas de edição e publicação: criar, enviar, publicar e tirar do site. A notícia chegou à home 3,1 s após a confirmação. O registro fica em `out/m2a-fechamento/resultado-verificacao.json`, e as capturas em `out/m2a-fechamento/capturas/`.

A gravação de 59 segundos em `out/2.8-validacao/` é anterior à V8 e precisa ser refeita com este roteiro.

## Percurso Transparência + Radar PNTP

**Público:** Controle Interno e equipe responsável pela transparência. **Duração:** 5–7 minutos. Use a Prefeitura Municipal de Demonstração e contas separadas de Administração, Edição e Publicação. O roteiro editorial acima pode ser apresentado separadamente.

| Etapa | O que mostrar | Como conferir |
| --- | --- | --- |
| 1. Identificar a pendência | No painel de Administração, abra o Radar e execute **Verificar e salvar relatório mensal**. Mostre o item automático de atualidade da receita ou da despesa, a competência mais recente e o passo de correção sugerido. | Antes da apresentação, confirme que existe ao menos um item de atualidade pendente. A comparação usa a nota estimada interna do recorte. |
| 2. Conferir a remessa | Com a conta de Edição, abra **Transparência**, clique em **Nova carga**, carregue os arquivos SIGA da amostra, declare a unidade e a competência e clique em **Conferir carga**. | Confira na prévia as competências e os totais previstos, arrecadados, empenhados e liquidados. |
| 3. Publicar | Com a conta de Publicação, abra a prévia da carga, revise os totais e confirme **Publicar no site**. | Aguarde **Carga publicada**. A carga pertence ao órgão em uso e a publicação integra a trilha de auditoria. |
| 4. Conferir como cidadão | No portal público, abra Receitas e Despesas, filtre pelo exercício e mês da carga e baixe CSV e JSON. | Mostre o rótulo de dados fictícios e confira a competência e os valores sem usar uma sessão administrativa. |
| 5. Verificar de novo | Volte ao Radar, execute a verificação e abra os mesmos itens. | Confira a competência da carga, o estado atualizado e a variação na nota estimada interna. O resultado oficial do ciclo PNTP exibido como referência continua igual. |

Este percurso demonstra **atualidade** nos critérios 3.1 e 4.1 e a exportação do recorte. Para falar de **série histórica**, abra também exercícios anteriores já publicados e mostre qual período está efetivamente coberto. Uma remessa atual não comprova a série completa. Consulte a [matriz de evidências](matriz-pntp-m2a.md).

**Antes de repetir:** rode `pnpm demo:reset --confirmar` (com o `pnpm dev` parado). Depois do reset, a última competência publicada é 01/2026 e os dois itens de atualidade abrem pendentes. Em 09/12/2026, logo após o reset, o Radar abriu com nota estimada de 33,3% e cobertura de 120 de 240: SIC, Ouvidoria, Diário, Licitações e RREO/RGF começam sem evidência, porque o reset apaga os registros deixados pelas validações.

**Ensaio de 03/12/2026.** Unidade fictícia 9001, competência 11/2026. A prévia mostrou R$ 105 mil previstos, R$ 84 mil arrecadados, R$ 10 mil empenhados e R$ 7 mil liquidados. A conta de Publicação efetivou a carga. Receitas e Despesas ficaram disponíveis no portal, com CSV e JSON conferidos no mesmo recorte. Após nova verificação, as duas pendências de atualidade passaram para **Atendido no recorte**. A estimativa interna do Radar passou de 69,2% para 100% (+30,8 pontos percentuais), num banco que ainda tinha registros de SIC, Ouvidoria, Diário e Licitações deixados pelas validações. A competência ficou publicada no órgão fictício usado no ensaio.

Amostra reutilizável, verificações e capturas ficam em `out/d1-d6-ensaio-2026-12-03/`. Para usar a amostra, extraia `remessa-siga-ficticia-2026-11.zip` e selecione os 12 arquivos TXT na tela de carga.
