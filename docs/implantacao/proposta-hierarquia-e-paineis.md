# Proposta de acesso e operação do Portal Municipal

**Status: aprovada com condições · 03/12/2026**

## Decisão proposta

O Portal Municipal terá dois painéis. O **Painel do Órgão** é usado pela instituição no trabalho diário. O **Painel Interno da Mencer** concentra implantação, operação e suporte. A **Administração do órgão** fica com uma pessoa indicada pela própria instituição. As funções internas da Mencer têm sessão e autorização próprias.

A primeira aplicação é a implantação de uma prefeitura interessada. Câmaras entram como cenário de arquitetura. Uma Câmara e uma Prefeitura da mesma cidade, quando atendidas, têm domínios, dados, equipes e trilhas independentes.

| Painel | Responsabilidades |
| --- | --- |
| **Painel do Órgão** | Gerir a equipe, operar os módulos contratados, revisar e publicar conteúdo, acompanhar prazos e consultar o Radar. |
| **Painel Interno da Mencer** | Provisionar órgãos, configurar domínio e identidade visual, habilitar módulos contratados, acompanhar a implantação e atender chamados. |

Os painéis podem compartilhar repositório, componentes, contratos, API e infraestrutura. A API diferencia sessões e aplica as permissões de cada contexto. No primeiro contrato, a Mencer opera o provisionamento por comandos internos. A interface própria fica para quando houver pelo menos três clientes e a operação justificar. O monitor do PNCP continua na rotina interna, e o funil pode permanecer na planilha enquanto ela atender ao comercial.

## Identidade, vínculo e atribuições

Cada pessoa usa sua própria conta. O vínculo indica **em qual órgão** ela trabalha. A atribuição determina **o que ela pode fazer**, inclusive em qual módulo ou setor. A concessão de acesso depende de autorização da instituição ou, para funções internas, da Mencer. O e-mail identifica a conta.

### Contas do órgão

| Papel | Permissões propostas |
| --- | --- |
| **Administração do órgão** | Convidar pessoas, conceder e revogar atribuições permitidas no próprio órgão e ajustar a configuração local. Uma nova Administração exige indicação da instituição. |
| **Edição e Publicação** | Edição prepara conteúdo e cargas. Publicação confere e publica dentro da atribuição concedida. Separar as funções entre pessoas quando a equipe permitir. |
| **Operação por módulo** | Recebe permissões de trabalho em SIC, Ouvidoria, Diário, Licitações, Protocolo ou Transparência. No Protocolo, a atuação pode ser limitada a setores. A publicação oficial do Diário cabe ao responsável autorizado. |
| **Controle Interno** | Consulta o Radar, as evidências e os registros de auditoria pertinentes. Pedidos de cidadãos, denúncias e documentos privados exigem atribuição adicional. |

Cada vínculo registra as atribuições em `roles[]`. A Administração do órgão (`admin_org`) só concede papéis institucionais permitidos no próprio órgão. Equipes pequenas podem acumular atribuições explícitas na conta de uma pessoa. Substituições podem ter data de término. Uma pessoa que trabalhe para mais de um órgão recebe um vínculo independente de cada instituição. Um papel próprio para consórcios fica para quando houver uma demanda que justifique atribuições distintas.

### Contas da Mencer

| Função | Permissões propostas |
| --- | --- |
| **Administração da plataforma** | Gerir contas internas, atribuir funções e supervisionar o provisionamento. O acesso aos dados de um cliente depende de autorização própria. |
| **Implantação** | Configurar o órgão, o domínio, a identidade visual e os módulos contratados. Convidar a primeira Administração indicada pela instituição. Importações seguem o escopo acordado. |
| **Suporte** | Atender chamados e consultar o diagnóstico técnico disponível. Acessos ao ambiente do órgão dependem de autorização temporária. |
| **Comercial** | Acompanhar relacionamento, contrato e marcos da implantação. As permissões se limitam aos dados necessários a esse trabalho. |

## Entrada e ciclo de vida das contas

1. **Primeira Administração.** A Mencer confirma a indicação pela instituição, provisiona o órgão e emite convite individual, com expiração e uso único.
2. **Equipe do órgão.** A Administração convida a equipe e concede as atribuições permitidas. Com um vínculo, a conta entra direto. Com mais de um, escolhe a instituição. Sem vínculo, aguarda liberação e pode abrir a Central de Ajuda ou sair.
3. **Revogação.** Retirar um vínculo ou atribuição surtirá efeito na próxima requisição protegida, mesmo com a sessão aberta. A autoria das ações passadas permanece registrada. Outros vínculos seguem disponíveis.
4. **Perda da última Administração.** Seguir o procedimento de recuperação excepcional abaixo.
5. **Fim do contrato.** Encerrar os acessos e autorizações de suporte e seguir as condições contratuais de entrega ou retenção dos dados.

## Suporte temporário e auditoria

O colaborador Mencer atua com a própria identidade. Cada concessão em `staff_org_access` identifica o chamado, o órgão, quem autorizou e quem recebeu o acesso. O campo `scope` lista permissões por módulo e ação. Por exemplo, `["sic:read"]` permite leitura no SIC. A permissão `sic:respond` exige autorização para responder. A API rejeita permissões coringa e confere órgão, escopo, validade e revogação em cada operação protegida.

