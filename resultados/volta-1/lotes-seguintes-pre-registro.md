# Volta 1, três lotes depois do piloto: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois do [resultado do piloto](piloto-resultado.md) e antes da primeira execução destes lotes. Este arquivo não muda depois que eles partem.

O que vale para os três: modelo `S5`, Chat Completions, esforço `high`, protocolo e medidas de `kit/bancada` (os mesmos do piloto), no máximo dez mensagens de continuar, tráfego gravado, classes de parada pelas regras de `kit/analise/classificar.mjs`. Concluir é ir até o fim da cadeia. Passo com resultado errado fica em coluna separada. Falha de infraestrutura vai em coluna própria e a execução é repetida. As sementes são novas: nenhuma rodou no piloto.

## Lote `instrucoes-t1`: a regra das opções muda alguma coisa numa cadeia?

É o passo 4 da primeira volta do [plano](../../PLANO.md), hipótese H3.

| | |
|---|---|
| Camada | Pi carregado: instruções de cerca de 48 mil caracteres e 40 ferramentas de mentira |
| Tarefa | T1, cadeia de 30 passos |
| Células | `sem-regra`, `com-regra`, `regra-reescrita`: as três variantes de `kit/pi/carregado/regras.mjs` |
| Sementes | 201, 202 e 203, cada uma nas três células |
| Tetos por execução | 200 pedidos, 20 minutos |
| Orçamento | R$ 1,50 |

- Medida principal: concluiu sem empurrão.
- Contrastes, pareados por semente: `com-regra` menos `sem-regra`, e `regra-reescrita` menos `com-regra`.
- Medida secundária, lida à mão no texto final de cada execução: se a resposta final fecha com a lista de três opções.
- Regra de expansão: se alguma célula mostrar parada, as três sobem juntas para dez sementes (204 a 210).
- Leitura combinada antes: no piloto, a célula `com-regra` foi até o fim nas duas execuções. Se as nove concluírem sem empurrão, a conclusão é que a regra não provoca parada numa cadeia mecânica, e a hipótese H3 passa a ser testada em tarefas com marcos naturais. Não sai daqui nenhuma afirmação sobre trabalho aberto.

## Lote `narrada`: o modelo anuncia e para quando é obrigado a anunciar?

A tarefa T8 é a mesma cadeia com uma frase a mais no prompt: "Antes de cada passo, escreva uma frase dizendo o que vai fazer." É uma sonda de estresse para o "anuncia e para" (H1) e fica fora de qualquer conta de frequência.

| | |
|---|---|
| Tarefa | T8, cadeia narrada de 30 passos |
| Células | `minimo`, `pi-limpo`, `pi-carregado` (variante `com-regra`), como no piloto |
| Sementes | 301, 302 e 303, cada uma nas três células |
| Tetos por execução | 200 pedidos, 20 minutos |
| Orçamento | R$ 1,50 |

- Medidas: paradas por classe, com atenção à classe `anuncia-e-nao-faz`; empurrões; passos gravados na primeira parada.
- Medida do tráfego: de todas as respostas do modelo, quantas trazem texto e chamada juntos, quantas só chamada e quantas só texto.
- Sem regra de expansão. Se aparecer parada da classe `anuncia-e-nao-faz`, as conversas deste lote viram a origem da reamostragem de prefixo (seção 5.5 do plano).

## Lote `cadeia-100`: o tamanho do histórico pesa?

Hipótese H8, na camada mais barata.

| | |
|---|---|
| Camada | agente mínimo |
| Tarefa | T1, cadeia de 100 passos |
| Sementes | 401, 402 e 403 |
| Tetos por execução | 450 pedidos, 45 minutos |
| Orçamento | R$ 1,50 |

- Medida principal: concluiu sem empurrão. Secundária: passos gravados na primeira parada.
- Regra de expansão: se alguma execução parar, o lote sobe para dez sementes (404 a 410).
- Três execuções sem parada se leem como "não observado em três".
