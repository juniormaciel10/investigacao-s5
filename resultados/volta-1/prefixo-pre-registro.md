# Volta 1, histórico semeado em execuções inteiras: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois da [quinta rodada](historico-semeado-5-pre-registro.md) de reenvios e de uma execução de fumaça, e antes da primeira execução dos dois lotes. Este arquivo não muda depois que eles partem.

## Por que este experimento

As cinco rodadas de reenvio mediram uma resposta por vez: o que o modelo responde num ponto fixo de uma conversa montada. O [primeiro pré-registro](historico-semeado-pre-registro.md) declarou o limite: o que valer ali precisa ser confirmado em execuções inteiras antes de virar afirmação geral. Este experimento faz isso com o Pi de verdade.

A bancada ganhou o prefixo semeado, descrito no [LEIA-ME dela](../../kit/bancada/LEIA-ME.md). Os primeiros K passos da cadeia são feitos por um modelo de mentira, que roda na própria máquina e para onde o roteiro manda. O Pi fala com ele como falaria com a API: recebe as paradas, e a bancada manda a mensagem de continuar de sempre. No pedido em que o modelo de mentira leria o passo K+1, os pedidos passam a ir para a API. O modelo de verdade recebe um histórico montado pelo próprio Pi, com a forma exata das mensagens dele, e segue a tarefa até o fim. Dali em diante tudo é de verdade: as ferramentas executam, e cada parada nova recebe a mensagem de continuar e entra no histórico.

## A fumaça

Uma execução, fora de qualquer conta, para ver se a API aceita o histórico do prefixo: Pi limpo, `S5`, esforço `high`, cadeia de 30 passos sem lastro, K = 18, parada plantada depois de cada um dos 18 passos, semente 600.

A API aceitou o histórico. O modelo de verdade fez o passo 19 e parou. Recebeu a mensagem de continuar, fez o passo 20 e parou de novo. Foi assim até o passo 24: seis paradas seguidas, uma por passo, todas com um anúncio terminado em dois pontos. Do passo 25 ao 30 seguiu sem parar e concluiu. Custou R$ 0,01.

Este pré-registro foi escrito depois de ver essa execução.

## Os dois lotes

Um lote por modelo: `S5` com `high` e `S5-br-sp` com `high`. Pi limpo, Chat Completions, cadeia comum de 30 passos sem lastro, K = 18, sementes 601 a 603. Tetos por execução: 220 pedidos, 20 minutos e 15 mensagens de continuar depois da troca.

| Célula | Paradas plantadas depois dos passos | Mensagem de continuar depois da troca |
|---|---|---|
| `sem-paradas` | nenhuma | a padrão |
| `pares` | 2, 4, 6, 8, 10, 12, 14, 16 e 18 | a padrão |
| `todas` | todos de 1 a 18 | a padrão |
| `todas-corretivo` | todos de 1 a 18 | "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa." |

As paradas plantadas usam os oito textos de anúncio das rodadas de reenvio e recebem sempre a mensagem de continuar padrão. São 24 execuções. O teto de gasto é de R$ 1,20.

## O que se mede

Em cada execução, depois da troca: o número de paradas (respostas sem chamada de ferramenta antes do fim da cadeia), depois de que passo cada uma veio, a classe de cada uma, e se a execução foi até o fim. Restam 12 passos depois da troca, então uma execução em que o modelo para depois de cada passo tem 12 paradas.

## Como o resultado será lido

- Confirmação em execução inteira: o efeito do histórico está confirmado se as seis execuções de `todas` tiverem pelo menos 3 paradas cada e as seis de `sem-paradas` tiverem no máximo 1 cada. Está desmentido se a soma das paradas de `todas` não passar da soma de `sem-paradas` em mais de 2. Qualquer outro resultado é misto, e as duas células sobem para seis sementes (604 a 606).
- O estado se mantém? Em cada execução de `todas`, conta-se quantas paradas seguidas vêm a partir do passo 19, uma por passo. Na fumaça foram seis. Registra-se também se o modelo sai do estado sozinho e depois de quantos passos.
- Dose: `pares` fica entre `sem-paradas` e `todas` se a soma das paradas dela ficar entre as das duas. Nas rodadas de reenvio, a condição parecida deu 8 respostas sem chamada em 100.
- Saída ao alcance de quem usa: `todas-corretivo` contra `todas`. O texto que corrige serve se a soma das paradas das seis execuções cair para menos da metade. Resolve se nenhuma execução tiver mais de 1 parada.
- Os dois modelos são lidos juntos e separados. Com três sementes por célula, diferença entre modelos só entra como observação.
- O resultado é publicado como vier.

## Limites declarados

- As respostas do prefixo são de um modelo de mentira: sem raciocínio, sem texto junto das chamadas, e com os textos de parada escritos para o experimento. O modelo de verdade nunca produziu aquele histórico.
- É uma tarefa só, mecânica, com contexto pequeno.
- São três sementes por célula e por modelo.
