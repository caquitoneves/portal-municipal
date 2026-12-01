# Monitor interno do PNCP

Escopo mínimo de até uma semana, conforme ARCHITECTURE §6.11. Painel local e CLI independentes do M1, para uso exclusivo da Mencer.

## Consulta e saída

- Consultar a API oficial de publicações do PNCP por UF ou no Brasil todo, por datas e modalidades. A busca nacional omite a UF na API e tem histórico próprio. Padrão: Bahia, pregões e dispensas eletrônicas (6 e 8), hoje e ontem no fuso America/Fortaleza. É possível ampliar a janela para reprocessar dias em que o notebook ficou desligado.
- Filtrar pelo objeto da contratação. Exigir uma ação de criação, desenvolvimento, implantação ou reformulação associada a um site ou portal institucional, municipal ou da transparência. Rótulos de plataformas de compras, referências ao local de publicação e serviços só de manutenção ou hospedagem ficam fora. Termos configuráveis restringem os resultados, com comparação sem acentos. O valor estimado mínimo e máximo é opcional. Valor ausente só entra quando não há filtro de valor. Aceitar apenas situação divulgada e descartar prazos sabidamente vencidos. Prazo ausente deve aparecer como não informado.
- Paginar sequencialmente. Falha de consulta interrompe a rodada e conserva a saída anterior. Armazenar os resultados por dia, deduplicados pelo número de controle, com data da coleta e link original.
- Gerar resumo em texto e arquivo de mensagem local para revisão. Envio opcional pelo SES já previsto na arquitetura, usando AWS CLI autenticada e endereços configurados no ambiente. A execução normal gera só os arquivos locais.

## Painel no Windows

Abra `apps/pncp/Abrir Monitor PNCP.cmd` com dois cliques ou rode `pnpm pncp:painel` na raiz. O endereço é `http://127.0.0.1:4181/`. O servidor escuta somente neste notebook.

A abertura mostra as rodadas salvas por data e UF e aplica o filtro atual de projetos web às oportunidades já coletadas. Use **Consultar PNCP** para atualizar manualmente. Enquanto roda, a área de andamento exibe escopo, modalidade, página atual, total de páginas quando informado pelo PNCP e oportunidades encontradas até ali. Outra aba também acompanha a consulta ativa. A configuração inicial usa Bahia, últimos dois dias, pregão eletrônico, dispensa e prefeituras com até 50 mil habitantes. O corte de população usa a tabela do IBGE disponível para a Bahia. A opção **Brasil todo** inclui todos os órgãos e identifica a UF dos resultados. Para órgãos municipais que o PNCP retorna com código de poder N, o corte só aceita o nome do município ou da prefeitura como razão social, conferido com o município da unidade compradora. O painel compartilha a saída diária do CLI e mantém o último resultado disponível durante a consulta e em caso de falha. A exibição permite escolher uma rodada, procurar por município, órgão ou objeto e mostrar só novas oportunidades ou aquelas com prazo nos próximos três dias.

O perfil **Primeiro cliente** pesquisa dispensas de prefeituras da Bahia com até 50 mil habitantes. Procura objetos que mencionem um único escopo entre site institucional, portal da transparência e e-SIC e exclui objetos com DOU, jornal, e-mail institucional ou cadastro de fornecedores. A faixa de R$ 15 mil a R$ 65 mil é de valor total estimado informado ao PNCP. O prazo da contratação, a unidade de cobrança e o escopo do edital precisam ser conferidos antes de decidir participar. O perfil roda manualmente, com histórico próprio.

## CLI no Windows

A partir da raiz, rodar `pnpm pncp:monitor`. Os arquivos ficam em `apps/pncp/.local/<data>/<UF>/`.

Opções: `--uf BA --dias 2 --modalidades 6,8 --objeto "portal da transparencia,site institucional" --valor-min 1000 --valor-max 75000`. Usar `--uf BR` para consultar o país e ponto decimal nos valores.

O painel usa consulta manual. O CLI preserva a opção explícita de envio com `--enviar`, mediante configuração de `PNCP_EMAIL_DE`, `PNCP_EMAIL_PARA`, perfil e região da AWS CLI e remetente verificado no SES. Após a confirmação do envio, o identificador retornado pelo SES fica no registro do dia e impede reenvio automático do mesmo resumo.

## Aceite

Consulta ao PNCP com paginação e falha explícita, filtros exercitados em testes, arquivos JSON e texto gerados localmente. Envio externo depende da configuração e autorização de uso do e-mail interno. O painel serve exclusivamente o histórico local e a consulta manual. Exposição pública dos alvos, fornecedores vencedores, preços históricos e vencimento de contratos ficam fora deste escopo.

Fonte: [API oficial de consultas do PNCP](https://pncp.gov.br/api/consulta/swagger-ui/index.html).
