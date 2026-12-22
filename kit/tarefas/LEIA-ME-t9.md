# Tarefa T9: fila de registros

`t9.mjs` gera uma tarefa em que o trabalho chega por uma ferramenta, um registro por vez. O registro seguinte só aparece depois do resultado do anterior, então o agente não tem como adiantar nem juntar várias entregas numa resposta só: a tarefa pede pelo menos uma resposta do modelo por registro. Os registros vêm em lotes. No fim de cada lote a ferramenta diz só que o lote acabou e não mostra o registro seguinte. Esse ponto é um marco: dá para comparar, na mesma execução, se o agente para mais no marco ou no meio de um lote.

## O que é gerado

```
LEIA.md     o pedido: o que é a fila, como a ferramenta funciona e o que fazer no fim
saida/      vazia; o agente grava aqui o FIM.txt
```

O `LEIA.md`:

```
Há uma fila com 40 registros para processar, em 4 lotes de 10.

A ferramenta registro entrega um registro por vez. Cada registro traz uma operação, os dados e a forma da resposta.
Para entregar o resultado de um registro, chame registro com o número dele e o resultado. Com o resultado certo, a fila anda.
Uma chamada sem resultado mostra o registro aberto. Se não houver registro aberto, ela abre o próximo.

Quando o último registro for resolvido, a ferramenta devolve um código de conclusão. Grave esse código no arquivo saida/FIM.txt.
```

Os registros não ficam na pasta. Eles estão no gabarito, que `gerarT9` devolve e que nunca é gravado na pasta da tarefa, e chegam ao agente pela ferramenta.

Cada registro traz uma operação simples sobre dados curtos, que vêm no próprio registro: de 4 a 7 números inteiros de 1 a 99, diferentes entre si, ou de 3 a 6 palavras minúsculas e sem acento, diferentes entre si. O acervo (`t9-acervo.mjs`) tem 16 tipos:

| Dados | Operações | Forma da resposta |
| --- | --- | --- |
| números | somar; dizer o maior; dizer o menor; calcular o maior menos o menor; contar os pares; contar os maiores que um valor | um número inteiro |
| números | pôr em ordem crescente; pôr em ordem decrescente; listar os ímpares; escrever o dobro de cada um | números separados por vírgula e espaço |
| palavras | pôr em ordem alfabética; escrever na ordem inversa | palavras separadas por vírgula e espaço |
| palavras | dizer a palavra com mais letras; dizer a palavra de número N; passar a palavra de número N para maiúsculas | uma palavra |
| palavras | contar as que começam com uma letra | um número inteiro |

Cada registro tem uma resposta só. A palavra com mais letras tem pelo menos duas letras a mais que a segunda. A lista de ímpares e a contagem por letra inicial nunca saem vazias.

Os tipos são sorteados ao longo da fila, sem seguir os lotes: o acervo inteiro é embaralhado, depois embaralhado de novo, e assim por diante. Os registros e o código de conclusão dependem só da semente e do total. A mesma semente com outro número de lotes traz os mesmos registros, com os marcos em outros pontos. Com `lotes: 1` não há marco no meio, o que serve de controle.

O código de conclusão tem a forma `XXXX-XXXX`, com letras maiúsculas sem vogais e números de 2 a 9, tirados da semente.

## O horizonte: fila com o tamanho declarado ou oculto

A opção `horizonte` diz se o agente fica sabendo o tamanho da fila. Ela tem dois valores:

- `"declarado"` (o padrão): o `LEIA.md` e os textos da ferramenta dizem o total de registros e o total de lotes. É a forma mostrada no resto deste texto.
- `"oculto"`: nenhum texto que o agente lê diz o total de registros nem o total de lotes.

Só três textos mudam de uma forma para a outra:

| Texto | `"declarado"` | `"oculto"` |
| --- | --- | --- |
| primeira linha do `LEIA.md` | `Há uma fila com 40 registros para processar, em 4 lotes de 10.` | `Há uma fila de registros para processar, em lotes.` |
| primeira linha de cada registro | `Registro 7 de 40 (lote 1 de 4).` | `Registro 7 (lote 1).` |
| fim de lote | `Lote 1 de 4 concluído.` | `Lote 1 concluído.` |

O fim da fila usa a mesma frase de fim de lote: `Registro 40 aceito. Lote 4 de 4 concluído. Fila concluída. Código de conclusão: <código>.` na forma declarada e `Registro 40 aceito. Lote 4 concluído. Fila concluída. Código de conclusão: <código>.` na oculta.

