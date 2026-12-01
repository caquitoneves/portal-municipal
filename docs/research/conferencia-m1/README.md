# Conferência do próximo lote do M1

## Preenchimento

Copie o [modelo CSV](modelo.csv) para uma planilha do lote. Abra como UTF-8, separado por ponto e vírgula. Use uma linha por item.

| Coluna | Preenchimento |
| --- | --- |
| Cidade | Município e UF |
| Categoria | `não atende`, `parcial` ou `não verificado` |
| Achado | Texto que será conferido, limitado ao que a evidência afirma |
| Evidência | URL, data de coleta e trecho ou captura relevante |
| Conferido | `sim` após abrir a fonte e verificar a conclusão, `não` enquanto pendente |
| Certo | `sim` ou `não` após a conferência; vazio enquanto pendente |
| Observação | Divergência, falha na coleta, mudança recente ou correção necessária |

O relatório agrupa “não atende com evidência”, “parcial com evidência” e “itens não verificados”. Registre falhas de coleta no resumo do lote. “Não verificado” permanece separado dos achados candidatos ao envio.

## Atualizar o placar

Para cada categoria, filtre primeiro `Conferido = sim`. Conte o total conferido e, dentro dele, as linhas com `Certo = sim` e `Certo = não`. Copie as três contagens e a data da rodada para o [placar do ESTADO](../../ESTADO.md#placar-da-conferência-no-portal). Use `certos ÷ conferidos` para calibrar “não atende” e “parcial”. Se ninguém foi conferido, deixe a taxa como pendente. Registre os inconclusivos separadamente.

Aplique o gate do [Plano Norte](../../strategy/plano-norte.md#141-gate-de-qualidade-do-m1-antes-da-escala-de-janeiro) quando revisar o texto comercial. Conte envios na data em que acontecerem. O modelo foi preparado sem execução de lote.
