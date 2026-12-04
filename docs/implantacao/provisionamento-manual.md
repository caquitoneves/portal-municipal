# Provisionamento por comandos

Os comandos operam no banco local do Portal Municipal. Use uma conta ativa com o papel de Implantação Mencer. O comando confere a senha e identifica essa conta nos eventos de provisionamento e convite. O convite de demonstração é entregue pelo Mailpit.

## Preparar o ambiente

Abra o PowerShell na raiz do repositório. Com PostgreSQL e Mailpit rodando, aplique as migrações com `pnpm --filter api db:prepare`. Deixe a API e o painel rodando para aceitar o convite. Informe uma credencial de Implantação no prompt do PowerShell. A senha fica disponível ao processo dos comandos e é removida ao sair do bloco.

```powershell
$operador = Get-Credential -Message 'Conta de Implantação Mencer'
$env:PORTAL_OPERATOR_PASSWORD = $operador.GetNetworkCredential().Password
try {
  pnpm admin:create-org --slug teste-implantacao --nome "Prefeitura Fictícia de Implantação" --host teste-implantacao.localhost --modulo transparencia --modulo esic --operador $operador.UserName
  if ($LASTEXITCODE -ne 0) { throw 'O provisionamento não foi concluído.' }
  pnpm admin:invite-admin --slug teste-implantacao --email responsavel@example.test --operador $operador.UserName
  if ($LASTEXITCODE -ne 0) { throw 'Confira o estado do convite no painel e no Mailpit.' }
  pnpm admin:list-orgs --slug teste-implantacao --operador $operador.UserName
} finally {
  Remove-Item -LiteralPath Env:PORTAL_OPERATOR_PASSWORD -ErrorAction SilentlyContinue
}
```

Abra o [Mailpit local](http://127.0.0.1:8025/) e siga o link do convite. Se o e-mail já tiver conta, entre com essa conta para aceitar. Caso contrário, a tela permite criar a senha. Depois do aceite, a pessoa indicada entra como **Administração do órgão** e pode convidar a equipe institucional.

## Reexecução e acompanhamento

- **Criar órgão.** O comando reaproveita o cadastro quando nome, domínios e módulos coincidem. Em conflito, recusa a operação. Um domínio ocupado desfaz a criação do órgão e das relações daquele comando.
- **Convidar a primeira Administração.** Disponível para órgão criado pelo comando enquanto não houver Administração vinculada ou convite inicial aceito. O convite expira em sete dias. O argumento `--reenviar` substitui um convite ainda não aceito, inclusive se o envio falhou ou o prazo venceu. O link anterior é revogado.
- **Listar órgãos.** Sem `--slug`, lista todos os órgãos locais. A situação distingue **Aguardando Administração**, **Convite pendente**, **Convite expirado** e **Administração ativa**.
- **Módulos.** Use `--modulo` uma vez por módulo. São aceitos `transparencia`, `esic`, `acesso-informacao`, `ouvidoria`, `diario-oficial`, `licitacoes-e-contratos` e `protocolo`. O site institucional é a base do órgão.

A base local usa a conta de demonstração com papel de Implantação como identidade operadora. Para produção, a execução e o transporte de e-mail precisam da configuração autorizada para a operação interna. A recuperação da última Administração segue o [fluxo de suporte autorizado](../specs/suporte-autorizado-mencer.md).
