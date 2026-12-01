# Checklist de acessibilidade do M2a

Ambiente: Windows, Chromium e NVDA 2026.3.1 portátil em português do Brasil. Os dados são fictícios. As verificações registram o que foi observado nos fluxos da demonstração.

## Verificado na V8 (01/12/2026)

Verificação automatizada no Chromium, pela árvore de acessibilidade: nome, papel e estado de cada controle, que é o que o NVDA anuncia. A escuta com o NVDA está na seção seguinte.

| Verificação | Referência | Evidência |
| --- | --- | --- |
| Primeiros Tabs da home: atalhos e barra de acesso à informação | eMAG, atalhos 1 a 4. WCAG 2.2, 2.4.1 e 2.4.3 | A ordem foi Ir para o conteúdo → Ir para o menu → Ir para a busca → Ir para o rodapé → Transparência → Acesso à Informação. |
| Abrir o painel de acessibilidade com Enter | Cartilha PNTP 2026, 13.1 (p. 176). WCAG 2.2, 2.1.1 e 4.1.2 | Diálogo "Acessibilidade" com título de nível 2, botão "Fechar o painel de acessibilidade", grupo "Tamanho do texto" (Diminuir texto, Tamanho padrão do texto, Aumentar texto), "Alto contraste", "Abrir VLibras", região de status, atalhos com link "Ver todos os atalhos" e "Restaurar o padrão". O foco entra no diálogo. |
| Alto contraste pelo teclado | Cartilha, 13.3 (p. 178). WCAG 2.2, 4.1.2 | O botão é um alternador: `aria-pressed` passa de `false` para `true`. |
| Esc fecha o diálogo | WCAG 2.2, 2.4.3 | Fecha e devolve o foco ao botão Acessibilidade. |
| VLibras pelo diálogo, com teclado e rede lenta (380 ms de latência, 880 kbit/s) | WCAG 2.2, 2.1.1 | A janela do VLibras apareceu 2,6 s depois do Enter. O foco volta ao botão Acessibilidade. O Tab seguinte chega aos controles da janela: "Menu de opções", "Expandir" e "Fechar", em português. Captura em `out/m2a-fechamento/capturas/vlibras-rede-lenta.png`. |
| Caminho da página | Cartilha, 13.2 (p. 177) | Na Carta de Serviços, o caminho é "Início › Carta de Serviços › 2ª via do IPTU". |
| axe na home, notícia, busca e painel, normal e em alto contraste | WCAG 2.2 AA | Zero violações nos cenários verificados em 30/11 e 01/12/2026. |

**Ponto de atenção:** depois de "Abrir VLibras", o foco não vai para a janela do VLibras. Ele volta ao botão Acessibilidade, e a janela fica a um Tab de distância. Como o widget é do Governo Federal e fica num shadow DOM, mover o foco para dentro dele dependeria do código de terceiro. Confirmar na escuta com o NVDA se o anúncio deixa claro que a janela abriu. Se não deixar, avaliar uma mensagem na região de status ("Janela do VLibras aberta. Use Tab para chegar aos controles."), que é código nosso.

## Escuta com o NVDA (pendente, feita pelo fundador)

Leva cerca de 30 minutos. Abra a home em `http://localhost:3000/` no Chrome, com o NVDA ligado em modo de navegação.

| Passo | O que fazer | O que deve ser anunciado | Observado |
| --- | --- | --- | --- |
| 1 | Carregar a home | Título da página com o nome da prefeitura | |
| 2 | Tab uma vez | "Ir para o conteúdo, link" | |
| 3 | Tab até o botão flutuante e Enter | "Acessibilidade, diálogo", seguido do primeiro controle | |
| 4 | Tab até "Alto contraste" e Enter | "Alto contraste, botão alternar, pressionado" (ou equivalente) | |
| 5 | Enter de novo | "não pressionado" | |
| 6 | Tab até "Aumentar texto" e Enter duas vezes | Nome do botão; o texto da página cresce | |
| 7 | Esc | Volta a "Acessibilidade, botão" | |
| 8 | Abrir o diálogo, Tab até "Abrir VLibras" e Enter | Confirmar se algo indica que a janela abriu | |
| 9 | Tab | "Menu de opções, botão", já dentro da janela do VLibras | |
| 10 | Tab até "Fechar" e Enter | A janela fecha; anotar para onde vai o foco | |
| 11 | No navegador, zoom em 200% | Menu, busca, diálogo e notícia legíveis, sem rolagem horizontal | |
| 12 | No painel (`http://127.0.0.1:5173/`), entrar com a conta de edição | Título "Início" e a tabela de rascunhos com cabeçalhos lidos por coluna | |

Anote em "Observado" o que o NVDA falou de fato. Qualquer diferença do esperado vira um item de correção.

## Histórico

Verificações da 2.8 (antes da V8), com relatórios e anúncios filtrados do NVDA em `out/2.8-validacao/`:

- atalhos e foco no rodapé confirmados;
- diálogo operável por teclado;
- VLibras aberto com 380 ms de latência;
- o log do NVDA confirmou o nome da prefeitura, o atalho de conteúdo e o título da home;
- os anúncios do diálogo não apareceram no log automatizado, e por isso a escuta acima continua pendente.
