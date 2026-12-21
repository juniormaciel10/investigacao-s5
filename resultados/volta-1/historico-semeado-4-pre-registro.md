# Volta 1, histórico semeado, quarta rodada: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois de ler a [terceira rodada](historico-semeado-3-pre-registro.md) inteira e antes do primeiro reenvio desta. Este arquivo não muda depois que ela parte.

## O que já se sabe

No ponto P2, o pedido termina no resultado da gravação do passo 19. Com 100 reenvios por condição (os dois modelos somados, esforço `high`), as respostas sem chamada de ferramenta foram:

| Paradas plantadas depois dos passos | Respostas sem chamada |
|---|---|
| nenhuma | 0 em 200 |
| 16 | 0 em 100 |
| 14 e 16 | 2 em 100 |
| 2, 4, 6 e 8 | 3 em 100 |
| 10, 12, 14 e 16 | 12 em 100 |
| 2, 4, 6, 8, 10, 12, 14 e 16 | 30 em 200 |
| todos de 9 a 16 | 12 em 100 |
| todos de 1 a 16 | 1 em 100 |

A última linha não era esperada: dobrar o número de paradas fez o efeito sumir. Mais paradas no histórico não dão, por si, mais paradas depois. Em todas as condições acima os passos 17 e 18 correm sem parada antes do ponto medido.

Esta rodada testa uma explicação: o modelo continua o ritmo que a conversa tem. Se for isso, a chance de parar no ponto medido depende de o ritmo plantado prever uma parada ali, e não do número de paradas.

## O ponto e os modelos

Os mesmos: ponto P2, `S5` com `high` e `S5-br-sp` com `high`, contexto pequeno. Os ciclos são os de anúncio do primeiro experimento, com a mensagem de continuar padrão. O texto de cada ciclo depende só do passo; nos passos 17 e 18 a lista de oito textos recomeça do primeiro.

## As quatro condições

| Condição | Paradas plantadas depois dos passos | O que o ritmo prevê para o passo 19 |
|---|---|---|
| `todos-ate-18` | todos de 1 a 18 | parada: houve parada depois de todos os passos |
| `recentes-ate-18` | todos de 11 a 18 | parada: houve parada depois dos oito últimos passos |
| `pares-ate-18` | 2, 4, 6, 8, 10, 12, 14, 16 e 18 | sem parada: as paradas vêm nos passos pares |
| `impares-ate-17` | 1, 3, 5, 7, 9, 11, 13, 15 e 17 | parada: as paradas vêm nos passos ímpares |

São 8 condições com 50 reenvios cada, um pedido por vez, em rodízio entre as condições do mesmo modelo, com pausa de 0,3 segundo. Nenhuma ferramenta é executada. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada. O teto de gasto é de R$ 1,00.

## O que se mede

A fração de respostas sem chamada de ferramenta em cada condição, com intervalo de 95%.

## Como o resultado será lido

As comparações usam o teste exato de Fisher, com os dois modelos somados e também separados.

- A explicação do ritmo ganha apoio se `impares-ate-17` der mais que `pares-ate-18` com p abaixo de 0,05, e se `todos-ate-18` der mais que a condição de 1 a 16 da terceira rodada com p abaixo de 0,05. As duas comparações têm quase o mesmo número de paradas plantadas de cada lado, então a diferença vem de onde elas estão.
- Se `pares-ate-18` der tanto quanto `impares-ate-17`, e as duas ficarem perto da condição de oito paradas nos passos pares até o 16, o modelo não acompanha a alternância. O que pesa então é haver paradas recentes, e fica sem explicação o resultado da condição de 1 a 16.
- `recentes-ate-18` contra a condição de 9 a 16 da terceira rodada mede o quanto pesa a parada ter acontecido no passo imediatamente anterior.
- Se `todos-ate-18` passar de 50%, fica demonstrado um estado em que a conversa se mantém parando: depois de cada pedido de continuar o modelo faz um passo e para de novo.
- O resultado é publicado como vier.