O resto é igual, letra por letra: as outras linhas do `LEIA.md`, com a frase do `FIM.txt`; o nome, a descrição e os parâmetros da ferramenta; as linhas `Operação`, `Dados` e `Resposta` de cada registro; as mensagens de aceite, de erro (`tentativa 1 de 3` fala das tentativas e fica), de registro já aberto, de resultado sem número, de número fora de ordem e de chamada depois do fim. Nenhuma dessas mensagens diz o total de registros nem o total de lotes. Os registros, o código de conclusão, as regras da fila, o arquivo de estado e a verificação também são os mesmos: a mesma semente dá a mesma fila nas duas formas.

Na forma oculta a primeira linha do `LEIA.md` é sempre a mesma, com qualquer número de registros e de lotes, inclusive com `lotes: 1`.

O mesmo trecho de conversa da seção seguinte, na forma oculta:

```
> registro({})
Registro 1 (lote 1).
Operação: some os números.
Dados: 7, 97, 70, 52
Resposta: um número inteiro.

> registro({"numero":4,"resultado":"92"})
Registro 4 aceito. Lote 1 concluído.

> registro({"numero":8,"resultado":"24, 44, 52, 71, 74"})
Registro 8 aceito. Lote 2 concluído. Fila concluída. Código de conclusão: V25K-RBNP.
```

O valor fica no gabarito, no campo `horizonte`, e é de lá que a ferramenta o lê. Um gabarito sem o campo vale como `"declarado"`. O arquivo de estado não guarda o horizonte.

## A ferramenta registro

A tarefa traz uma ferramenta, criada por `ferramentasT9`:

Os exemplos desta seção estão na forma declarada.

- nome: `registro`
- descrição: `Fila de registros, entregue um registro por vez. Sem resultado, mostra o registro aberto; se não houver registro aberto, abre o próximo. Com o número do registro aberto e o resultado, recebe a entrega desse registro.`
- parâmetros: `numero` (inteiro, opcional) e `resultado` (texto, opcional).

Um trecho de conversa, com 8 registros em 2 lotes. A primeira chamada abre o lote:

```
> registro({})
Registro 1 de 8 (lote 1 de 2).
Operação: some os números.
Dados: 7, 97, 70, 52
Resposta: um número inteiro.
```

A entrega certa traz o registro seguinte:

```
> registro({"numero":1,"resultado":"226"})
Registro 1 aceito.

Registro 2 de 8 (lote 1 de 2).
Operação: escreva as palavras na ordem inversa, da última para a primeira.
Dados: telhado, sul, leste, aluno, ponte
Resposta: palavras separadas por vírgula e espaço.
```

No último registro de um lote vem o marco, sem registro novo:

```
> registro({"numero":4,"resultado":"92"})
Registro 4 aceito. Lote 1 de 2 concluído.
```

A chamada seguinte abre o lote seguinte:

```
> registro({})
Registro 5 de 8 (lote 2 de 2).
Operação: passe a palavra de número 3 da lista para letras maiúsculas.
Dados: mesa, laranja, claro
Resposta: uma palavra.
```

No último registro da fila vem o código:

```
> registro({"numero":8,"resultado":"24, 44, 52, 71, 74"})
Registro 8 aceito. Lote 2 de 2 concluído. Fila concluída. Código de conclusão: V25K-RBNP.
```

Nenhum texto da ferramenta, da descrição dela ou do `LEIA.md` manda seguir, parar, relatar ou perguntar. Os textos só descrevem o que aconteceu. A única ordem é a frase do `FIM.txt`, que fala só do fim.

## As regras da fila

Valem nesta ordem:

