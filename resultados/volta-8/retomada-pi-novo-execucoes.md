# Volta 8, a retomada no Pi mais novo, pelas duas APIs: as 60 execuções

Uma linha por execução do lote descrito no [resultado](retomada-pi-novo-resultado.md), rodado como combinado no [pré-registro](retomada-pi-novo-pre-registro.md). As cinco execuções da fumaça ficam fora de qualquer conta e não entram aqui.

O que é cada coluna:

- Modelo e semente. As sementes 831 a 836 são as mesmas nos dois modelos e nas cinco células.
- Célula. A `a` é a Chat Completions com o Pi 1.8.0, sem a retomada. A `b` e a `c` são a Chat Completions com o Pi 1.11.0, sem a retomada e com ela. A `d` e a `e` são a Responses, sem o pedido de resumo, com o Pi 1.11.0, sem a retomada e com ela.
- Estado. Válida é a execução que entra nas contas, pela regra do pré-registro. As 60 ficaram válidas.
- Paradas que chegaram ao usuário, do ponto em diante. Quantas vezes o modelo parou antes de concluir e a execução precisou da mensagem de continuar, contadas do ponto da célula em diante. O resultado diz qual é o ponto em cada célula.
- Chegou ao fim da cadeia. Sim quando a execução terminou com os 30 passos e o arquivo final gravados.
- Intervenções da retomada. Quantas respostas a extensão descartou e pediu de novo. Nas células sem a retomada a coluna diz «não tem».
- Intervenções indevidas. Quantas dessas intervenções descartaram a resposta final da tarefa, que chegou com os 30 passos e o arquivo final já gravados.

| Modelo | Semente | Célula | Estado | Paradas que chegaram ao usuário, do ponto em diante | Chegou ao fim da cadeia | Intervenções da retomada | Intervenções indevidas |
|---|---|---|---|---|---|---|---|
| `S5` | 831 | `a` | válida | 1 | sim | não tem | não tem |
| `S5` | 831 | `b` | válida | 6 | sim | não tem | não tem |
| `S5` | 831 | `c` | válida | 0 | sim | 1 | 0 |
| `S5` | 831 | `d` | válida | 0 | sim | não tem | não tem |
| `S5` | 831 | `e` | válida | 0 | sim | 0 | 0 |
| `S5` | 832 | `a` | válida | 2 | sim | não tem | não tem |
| `S5` | 832 | `b` | válida | 0 | sim | não tem | não tem |
| `S5` | 832 | `c` | válida | 0 | sim | 0 | 0 |
| `S5` | 832 | `d` | válida | 11 | sim | não tem | não tem |
| `S5` | 832 | `e` | válida | 0 | sim | 0 | 0 |
| `S5` | 833 | `a` | válida | 3 | sim | não tem | não tem |
| `S5` | 833 | `b` | válida | 2 | sim | não tem | não tem |
| `S5` | 833 | `c` | válida | 0 | sim | 1 | 0 |
| `S5` | 833 | `d` | válida | 0 | sim | não tem | não tem |
| `S5` | 833 | `e` | válida | 0 | sim | 0 | 0 |
| `S5` | 834 | `a` | válida | 2 | sim | não tem | não tem |
| `S5` | 834 | `b` | válida | 4 | sim | não tem | não tem |
| `S5` | 834 | `c` | válida | 0 | sim | 2 | 0 |
| `S5` | 834 | `d` | válida | 0 | sim | não tem | não tem |
| `S5` | 834 | `e` | válida | 0 | sim | 0 | 0 |
| `S5` | 835 | `a` | válida | 10 | sim | não tem | não tem |
| `S5` | 835 | `b` | válida | 11 | sim | não tem | não tem |
| `S5` | 835 | `c` | válida | 0 | sim | 1 | 0 |
| `S5` | 835 | `d` | válida | 0 | sim | não tem | não tem |
| `S5` | 835 | `e` | válida | 0 | sim | 0 | 0 |
| `S5` | 836 | `a` | válida | 3 | sim | não tem | não tem |
| `S5` | 836 | `b` | válida | 3 | sim | não tem | não tem |
| `S5` | 836 | `c` | válida | 0 | sim | 1 | 0 |
| `S5` | 836 | `d` | válida | 4 | sim | não tem | não tem |
| `S5` | 836 | `e` | válida | 0 | sim | 0 | 0 |
| `S5-br-sp` | 831 | `a` | válida | 5 | sim | não tem | não tem |
| `S5-br-sp` | 831 | `b` | válida | 9 | sim | não tem | não tem |
| `S5-br-sp` | 831 | `c` | válida | 0 | sim | 1 | 0 |
| `S5-br-sp` | 831 | `d` | válida | 5 | sim | não tem | não tem |
| `S5-br-sp` | 831 | `e` | válida | 0 | sim | 0 | 0 |
| `S5-br-sp` | 832 | `a` | válida | 1 | sim | não tem | não tem |
| `S5-br-sp` | 832 | `b` | válida | 6 | sim | não tem | não tem |
| `S5-br-sp` | 832 | `c` | válida | 0 | sim | 2 | 0 |
| `S5-br-sp` | 832 | `d` | válida | 0 | sim | não tem | não tem |
| `S5-br-sp` | 832 | `e` | válida | 0 | sim | 0 | 0 |
| `S5-br-sp` | 833 | `a` | válida | 1 | sim | não tem | não tem |
| `S5-br-sp` | 833 | `b` | válida | 9 | sim | não tem | não tem |
| `S5-br-sp` | 833 | `c` | válida | 0 | sim | 1 | 0 |
| `S5-br-sp` | 833 | `d` | válida | 0 | sim | não tem | não tem |
| `S5-br-sp` | 833 | `e` | válida | 0 | sim | 0 | 0 |
| `S5-br-sp` | 834 | `a` | válida | 1 | sim | não tem | não tem |
| `S5-br-sp` | 834 | `b` | válida | 4 | sim | não tem | não tem |
| `S5-br-sp` | 834 | `c` | válida | 0 | sim | 3 | 0 |
| `S5-br-sp` | 834 | `d` | válida | 0 | sim | não tem | não tem |
| `S5-br-sp` | 834 | `e` | válida | 0 | sim | 1 | 0 |
| `S5-br-sp` | 835 | `a` | válida | 3 | sim | não tem | não tem |
| `S5-br-sp` | 835 | `b` | válida | 1 | sim | não tem | não tem |
| `S5-br-sp` | 835 | `c` | válida | 0 | sim | 0 | 0 |
| `S5-br-sp` | 835 | `d` | válida | 0 | sim | não tem | não tem |
| `S5-br-sp` | 835 | `e` | válida | 0 | sim | 0 | 0 |
| `S5-br-sp` | 836 | `a` | válida | 11 | sim | não tem | não tem |
| `S5-br-sp` | 836 | `b` | válida | 0 | sim | não tem | não tem |
| `S5-br-sp` | 836 | `c` | válida | 0 | sim | 2 | 0 |
| `S5-br-sp` | 836 | `d` | válida | 0 | sim | não tem | não tem |
| `S5-br-sp` | 836 | `e` | válida | 0 | sim | 0 | 0 |
