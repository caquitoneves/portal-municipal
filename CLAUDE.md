# CLAUDE.md — Portal Municipal (Mencer Tecnologia)

Leia este arquivo inteiro antes de qualquer tarefa. Ele vale para todas as sessões do Claude Code neste repositório.

> Este arquivo espelha o `AGENTS.md` (usado pelo Codex). Ao mudar uma regra em um, mude no outro no mesmo commit.

## O que é este projeto

- **Empresa:** Mencer Tecnologia Ltda. (marca: Mencer).
- **Produto:** Portal Municipal — site oficial, transparência, e-SIC, ouvidoria, Diário Oficial protocolo on-line e o **Radar PNTP** para prefeituras pequenas (até ~50 mil habitantes), vendido por contratação pública.
- **Estratégia:** `docs/strategy/plano-norte.md` (Plano Norte) é a fonte de verdade de negócio e manda nas prioridades. **Só leitura:** nunca edite esse arquivo; se algo do código contradizer o plano, pergunte ao fundador.
- **Fundador:** desenvolvedor solo. Toda comunicação é escrita; nada de recursos baseados em voz ou ligação.

## Onde está cada coisa

| Arquivo | Para quê |
| --- | --- |
| `docs/strategy/plano-norte.md` | Plano Norte: estratégia, metas e prioridades. **Fonte de verdade de negócio, só leitura.** |
| `docs/ESTADO.md` | Passo atual, decisões recentes e próximo passo. Atualize ao fim de cada passo. |
| `docs/ARCHITECTURE.md` | Arquitetura completa, stack, módulos, marcos M1, M2 e D1 a D7, riscos técnicos. **Fonte de verdade técnica.** |
| `docs/PROJECT_STRUCTURE.md` | Árvore de pastas e regras de dependência. |
| `docs/specs/D1-transparencia-demo.md` | Spec aprovada do módulo atual. |
| `docs/specs/M1-diagnostico.md` | Especificação do diagnóstico de venda. |
| `docs/research/` | Pesquisa de campo (Cartilha PNTP 2026, achados nos portais reais). |
| `rules/pntp/resultados/2026.csv` | Resultado oficial do PNTP 2026 de todos os órgãos do país (dados abertos do Radar da Transparência). |
| `rules/lrf/rreo-anexos.yaml` | Anexos obrigatórios do RREO por bimestre (a validar). |

## Marco atual: demonstração completa, começando pelo D1

- A base e o site do M2a estão prontos para demonstração. Ordem aprovada em 01/12/2026: D1 Transparência → D2 e-SIC/SIC → D3 Ouvidoria → D6 Radar PNTP → D4 Diário Oficial → D5 Envio ao PNCP → D7 Protocolo.
- Proteja 15 horas semanais para vendas. O restante fica livre para construção. Se a construção consumir alguma das 15 horas protegidas, comece a semana seguinte pelas vendas. Os lotes continuam até 60 diagnósticos enviados, com 5 já enviados em 01/12/2026.
- Aproveite a base do M2a, com dados fictícios e modo de demonstração visível. M2b e produção de cada módulo começam com uma prefeitura interessada.
- O M1 só recebe correção de erro e tem prioridade quando um lote aponta resultado errado. O monitor do PNCP é interno e de consulta manual.
- O D1 está aprovado para implementação. Cada módulo seguinte começa após aprovação da sua spec.


## Prioridade do M1 (Plano Norte)

- O M1 existe para gerar **60 diagnósticos enviados até 30/04/2027**. Cada cidade precisa de 1 a 3 achados **certos**, não de cobertura total.
- Prioridade máxima: eliminar qualquer resultado errado ("não atende", "parcial" ou "atende" sem prova). Cobertura vem depois.
- O relatório não especula: o CSV oficial não diz qual item essencial ficou pendente, então o relatório não adivinha.
- Câmaras ficam fora de escopo até o primeiro contrato (só como ideia futura).
- Cartilha PNTP: consulte só a página do critério que estiver implementando e cite a página no código ou no teste.

## Regras de trabalho

