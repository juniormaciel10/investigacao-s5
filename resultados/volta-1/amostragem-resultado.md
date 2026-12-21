# Volta 1, campos de amostragem: resultado

Sondado em 21 de dezembro de 2026, às 10:28, com 36 pedidos pequenos, um por vez. Não houve pré-registro: é uma sonda de compatibilidade, que só registra o que a API aceita e o que recusa. A sonda está no kit como [C08](../../kit/sondas/LEIA-ME.md), e qualquer pessoa pode repeti-la.

## De onde veio

A [quinta rodada do histórico semeado](historico-semeado-5-pre-registro.md) mandou `presence_penalty: 1.5` em duas condições, para testar a hipótese da penalidade de presença (H11 do [plano](../../PLANO.md)). A API recusou os 200 pedidos com erro 400. A sonda mediu o que exatamente é aceito.

## O que foi medido

Chat Completions, um pedido curto sem ferramentas, nos modelos `S5`, `S5-br-sp` e `S5-nano`. Cada pedido leva um campo de amostragem com um valor, e um pedido de controle não leva nenhum.

| Campo e valor | `S5` | `S5-br-sp` | `S5-nano` |
|---|---|---|---|
| nenhum campo de amostragem | aceito | aceito | aceito |
| `presence_penalty: 0` | 400 | 400 | 400 |
| `presence_penalty: 1.5` | 400 | 400 | aceito |
| `presence_penalty: 2` | aceito | aceito | 400 |
| `presence_penalty: 0`, com `reasoning_effort: "none"` | 400 | 400 | 400 |
| `frequency_penalty: 0` | aceito | aceito | aceito |
| `frequency_penalty: 0.5` | aceito | aceito | aceito |
| `temperature: 0` | aceito | aceito | aceito |
| `temperature: 0.7` | aceito | aceito | aceito |
| `top_p: 1` | 400 | 400 | 400 |
| `top_p: 0.95` | aceito | aceito | aceito |
| `top_p: 0.9` | 400 | 400 | 400 |

As mensagens de erro dizem qual é o valor aceito:

```text
Unsupported value: 'presence_penalty' does not support 0 with this model. Only the default (2) value is supported.
Unsupported value: 'top_p' does not support 1 with this model. Only the default (0.95) value is supported.
```

No `S5-nano` a mensagem cita 1.5 no lugar de 2.

## O que isso quer dizer

1. Um cliente que escreve os valores padrão da OpenAI no pedido recebe 400. `presence_penalty: 0` e `top_p: 1` são os padrões da API da OpenAI, e um programa feito para ela pode mandar os dois campos em todo pedido, mesmo sem o usuário ter mexido neles. Com os modelos S5, esse pedido é recusado. Não medimos quais clientes fazem isso. O Pi não manda nenhum dos dois campos, e por isso não é afetado.

2. A documentação diz outra coisa. Na [referência da Chat Completions](https://github.com/maritaca-ai/maritalk-api/blob/6aaf539e58c3ef3dc8ba740afb478817f839dbac/documentation/api/pt/completion.md), `presence_penalty` aparece assim: "Padrão é `0`. Intervalo de -2.0 a 2.0." Nos modelos S5 o padrão é 2 (1.5 no `S5-nano`), e só esse valor é aceito. Para `top_p`, a referência dá o padrão certo, 0.95, e descreve o campo como ajustável. Para `temperature`, a mesma página avisa que os modelos S5 aceitam a faixa inteira e ignoram o valor enviado. Um aviso igual para os outros dois campos, ou aceitar e ignorar como a temperatura, evitaria o erro.

3. A penalidade de presença dos modelos hospedados é fixa e alta. É o que a hipótese H11 supunha: o [cartão do S5-nano](https://huggingface.co/maritaca-ai/S5-nano) recomenda `presence_penalty` de 1.5 em todo pedido, e pela mensagem de erro os dois modelos maiores usam 2. A hipótese diz que uma penalidade assim desfavorece repetir a chamada de ferramenta, que numa tarefa longa se repete a cada passo, e por isso favorece a parada. Como o valor não pode ser mudado pela API, a hipótese não pode ser testada nos modelos hospedados. Fica para o `S5-nano` rodando local.

## Limites

- Foi um pedido por valor e por modelo, num horário só.
- Só a Chat Completions foi sondada. A Responses fica para o segundo lote de sondas.
- A sonda não mede o efeito da penalidade. Mede só o que a API aceita.
