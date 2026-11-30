# Monitor interno do PNCP

Escopo mínimo de até uma semana, conforme ARCHITECTURE §6.11. CLI local independente do M1, para uso exclusivo da Mencer.

## Consulta e saída

- Consultar a API oficial de publicações do PNCP por UF, datas e modalidades. Padrão: Bahia, pregões e dispensas eletrônicas (6 e 8), hoje e ontem no fuso America/Fortaleza. É possível ampliar a janela para reprocessar dias em que o notebook ficou desligado.
- Filtrar pelo objeto da contratação, com expressões configuráveis e comparação sem acentos, e por valor estimado mínimo e máximo opcionais. Valor ausente só entra quando não há filtro de valor. Aceitar apenas situação divulgada e descartar prazos sabidamente vencidos. Prazo ausente deve aparecer como não informado.
- Paginar sequencialmente. Falha de consulta interrompe a rodada e conserva a saída anterior. Armazenar os resultados por dia, deduplicados pelo número de controle, com data da coleta e link original.
- Gerar resumo em texto e arquivo de mensagem local para revisão. Envio opcional pelo SES já previsto na arquitetura, usando AWS CLI autenticada e endereços configurados no ambiente. A execução normal gera só os arquivos locais.

## Uso no Windows

A partir da raiz, rodar `pnpm pncp:monitor`. Os arquivos ficam em `apps/pncp/.local/<data>/<UF>/`.

Opções: `--uf BA --dias 2 --modalidades 6,8 --objeto "portal da transparencia,site institucional" --valor-min 1000 --valor-max 75000`. Usar ponto decimal nos valores.

Para a rotina diária, configurar uma tarefa no Agendador do Windows para não iniciar outra instância se a anterior ainda estiver em execução, com a pasta do repositório como diretório inicial e o comando `pnpm.cmd pncp:monitor`. Para enviar na mesma execução, acrescentar `--enviar` e configurar `PNCP_EMAIL_DE`, `PNCP_EMAIL_PARA` e o perfil/região da AWS CLI disponíveis para a conta da tarefa. O remetente precisa estar verificado no SES. Após o envio confirmado, o identificador retornado pelo SES fica no registro do dia e impede reenvio automático do mesmo resumo.

## Aceite

Consulta ao PNCP com paginação e falha explícita, filtros exercitados em testes, arquivos JSON e texto gerados localmente. Envio externo depende da configuração e autorização de uso do e-mail interno. Painel, exposição pública dos alvos, fornecedores vencedores, preços históricos e vencimento de contratos ficam fora deste escopo.

Fonte: [API oficial de consultas do PNCP](https://pncp.gov.br/api/consulta/swagger-ui/index.html).