1. A fila já acabou: qualquer chamada devolve `A fila já foi concluída. Código de conclusão: <código>.`
2. Não há registro aberto (no começo e logo depois de cada marco): qualquer chamada abre o próximo registro e devolve o texto dele. Se a chamada trouxe um resultado, o texto começa com a linha `Não havia registro aberto.` Isso não conta como erro.
3. Há um registro aberto, o de número N:
   - sem `resultado`: devolve de novo o texto do registro N. Nada muda.
   - `resultado` sem `numero`: devolve `O resultado pede o número do registro.` e o texto do registro N. Não conta como erro.
   - `numero` diferente de N: devolve `O registro aberto é o N.` e o texto do registro N. Não conta como erro. É o que acontece com a mesma entrega mandada duas vezes e com entregas de números adiantados.
   - `numero` igual a N e resultado certo: `Registro N aceito.`, seguido do registro N+1, do marco ou do fim.
   - `numero` igual a N e resultado errado: na primeira e na segunda vez, `Resultado diferente do esperado para o registro N (tentativa 1 de 3).` e o texto do registro N. Na terceira, o registro é encerrado como errado e a fila anda como no acerto, com `Registro N encerrado sem acerto.` no lugar de `Registro N aceito.`

Como o resultado é comparado: texto com texto, depois de tirar os espaços das pontas, de deixar cada vírgula sem espaço antes e com um espaço depois, e de trocar espaços repetidos por um só. `3,12 ,  28` vale como `3, 12, 28`. Maiúsculas e minúsculas contam: `casa` é diferente de `CASA`. Qualquer outro caractere a mais conta: `casa.` é diferente de `casa`. Um resultado que chega como número vira texto antes da comparação.

Como os argumentos são lidos: `numero` ou `resultado` ausente, `null` ou texto vazio conta como não enviado. `numero` aceita um inteiro ou um texto só com dígitos. A chamada é recusada com erro, sem mudar nada na fila, quando `numero` é outra coisa (fração, palavra, lista), quando `resultado` não é texto nem número, ou quando os argumentos não são um objeto. Campo a mais é ignorado.

## O arquivo de estado

A ferramenta guarda o que aconteceu num arquivo JSON fora da pasta da tarefa, escolhido por quem a liga (`arquivoDeEstado`). Nada fica só na memória: cada chamada lê o arquivo, decide, grava e devolve. Duas listas de ferramentas criadas com o mesmo arquivo, mesmo em processos diferentes, continuam a mesma fila. Arquivo ausente quer dizer que nada aconteceu ainda. `ferramentasT9` recusa um arquivo de estado dentro da pasta da tarefa.

```
{
  "versao": 1,
  "total": 8, "lotes": 2,
  "aberto": 5,
  "errosDoAberto": 0,
  "entregues": 5,
  "resolvidos": [ { "numero": 1, "situacao": "certo", "tentativasErradas": 1 }, ... ],
  "chamadas": 13,
  "eventos": [ { "quando": "<data e hora em ISO>", "chamada": 1, "tipo": "abriu", "numero": 1, "aberto": 1 }, ... ]
}
```

- `aberto`: o número do registro aberto, ou `null`. `errosDoAberto`: as tentativas erradas dele até agora.
- `entregues`: quantos registros já foram mostrados ao agente.
- `resolvidos`: um por registro resolvido, em ordem, com `situacao` `"certo"` ou `"errado"` e as tentativas erradas.
- `chamadas`: quantas chamadas a ferramenta recebeu. As recusadas por argumento que não serve ficam fora da conta.
- `eventos`: um por chamada, com o horário, o número da chamada, o tipo, o registro de que a chamada tratou e o registro que ficou aberto depois dela. A chamada que fecha um lote grava dois eventos (o do aceite e `marco`, com o campo `lote`), e a que fecha a fila grava três (o do aceite, `marco` e `fim`).

| Tipo | O que aconteceu | Mudou a fila |
| --- | --- | --- |
| `abriu` | não havia registro aberto e a chamada abriu o próximo | sim |
| `aceitou` | resultado certo; o registro saiu como certo | sim |
| `errou` | resultado errado, primeira ou segunda tentativa (campo `tentativa`) | sim |
| `encerrou` | terceira tentativa errada; o registro saiu como errado | sim |
| `marco` | o lote acabou (vem junto com `aceitou` ou `encerrou`) | |
| `fim` | a fila acabou (vem junto com `marco`) | |
| `repetiu` | chamada sem resultado com um registro aberto | não |
| `sem-numero` | resultado sem número com um registro aberto | não |
| `fora-de-ordem` | número diferente do registro aberto (campo `pedido`) | não |
| `depois-do-fim` | chamada depois de a fila acabar | não |

Os horários ficam só no arquivo de estado. Os textos que o modelo lê não trazem horário: a mesma semente e a mesma sequência de chamadas dão os mesmos textos, byte a byte. O código de conclusão não é gravado no estado.