1. **Leia antes de escrever.** Antes de mudar algo, leia a spec e os arquivos envolvidos.
2. **Passos pequenos.** Uma funcionalidade por vez, com teste, e um commit por passo concluído. Mensagens de commit em português, no imperativo ("Adiciona leitura do CSV do PNTP").
3. **Pergunte antes de** adicionar dependência fora da stack do ARCHITECTURE.md, mudar a estrutura de pastas ou alterar uma decisão registrada nos docs.
4. **Nada inventado.** Nunca invente nota, critério ou dado de prefeitura. Todo achado do diagnóstico carrega fonte (URL), data da coleta e evidência. Se não deu para verificar, o resultado é "não verificado", nunca "atende".
5. **Linguagem do produto:** sempre "nota estimada", nunca prometer nota ou selo. Nada de linguagem alarmista nos relatórios.
6. **Segredos:** nada de senha, token ou certificado no repositório. Variáveis de ambiente validadas por Zod, com `.env.example`.
7. **Dados pessoais:** o diagnóstico lê só dados públicos de portais públicos. Não guarde dados pessoais de cidadãos.
8. **Rede:** respeite os portais das prefeituras: uma requisição por vez por domínio, intervalo mínimo de 1 s, user-agent identificado ("MencerDiag/0.1 (+contato)"), cache local das respostas.
9. **Documentação viva:** se uma decisão técnica mudar, atualize `docs/ARCHITECTURE.md` no mesmo commit e diga o que mudou.

## Convenções de código

- TypeScript `strict`, ESM, Node 24. Gerenciador: **pnpm** (monorepo com workspaces).
- Nomes de código em inglês; textos para o usuário (relatórios, mensagens da CLI) em português do Brasil.
- Textos em português devem preservar acentos e usar vírgula decimal em percentuais (por exemplo, `75,95%`).
- Validação com Zod em toda entrada externa (CSV, HTML, PDF extraído, argumentos da CLI).
- Testes com Vitest, ao lado do código (`*.spec.ts`). Fixtures reais em `apps/diag/test/fixtures/` (HTML e PDFs salvos dos portais).
- Lint e formatação: ESLint + Prettier.

## Comandos (atualize esta seção quando existirem)

```bash
pnpm install
pnpm --filter diag dev -- <url-do-portal> --ibge <codigo>
pnpm --filter diag dev -- --lote alvos.csv   # várias prefeituras (formato na spec do M1, seção 2)
pnpm diag:ver                                # abre out/ em http://127.0.0.1:4173/, só leitura
pnpm dev                                     # api (127.0.0.1:3001), site (demo.localhost:3000), painel (127.0.0.1:5173)
pnpm demo:reset --confirmar                  # com o pnpm dev parado: recria o banco local no estado inicial do roteiro
pnpm test                                    # Turborepo: todos os pacotes
pnpm lint
pnpm typecheck
docker compose -f infra/docker-compose.yml up -d   # Postgres e Mailpit (exige infra/.env; MinIO desligado, profile s3)
```

**Lotes do diagnóstico em worktree separado** (depois que o repositório for para `C:/dev/portal-municipal`): os lotes rodam em `C:/dev/portal-lote`, um worktree só para eles, com `node_modules` próprio. Assim um lote longo não trava o desenvolvimento (install, testes, troca de branch) no repositório principal.

```bash
git worktree add --detach C:/dev/portal-lote main   # uma vez, a partir de C:/dev/portal-municipal
cd C:/dev/portal-lote
git checkout --detach main && pnpm install          # antes de cada lote: código do main atual
pnpm --filter diag dev -- --lote alvos.csv --sem-cache
```

O worktree fica em `--detach` porque o git não deixa o `main` aberto em dois worktrees; os dois compartilham o mesmo repositório, então o `main` local já tem os commits mais recentes, sem `git pull`. Corrija sempre no repositório principal, nunca no worktree do lote. A saída do lote fica em `C:/dev/portal-lote/out/`.

## Contexto que ajuda a decidir

- O PNTP avalia 96 critérios / 275 itens. Cada critério tem itens de verificação: D (disponibilidade), A (atualidade), S (série histórica), G (gravação de relatórios), F (filtro de pesquisa). A Cartilha 2026 em `docs/research/` diz o que o avaliador procura em cada um.
- Selo: Prata (índice ≥ 75%), Ouro (≥ 85%), Diamante (≥ 95%), sempre com **100% dos critérios essenciais**.
- Achado de campo: as falhas se repetem **por plataforma do fornecedor** (ex.: SAI em Piatã e Jitaúna falharam no RREO; Fator Sistemas em Ibitiara e Aiquara falharam em receitas). Por isso o diagnóstico identifica a plataforma do portal.
