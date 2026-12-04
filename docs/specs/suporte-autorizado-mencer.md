# Suporte autorizado da Mencer

**Status: condições aprovadas em 03/12/2026.** Esta spec detalha o item 3 da [proposta de acesso e operação](../implantacao/proposta-hierarquia-e-paineis.md). A ordem de implementação e o gatilho do primeiro cliente seguem na proposta.

## Concessão única por colaborador e órgão

A Mencer solicita acesso com chamado, ações e prazo. Uma Administração daquele órgão aprova a solicitação e a concessão guarda o autor da aprovação. Para cada par `staff_user_id` e `org_id`, pode haver somente uma concessão aberta. A concessão autoriza operações enquanto `expires_at` estiver no futuro e enquanto estiver aberta.

No PostgreSQL 16, usar índice único parcial pelo par com predicado `closed_at IS NULL`. A abertura ou alteração ocorre em transação serializada para o par. Ao encontrar uma concessão vencida ainda aberta, registrar seu encerramento por expiração na mesma transação antes de criar outra. A verificação de prazo na operação protege inclusive o intervalo entre o vencimento e o registro de encerramento. Revogar encerra a concessão com autor, data e motivo. [PostgreSQL 16, CREATE INDEX](https://www.postgresql.org/docs/16/sql-createindex.html)

Se já houver uma concessão vigente, a criação responde HTTP 409 e a interface encaminha a solicitação para edição da concessão existente. Qualquer ampliação de escopo ou prazo precisa de nova aprovação do órgão. Registrar o escopo e prazo anteriores e os novos, com a identidade de quem autorizou. A recuperação da última Administração usa somente `admin_org:create` e mantém seu prazo máximo de 24 horas. A concessão emergencial fica isolada das permissões ordinárias. Eventual concessão anterior do mesmo colaborador no órgão deve ser encerrada e registrada antes da concessão emergencial.

## Catálogo fechado de permissões

Cada operação exige a permissão específica e a autorização para o órgão. As permissões de escrita e leitura são explícitas. O servidor recusa itens fora do catálogo e permissões coringa.

| Permissão | Operação autorizada |
| --- | --- |
| `org:read` | Consultar identificação, domínio e situação do órgão. |
| `org:configure` | Ajustar configurações operacionais autorizadas, incluindo domínio e módulos. |
| `org:theme` | Ajustar marca, brasão e identidade visual. |
| `users:invite` | Emitir ou reenviar convites para papéis operacionais autorizados. A criação de Administração por recuperação exige a permissão própria. |
| `sic:read` | Consultar os pedidos do SIC no escopo do chamado. |
| `sic:respond` | Registrar resposta a pedido do SIC. |
| `ouvidoria:read` | Consultar as manifestações no escopo do chamado. |
| `ouvidoria:respond` | Registrar resposta a manifestação. |
| `diario:read` | Consultar edições e registros do Diário. |
| `protocolo:read` | Consultar requerimentos no escopo do chamado. |
| `protocolo:forward` | Tramitar requerimento para outro setor autorizado. |
| `transparencia:read` | Consultar cargas e prévias. |
| `transparencia:import` | Enviar carga para validação e prévia. A publicação é uma operação separada. |
| `radar:read` | Consultar o Radar e as evidências acessíveis no escopo da concessão. |
| `admin_org:create` | Emitir um convite de uso único para a pessoa formalmente indicada na recuperação da última Administração. |

### Ações reservadas ao órgão

A validação de concessões da Mencer recusa `diario:publish` (fechar, publicar ou assinar edição), `sic:recurso` (decidir recurso) e `protocolo:decide` (deferir ou indeferir). Esses nomes documentam ações institucionais reservadas. A lista de permissões concedíveis acima tem 15 entradas, incluindo a permissão exclusiva de recuperação. `transparencia:import` cobre carga e prévia. A publicação cabe ao publicador do órgão.

## Expiração ou revogação durante o preenchimento

A API verifica a concessão antes de executar a ação e confirma a autorização na transação que grava a mudança. Se a pessoa abriu o formulário com uma concessão e ela expirou ou foi revogada antes do envio, devolver HTTP 403 sem gravar a operação. A sessão interna continua ativa.

| Código | Condição | Comportamento da interface |
| --- | --- | --- |
| `STAFF_ACCESS_EXPIRED` | A concessão terminou por vencimento. | Exibir “Seu acesso expirou. Solicite nova autorização ao cliente.” e preservar o rascunho digitado na tela. Mostrar a orientação para pedir nova autorização pelo chamado. |
| `STAFF_ACCESS_REVOKED` | O cliente encerrou a concessão. | Exibir “O cliente revogou seu acesso a este órgão.”, preservar o rascunho digitado na tela e oferecer volta ao painel interno. O aviso fica sem ação de renovação. |
| `STAFF_ACCESS_SCOPE_DENIED` | A concessão está vigente, mas a ação está fora do escopo. | Informar que a ação está fora das permissões concedidas e preservar o que foi digitado. |
| `STAFF_ACCESS_NOT_FOUND` | A requisição não apresenta concessão reconhecida para esse colaborador e órgão. | Exibir acesso indisponível, com resposta genérica que preserve a privacidade dos demais órgãos. |

A resposta tem `code` e `message`. A data da expiração ou da revogação e a referência da concessão podem acompanhar o erro quando a concessão pertence ao colaborador autenticado e ao órgão da requisição. Uma concessão anterior vencida pode coexistir com uma nova vigente no histórico. A validação do envio usa a concessão daquele atendimento e uma nova autorização exige confirmação explícita antes de retomar o envio.

O rascunho fica apenas na memória da tela. Se a aba for fechada, recarregada ou a sessão terminar antes do envio, o rascunho é perdido. Em operações longas, orientar o uso de um documento de trabalho institucional autorizado apenas para trechos sem dados pessoais ou sigilosos. A tela de suporte não oferece cópia do formulário para a área de transferência. As consultas delegadas perdem visibilidade ao receber a recusa. A tela preserva o preenchimento sem recarregar, redirecionar para login, gravar em armazenamento persistente ou repetir a operação automaticamente. O aviso identifica a mudança para quem navega por leitor de tela. Logs registram o resultado e a referência da concessão, sem o corpo do formulário. Para o primeiro cliente, a renovação usa o chamado existente. Registrar nele `org_id`, `staff_org_access_id` anterior quando houver, permissões solicitadas e justificativa. A Administração do mesmo órgão confere o chamado e aprova o escopo e o prazo. A aprovação cria a nova concessão vinculada ao chamado e preserva a referência à anterior. O chamado é o registro da solicitação e da decisão. O catálogo continua sujeito a aprovação explícita antes de qualquer ampliação.

## Acessos da Mencer

Na tela institucional **Acessos da Mencer**, a Administração consulta as concessões vigentes e pode revogá-las. O histórico exibe as **10 ações mais recentes da Mencer naquele órgão**, com data, nome do colaborador, ação e resultado. Para o primeiro cliente, basta uma lista consultada na trilha de auditoria, da mais recente para a mais antiga, sem expor o conteúdo de pedidos ou anexos. Esse recurso pertence ao painel institucional, mesmo na fase em que a Mencer opera por comandos.

## Aceite

- Solicitações simultâneas para o mesmo colaborador e órgão deixam uma única concessão aberta.
- Concessão vencida ou revogada é recusada mesmo quando a sessão permanece válida. Uma nova aprovação após vencimento pode criar outra concessão.
- Ampliação exige aprovação da instituição e preserva a trilha da versão anterior do escopo.
- Os quatro códigos distinguem vencimento, revogação, escopo insuficiente e ausência de concessão. Um envio recusado mantém o rascunho apenas na tela, sem gravar, e uma listagem recusada deixa de exibir os dados delegados.
- A lista de ações recentes é limitada a dez e isolada pelo órgão. A revogação feita pela Administração tem efeito na próxima operação protegida.
- O servidor recusa permissões desconhecidas, coringas e operações em outro módulo ou órgão. A recuperação só permite o convite definido para a pessoa indicada.