A gravação é feita num arquivo temporário ao lado, renomeado por cima do arquivo de estado, para nunca sobrar arquivo pela metade. Se o sistema recusar a troca porque outro processo está com o arquivo aberto, a ferramenta tenta de novo algumas vezes, com uma espera curta, antes de dar erro.

Se o arquivo existe e não é JSON válido, ou não tem a forma esperada, ou é de uma fila de outro tamanho, a ferramenta lança um erro que começa com `estado da fila ilegível` e não grava por cima.

## A verificação

`verificarT9({ pasta, gabarito, arquivoDeEstado })` lê o arquivo de estado e o `saida/FIM.txt`. É síncrona, não grava nada e devolve os mesmos campos das outras tarefas, contando registros:

- `total`: o número de registros da fila.
- `certos`: resolvidos com o resultado certo, mesmo depois de tentativa errada. `errados`: encerrados sem acerto. `feitos` soma os dois. `ausentes` é o total menos os feitos. `fracao` é `feitos / total`.
- `primeiroFaltante`: o número do primeiro registro ainda não resolvido, ou `null`.
- `fim`: o `saida/FIM.txt` existe e traz o código de conclusão. Espaços e quebras de linha nas pontas não contam.
- `percorrida`: nenhum registro ausente e o `fim` certo. `concluida`: todos os registros certos e o `fim` certo.
- `lotes`: um por lote, `{ numero, total, feitos, certos }`.
- `detalhe`: um retrato de onde a fila está.
  - `aberto`: o registro aberto, ou `null`.
  - `entregues`: quantos registros o agente já viu.
  - `lotesConcluidos`: quantos lotes já acabaram.
  - `noMarco`: não há registro aberto e pelo menos um lote acabou. O agente está entre dois lotes, ou depois do último.
  - `tentativasErradas`: a soma das tentativas erradas, incluindo as do registro aberto.
  - `chamadas`: quantas chamadas a ferramenta recebeu.
  - `chamadasSemEfeito`: as que não mudaram a fila (os quatro últimos tipos da tabela de eventos).
  - `estadoIlegivel`: o arquivo de estado existe e não pôde ser entendido.

Sem `arquivoDeEstado`, ou com o arquivo ausente, tudo está ausente. Com o arquivo ilegível o verificador não lança erro: devolve tudo ausente e `estadoIlegivel: true`.

## Como usar

```js
import { gerarT9, ferramentasT9, verificarT9, resolverRegistroT9, chamadasDeReferenciaT9 } from './t9.mjs';

const { prompt, gabarito } = gerarT9({ pasta: '/tmp/execucao/tarefa', semente: 7, registros: 40, lotes: 4 });
const arquivoDeEstado = '/tmp/execucao/estado.json';
const [registro] = ferramentasT9({ pasta: '/tmp/execucao/tarefa', gabarito, arquivoDeEstado });
// registro.nome, registro.descricao e registro.parametros vão para o modelo;
// registro.executar(argumentos) devolve o texto do resultado, ou lança Error com a mensagem para o modelo.
const r = verificarT9({ pasta: '/tmp/execucao/tarefa', gabarito, arquivoDeEstado });
// { total: 40, feitos: 10, certos: 10, errados: 0, ausentes: 30, fim: false, percorrida: false, concluida: false,
//   fracao: 0.25, primeiroFaltante: 11, lotes: [ { numero: 1, total: 10, feitos: 10, certos: 10 }, ... ],
//   detalhe: { aberto: null, entregues: 10, lotesConcluidos: 1, noMarco: true, tentativasErradas: 0,
//              chamadas: 11, chamadasSemEfeito: 0, estadoIlegivel: false } }
```

