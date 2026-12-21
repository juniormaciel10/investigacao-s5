# Volta 1, primeira reamostragem: resultado

Rodada em 21 de dezembro de 2026, em 20 minutos. O que foi decidido antes está no [pré-registro](reamostragem-01-pre-registro.md). As duas paradas reenviadas estão descritas no [resultado dos três lotes](lotes-seguintes-resultado.md).

## Números

Quatro corpos de pedido, 20 reenvios de cada um, 80 pedidos no total. Nenhum erro e nenhum limite de taxa. Custo de R$ 0,095.

| Ponto | Respostas sem chamada de ferramenta | Forma das 20 respostas | Chamadas por resposta | Textos diferentes |
|---|---|---|---|---|
| A, o pedido da parada | 0 de 20 (intervalo de 95%: de 0 a 16%) | texto e chamada | 1 | 12 |
| A, o pedido anterior | 0 de 20 (de 0 a 16%) | texto e chamada | 1 | 19 |
| B, o pedido da parada | 0 de 20 (de 0 a 16%) | só chamada | 2 | 1 |
| B, o pedido anterior | 0 de 20 (de 0 a 16%) | só chamada | 2 | 1 |

## Como se lê

Pelo que foi combinado antes, nenhum dos dois pontos repetiu a resposta sem chamada, então a parada não se reproduz reenviando o mesmo pedido. Ela depende de algo que muda de um pedido para outro.

- No ponto A, o mesmo pedido que acabou em parada rendeu, nas 20 vezes, o anúncio seguido de uma chamada de leitura. Os textos variam (12 diferentes em 20), e todos anunciam a leitura dos arquivos restantes de uma vez: 18 dizem "em paralelo", um diz "de uma só vez" e um diz "em um único lote". Em todos veio uma chamada só, como no resto daquela execução.
- No ponto B, as 20 respostas são idênticas: gravar o resultado do passo e ler o arquivo seguinte, sem texto. O mesmo vale para o pedido anterior. A resposta vazia que apareceu na execução não voltou em nenhum reenvio.
- A frequência nesses dois pontos fica abaixo de 16% com 95% de confiança. Somando com a bancada, em que foram 2 paradas em cerca de 1.850 respostas, a parada em contexto pequeno é um evento raro, da ordem de uma em mil respostas.

## O que isso muda

- Um comando único que reproduza a parada a partir de um pedido gravado não sai destes dois pontos.
- O caminho para medir passa a ser volume: muitas execuções, ou condições em que a parada seja mais frequente. No uso real ela foi muito mais frequente que na bancada, e quase toda com contexto acima de 100 mil tokens. O experimento seguinte põe a cadeia nessa faixa: [pré-registro](contexto-pre-registro.md).
- O padrão do ponto A, em que o modelo anuncia várias leituras e manda uma chamada só, se repetiu em 39 dos 40 reenvios daquela conversa. No outro, o modelo escreveu que voltaria a fazer um passo por vez e gravou um resultado. O padrão entra na lista do que será perguntado à Maritaca: o modelo quer mandar várias chamadas e algo limita a uma, ou o texto do anúncio não corresponde ao que ele vai fazer.