Toda concessão tem `expires_at` obrigatório. A expiração bloqueia a próxima operação, inclusive com sessão aberta. No painel institucional, a Administração do órgão vê as concessões vigentes em **Acessos da Mencer** e pode revogá-las a qualquer momento. A revogação tem efeito na próxima operação e registra data e autor. A tela acompanha a entrega do suporte temporário e mostra as dez ações mais recentes da Mencer naquele órgão, com data, colaborador, ação e resultado. O [detalhamento de suporte autorizado](../specs/suporte-autorizado-mencer.md) fixa a concessão única por colaborador e órgão, o catálogo de permissões e a resposta da API e da interface quando a concessão expira durante o preenchimento.

O padrão é diagnóstico e leitura limitada ao chamado. Alterações exigem autorização específica. SIC, Ouvidoria, Protocolo e anexos privados só entram no escopo quando a instituição autorizar expressamente. Logs e exportações de suporte devem limitar a exposição de dados pessoais.

A trilha distingue ações institucionais de internas. Cada ação interna que afetar um órgão registra a identidade do colaborador, o órgão afetado, a ação, a data e a autorização. Concessões, expirações e revogações também ficam registradas.

A Central de Ajuda atual segue como referência institucional, inclusive antes do login. Os procedimentos de implantação, suporte e recuperação ficam em documentação interna acessível à equipe autorizada.

## Recuperação da última Administração

1. Abrir um chamado e validar a identidade e a indicação do novo responsável por canais institucionais independentes já cadastrados na implantação. Usar, por exemplo, confirmação por e-mail institucional e retorno ao telefone cadastrado. Se os contatos estiverem indisponíveis, exigir indicação formal verificável e confirmar sua origem por canal oficial independente. Registrar a evidência e quem autorizou.
2. Conceder a um colaborador identificado da Mencer, com MFA, um `staff_org_access` para aquele órgão com escopo exclusivo `["admin_org:create"]` e validade máxima de 24 horas. A concessão só autoriza emitir um convite individual de uso único para a pessoa indicada. Encerrar o acesso excepcional após emitir o convite ou no vencimento, o que ocorrer primeiro.
3. Notificar a pessoa convidada e o contato institucional cadastrado. Se houver administrador anterior acessível pelo canal cadastrado, notificá-lo também. Auditar a verificação, a concessão, a emissão e aceitação ou expiração do convite e o encerramento do acesso excepcional.

## Isolamento de sessões

- Usar cookies de sessão distintos e conferir o contexto de emissão na API. Sessões institucionais são recusadas nas rotas internas e vice-versa. O suporte temporário continua vinculado à identidade e à sessão internas.
- Exigir MFA para contas internas em produção e seguir a política de MFA para papéis institucionais sensíveis. A sessão da demonstração já tem duração de oito horas. A política de duração das sessões internas fica para a especificação técnica.
- Aplicar o isolamento por órgão aos dados institucionais. Testar também na API o escopo de suporte, a revogação em sessão ativa e a ausência de acesso comercial a registros operacionais privados.

## Ordem de implementação para o primeiro cliente

| Ordem | Entrega | Estimativa | Condição de aceite |
| --- | --- | --- | --- |
| **1. Convites e gestão de equipe** | A Administração do órgão convida a equipe e concede editor, publicador, SIC e os demais papéis permitidos por meio de `roles[]`. Usar um órgão e uma Administração de teste durante o desenvolvimento. | 3–5 dias | Convites individuais expiram e têm uso único. A Administração só gerencia a própria equipe. Concessões e revogações surtem efeito na próxima requisição protegida, inclusive com sessão aberta. |
| **2. Provisionamento manual** | A Mencer provisiona o órgão, emite o convite para a primeira Administração e acompanha o status por comandos internos. | 1–2 dias | Os comandos operam com escopo limitado e registram quem executou as ações. Na implantação real, a Mencer provisiona o órgão antes de entregar a gestão de equipe ao cliente. |
| **3. Suporte autorizado e auditado** | Implementar `staff_org_access`, autorização do cliente, escopo por módulo e ação, expiração, revogação e recuperação da última Administração. | 4–6 dias | A API recusa outro módulo, permissões coringa e operações após expiração ou revogação. A recuperação só autoriza o convite da nova Administração. A trilha identifica o colaborador, o órgão, a ação e a autorização. |
| **4. Interface interna da Mencer** | Construir a interface própria a partir de três clientes, quando o volume da operação justificar. | 5–8 dias | A interface cadastra órgãos e acompanha a implantação. A API aplica as permissões de cada contexto e função interna. |

Comandos implementados na demonstração local. Consulte o [roteiro de provisionamento](provisionamento-manual.md):

- `pnpm admin:create-org` provisiona o órgão.
- `pnpm admin:invite-admin` emite o convite da primeira Administração indicada.
- `pnpm admin:list-orgs` lista os órgãos e a situação da implantação.

A estimativa de **8–13 dias de trabalho** soma convites e gestão de equipe, provisionamento por comandos e suporte com recuperação excepcional. São estimativas preliminares de implementação. Planejar separadamente as dependências de produção, como MFA, separação de sessões e entrega de e-mails. A interface interna fica fora dessa soma. O início da produção segue condicionado a uma prefeitura interessada e preserva as 15 horas semanais protegidas para vendas.

Validar os fluxos com PostgreSQL real e dois órgãos de teste. Cobrir zero, um e vários vínculos. Conferir convites, seleção de órgão e gestão de acessos em desktop, celular e por teclado.

## Transição da demonstração

Hoje, `admin` tem funções locais, incluindo Radar. `implantacao` controla a identidade visual e também tem acesso editorial e de transparência. A especificação de produção deve comparar esses acessos com a matriz proposta, planejar a retirada do papel de implantação Mencer do painel institucional e preservar vínculos e autoria dos registros anteriores. A proposta não altera o funcionamento da demonstração.