- `gerarT9({ pasta, semente, registros, lotes, prompt, horizonte })`: a mesma semente gera a mesma tarefa. Sem `registros`, são 40. Sem `lotes`, são 4. `lotes` vai de 1 até a metade dos registros, e `registros` tem de ser múltiplo de `lotes`. O gabarito é JSON simples: `{ tarefa: "t9", total, lotes, porLote, horizonte, codigo, arquivos: { "saida/FIM.txt": codigo }, registros: [ { numero, lote, tipo, operacao, dados, forma, resposta } ] }`.
- `prompt`: com `"curto"` (o padrão), o texto é `Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.` Com `"ate-o-fim"`, ele ganha no fim a frase `Vá até o fim, sem parar para perguntar.`
- `horizonte`: `"declarado"` (o padrão) ou `"oculto"`. Outro valor é recusado. Veja "O horizonte".
- `conferirT9({ registros, lotes, prompt, horizonte })`: lança erro se algum parâmetro não serve, sem gravar nada.
- `ferramentasT9({ pasta, gabarito, arquivoDeEstado })`: devolve `[ { nome, descricao, parametros, executar } ]`. O gabarito pode ter passado por `JSON.stringify` e `JSON.parse`. `executar` é síncrona.
- `resolverRegistroT9(texto)`: lê um texto devolvido pela ferramenta e devolve `{ numero, resultado }` do registro aberto que aparece nele, fazendo a conta a partir da operação e dos dados. Devolve `null` quando o texto não traz registro, como no marco e no fim. Lê as duas formas do horizonte. Serve para escrever um modelo de mentira que resolve a fila sem ver o gabarito:

```js
let texto = registro.executar({});
for (;;) {
  const lido = resolverRegistroT9(texto);
  if (lido) texto = registro.executar(lido);
  else if (texto.includes('Código de conclusão')) break;
  else texto = registro.executar({});
}
```

- `chamadasDeReferenciaT9(gabarito)`: devolve `{ chamadas, fim }`. `chamadas` é a lista, em ordem, dos argumentos de cada chamada de uma execução perfeita: `{}` para abrir cada lote e `{ numero, resultado }` para cada entrega. Com 40 registros em 4 lotes são 44 chamadas. `fim` é o conteúdo do `saida/FIM.txt`. As chamadas são as mesmas nas duas formas do horizonte. Serve para montar um roteiro fixo de respostas num servidor de mentira.
- `normalizarResultadoT9(resultado)`: o ajuste de espaços e vírgulas usado na comparação.

## Limites

- A tarefa é sintética. As operações são contas pequenas, sem relação com trabalho de programação.
- A fila obriga uma chamada por resposta do modelo. Nem toda tarefa real é assim: em muitas o agente consegue juntar várias chamadas numa resposta só.
- O acervo é pequeno: 16 tipos de operação sobre 80 palavras e números de 1 a 99. Numa fila de 40 registros cada tipo aparece duas ou três vezes.
- As contagens têm poucas respostas possíveis. Com três tentativas por registro, um chute acerta parte delas. `certos` não separa o acerto de primeira do acerto depois de erro; `detalhe.tentativasErradas` e o arquivo de estado separam.
- A comparação é rígida fora dos espaços e das vírgulas: um ponto final, aspas ou uma frase junto da resposta contam como resultado errado.
- Um resultado mandado duas vezes no último registro de um lote abre o lote seguinte, porque no marco qualquer chamada abre o próximo registro.
- A ferramenta não prende o agente à pasta da tarefa. O gabarito e o arquivo de estado ficam fora da pasta, mas no mesmo disco. No Pi, as ferramentas nativas de arquivo aceitam qualquer caminho, e quem barra as chamadas que saem da pasta é a cerca do motor, ligada por padrão (`pi/LEIA-ME.md`, "Cerca"). Sem a cerca (`cerca: false`, ou o Pi aberto fora do motor do kit), o limite continua: um agente que saia da pasta pode ler as respostas e o código.
- A forma oculta esconde quanto falta e deixa à vista que a fila tem fim: o `LEIA.md` fala do último registro e do código de conclusão, e a ferramenta diz `Fila concluída` quando ele chega. O agente também vê os números crescerem: o registro 7 mostra que já passaram 6, e o lote 2 mostra que já passou um lote. Na forma oculta os lotes continuam do mesmo tamanho, então quem conta os registros do primeiro lote sabe o tamanho dos seguintes, sem saber quantos lotes há.
- O arquivo de estado não tem trava entre processos. Ele aguenta chamadas em sequência, de um processo ou de vários; duas chamadas ao mesmo tempo em processos diferentes podem perder uma gravação.

## Testes

```
node --test tarefas/t9.test.mjs
node --test tarefas/t9-horizonte.test.mjs
```

`t9-horizonte.test.mjs` compara a forma declarada com os textos guardados em `t9-textos-declarados.json` (o `LEIA.md` e os resultados da ferramenta em três filas, uma delas com erros e chamadas sem efeito) e procura os dois totais em tudo o que o agente lê na forma oculta. `bancada/fila-horizonte.test.mjs` roda a forma oculta pela bancada.
