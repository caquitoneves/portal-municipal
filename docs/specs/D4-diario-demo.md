# D4 — Diário Oficial Eletrônico de demonstração

Prazo de construção de oito dias, após D6 e antes de D5. A demonstração usa somente atos fictícios e preserva as 15 horas semanais de vendas.

## Fluxo e permissões

| Etapa | Papel | Resultado |
| --- | --- | --- |
| Cadastrar, editar e enviar | Edição ou administração | Matéria com setor emissor, tipo, título e texto. O envio bloqueia edições de texto. |
| Aprovar | Publicação ou administração | Matéria fica disponível para compor uma edição. |
| Montar, conferir a prévia e autorizar | Responsável do Diário ou administração | A prévia mostra órgãos, matérias, ordem e número proposto. O fechamento exige confirmação expressa e a impressão digital da prévia conferida. |
| Publicar | Worker do Diário | Edição só aparece ao público depois da geração, guarda e conferência do PDF. |

Uma errata é uma nova matéria que referencia uma edição publicada do mesmo órgão. Percorre o mesmo fluxo de aprovação e aparece em uma edição posterior. O acervo exibe a relação nos dois sentidos. O PDF e a edição de origem permanecem com os mesmos bytes e metadados.

## Geração e integridade

- O fechamento reserva a próxima edição anual na transação do órgão e enfileira o identificador da reserva no pg-boss. Um fechamento em andamento bloqueia nova reserva do órgão. A operação equivale a confirmar a composição, com o mesmo número e conteúdo que foram conferidos. Uma montagem desatualizada pede nova prévia.
- O worker renderiza HTML com texto escapado em Chromium, sem acesso à rede. O PDF A4 contém texto pesquisável, identificação do órgão e o aviso de demonstração. O worker calcula SHA-256 dos bytes, guarda o arquivo local por chave imutável e efetiva a edição junto ao evento encadeado. A repetição do job reaproveita a reserva. As tabelas usam RLS com FORCE. Reservas e edições são somente de inclusão.
- A verificação pública consulta uma edição pelo ano e número, confere os bytes armazenados e permite comparar um SHA-256 informado. O aviso de demonstração explica a ausência de assinatura ICP-Brasil e carimbo de tempo. Para a ativação em produção, valem a lei municipal, o serviço de documentos Java com validação PDF/A e a cotação da ACT previstos no Plano Norte.

## Acervo e Radar

O portal expõe a edição mais recente e filtros por data, número, tipo ou texto do ato, com download, página de verificação e indicação de errata. O Radar verifica publicação recente e acesso aos atos das edições publicadas, sem inferir um selo.

## Critérios de aceite

- Publicar localmente uma edição fictícia com três matérias e uma errata numa edição posterior, usando os papéis definidos.
- Com PostgreSQL real, cobrir fluxo editorial, concorrência na numeração, bloqueio de alteração/exclusão, integridade do PDF, auditoria encadeada e isolamento.
- Conferir visualmente o PDF, a busca, o download e a verificação. Rodar axe em desktop e celular no painel e no acervo.
