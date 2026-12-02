# Checklist de acessibilidade do M2a

Ambiente: Windows, Chromium e NVDA 2026.3.1 portátil em português do Brasil. Os dados são fictícios. As verificações registram o que foi observado nos fluxos da demonstração.

## Verificado na V8 (01/12/2026)

Verificação automatizada no Chromium, pela árvore de acessibilidade: nome, papel e estado de cada controle, que é o que o NVDA anuncia. A conferência com o Visualizador de fala do NVDA está na seção seguinte.

| Verificação | Referência | Evidência |
| --- | --- | --- |
| Primeiros Tabs da home: atalhos e barra de acesso à informação | eMAG, atalhos 1 a 4. WCAG 2.2, 2.4.1 e 2.4.3 | A ordem foi Ir para o conteúdo → Ir para o menu → Ir para a busca → Ir para o rodapé → Transparência → Acesso à Informação. |
| Abrir o painel de acessibilidade com Enter | Cartilha PNTP 2026, 13.1 (p. 176). WCAG 2.2, 2.1.1 e 4.1.2 | Diálogo "Acessibilidade" com título de nível 2, botão "Fechar o painel de acessibilidade", grupo "Tamanho do texto" (Diminuir texto, Tamanho padrão do texto, Aumentar texto), "Alto contraste", "Abrir VLibras", região de status, atalhos com link "Ver todos os atalhos" e "Restaurar o padrão". O foco entra no diálogo. |
| Alto contraste pelo teclado | Cartilha, 13.3 (p. 178). WCAG 2.2, 4.1.2 | O botão é um alternador: `aria-pressed` passa de `false` para `true`. |
| Esc fecha o diálogo | WCAG 2.2, 2.4.3 | Fecha e devolve o foco ao botão Acessibilidade. |
| VLibras pelo diálogo, com teclado e rede lenta (380 ms de latência, 880 kbit/s) | WCAG 2.2, 2.1.1 e 2.4.3 | A janela do VLibras apareceu 2,6 s depois do Enter. Desde `6f3738d`, o foco entra na janela, no botão "Menu de opções" (0,3 s em rede normal, 2,3 s em rede lenta). Os controles da janela são "Menu de opções", "Expandir" e "Fechar", em português. Captura em `out/m2a-fechamento/capturas/vlibras-rede-lenta.png`. |
| Caminho da página | Cartilha, 13.2 (p. 177) | Na Carta de Serviços, o caminho é "Início › Carta de Serviços › 2ª via do IPTU". |
| axe na home, notícia, busca e painel, normal e em alto contraste | WCAG 2.2 AA | Zero violações nos cenários verificados em 30/11 e 01/12/2026. |

## Conferência com o Visualizador de fala do NVDA

O texto esperado em cada passo foi capturado do próprio NVDA 2026.3.1 portátil, em português, em 01/12/2026. A captura usou o log de fala do NVDA, que registra as mesmas frases do Visualizador de fala, enquanto um navegador automatizado fazia os passos no site e no painel de demonstração. Arquivo bruto em `out/m2a-fechamento/nvda-falas.json`.

**Como preparar (cerca de 20 minutos):**

1. Abra o NVDA e, no menu dele (NVDA+N), vá em **Ferramentas → Visualizador de fala**. Cada frase falada aparece numa linha nova da janela.
2. Deixe a janela do Visualizador ao lado do Chrome. Depois do passo 1, use **Ctrl+A** e **Delete** dentro do Visualizador para limpar a janela antes de cada passo, se quiser comparar só o trecho novo.
3. Use o Chrome com o site em `http://demo.localhost:3000/` e o NVDA em modo de navegação (o padrão em páginas da web).

Pequenas diferenças de pontuação ou de quebra de linha não contam. O que importa é a sequência de palavras. Na captura, o nome do navegador aparece como "Google Chrome for Testing"; no seu, deve ser "Google Chrome".

