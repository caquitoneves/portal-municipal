# Checklist de acessibilidade do M2a

Ambiente: Windows, Chromium e NVDA 2026.3.1 portátil em português do Brasil. Os dados são fictícios. As verificações registram o que foi observado nos fluxos da demonstração.

| Verificação | Referência | Evidência |
| --- | --- | --- |
| Navegar a partir do primeiro Tab pelos quatro atalhos e levar o foco ao rodapé com Enter | eMAG, atalhos 1 a 4. WCAG 2.2, 2.4.1 e 2.4.3 | Chromium confirmou a ordem dos quatro atalhos e que o rodapé recebe foco. |
| Operar o diálogo com teclado e devolver o foco ao botão ao fechar com Esc | WCAG 2.2, 2.1.1, 2.4.3 e 2.4.7 | Confirmado em Chromium. |
| Acionar alto contraste e aumentar o texto via teclado | WCAG 2.2, 1.4.3 e 1.4.4 | Controles aplicaram alto contraste e o ajuste de 115%. A checagem manual de zoom a 200% fica junto da revisão com leitor de tela. |
| Acionar o VLibras pelo diálogo com teclado em rede lenta | WCAG 2.2, 2.1.1 | Chromium abriu o widget oficial com 380 ms de latência e 880 kbit/s de download. |
| Verificar anúncios de página, títulos e atalhos no NVDA | WCAG 2.2, 1.3.1, 2.4.2 e 2.4.6 | O log do NVDA confirmou o nome da prefeitura, o atalho Ir para o conteúdo e o título Encontre serviços da prefeitura. |
| Conferir anúncios do diálogo, estado de alto contraste e uso do VLibras com NVDA | WCAG 2.2, 2.1.1 e 4.1.2 | Pendente de confirmação na sessão interativa. O teste automatizado abriu o widget, e o log do NVDA não registrou esses anúncios. |
| Executar axe na home, em notícia, em página institucional, no painel e na central de ajuda | WCAG 2.2 AA | Zero violações nos cenários verificados. |

Para repetir a confirmação manual pendente, use Tab até **Acessibilidade**, Enter para abrir, Tab até **Alto contraste** e Enter para alternar. Confira se o nome e o estado do botão são anunciados. Avance até **Abrir VLibras**, acione com Enter e confira se o NVDA anuncia o controle do widget com o foco dentro dele. Saia do widget e volte ao conteúdo. No navegador, amplie a página a 200% e confira menu, busca, diálogo e corpo da notícia. Repita a leitura de título, pesquisa e formulário no painel.

Relatórios, captura e anúncios filtrados do NVDA ficam em `out/2.8-validacao/`.