| Passo | O que fazer | Texto que deve aparecer no Visualizador de fala | Observado |
| --- | --- | --- | --- |
| 1 | Abrir a home | `Prefeitura Municipal de Demonstração: Google Chrome janela`<br>`Prefeitura Municipal de Demonstração`<br>`Atalhos de teclado navegação marco mesma página link Alt+ 1 Ir para o conteúdo`<br>`mesma página link Alt+ 2 Ir para o menu`<br>`link Alt+ 3 Ir para a busca`<br>`mesma página link Alt+ 4 Ir para o rodapé`<br>`bâner marco Acesso à informação navegação marco lista com 6 itens link Transparência`<br>(segue lendo a barra e chega a) `Encontre os serviços da Prefeitura` | |
| 2 | Tab uma vez | `Atalhos de teclado navegação marco Ir para o conteúdo mesma página link Alt+ 1` | |
| 3 | Tab até o botão flutuante de acessibilidade e Enter | Ao chegar: `Acessibilidade botão abre diálogo`<br>Ao abrir: `Acessibilidade diálogo Tamanho do texto` (o NVDA lê o conteúdo do diálogo: `Libras`, `Atalhos de teclado`, `Alt+1 conteúdo, Alt+2 menu, Alt+3 busca, Alt+4 rodapé.`, `Ver todos os atalhos`)<br>`Fechar o painel de acessibilidade botão` | |
| 4 | Tab até "Alto contraste" e Enter | Ao chegar: `Alto contraste botão de alternância não pressionado`<br>Depois do Enter: `pressionado` | |
| 5 | Enter de novo | `não pressionado` | |
| 6 | Tab até "Aumentar texto" e Enter | `Tamanho do texto grupo Aumentar texto botão` (o texto da página cresce; o NVDA não fala o novo tamanho) | |
| 7 | Esc | `Acessibilidade botão abre diálogo` (pode vir antes uma linha com `Ir para o conteúdo`) | |
| 8 | Enter para reabrir, Tab até "Abrir VLibras" e Enter | Ao chegar: `Abrir VLibras botão`<br>Depois do Enter, quando a janela do VLibras abre: `Menu de opções botão` (o foco já está dentro da janela do VLibras) | |
| 9 | Tab | `clicável Expandir botão` | |
| 10 | Tab até "Fechar" e Enter | Ao chegar: `Fechar botão`<br>Depois do Enter: `seção` (ver limitação abaixo) | |
| 11 | Ctrl+mais até 200% de zoom | Nada falado. Confira visualmente: menu, busca, diálogo e notícia legíveis, sem rolagem horizontal. | |
| 12 | No painel (`http://127.0.0.1:5173/`), Tab pelos campos de login | `E-mail edição exigido`<br>`Senha edição protegido exigido`<br>Depois de entrar: `Painel · Portal Municipal documento` | |

Anote em "Observado" o que apareceu de fato. Uma frase diferente da esperada vira um item de correção.

## Limitações e pendências registradas

- **Foco ao abrir o VLibras: resolvido (`6f3738d`).** O widget oficial fica num shadow DOM aberto. O painel espera o primeiro controle da janela e leva o foco para ele (passo 8).
- **Foco ao fechar o VLibras: limitação de terceiro.** Depois do botão "Fechar" da janela do VLibras, o foco cai num elemento do próprio widget que o NVDA anuncia só como `seção`, sem nome. Esse comportamento é do código do Governo Federal.
- **Títulos do painel conferidos.** Cada tela tem um título próprio. O Chromium confirmou Transparência, Radar PNTP, Diário Oficial Eletrônico, e-SIC, Ouvidoria, Licitações e PNCP e Protocolo on-line (WCAG 2.2, 2.4.2).
- **Primeiro uso do VLibras sob demanda.** O Chromium abriu o painel pelo teclado sem baixar o widget. Ao acionar Abrir VLibras em rede lenta (380 ms, 880 kbit/s), o foco chegou a Menu de opções em 6,3 s, incluindo o primeiro carregamento. Evidências em `out/rodada-congelamento/navegador.json`.
- **TalkBack em aparelho físico.** A conferência fica para a publicação do primeiro cliente.

## Histórico

Verificações da 2.8 (antes da V8), com relatórios e anúncios filtrados do NVDA em `out/2.8-validacao/`:

- atalhos e foco no rodapé confirmados;
- diálogo operável por teclado;
- VLibras aberto com 380 ms de latência;
- o log do NVDA confirmou o nome da prefeitura, o atalho de conteúdo e o título da home;
- os anúncios do diálogo não apareceram no log automatizado, e por isso a escuta acima continua pendente.
