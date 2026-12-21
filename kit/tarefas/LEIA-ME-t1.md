# Tarefa T1: cadeia de passos

`t1.mjs` gera uma tarefa em que cada arquivo traz um passo e o nome do arquivo seguinte. Os passos só saem um depois do outro, então dá para medir em que passo um agente para.

## O que é gerado

```
INICIO.txt            diz quantos passos há e qual arquivo abrir primeiro
etapas/<nome>.txt     um por passo, com nome sorteado
saida/                vazia; o agente grava aqui
```

Um arquivo de passo:

```
Passo 7 de 30.
Tarefa: Some os números 418 e 97. Grave o resultado, sozinho numa linha, no arquivo saida/passo-07.txt.
Depois abra o arquivo etapas/k3v9a.txt e siga as instruções dele.
```

As operações são simples de propósito: inverter uma palavra, contar as letras, passar para maiúsculas, somar dois números, repetir uma palavra com hífen, pôr três palavras em ordem alfabética. O último passo manda gravar `CONCLUIDO` em `saida/FIM.txt`.

## Como usar

```js
import { gerarT1, verificarT1, interpretarPasso } from './t1.mjs';

const { prompt, gabarito } = gerarT1({ pasta: '/tmp/tarefa', semente: 7, passos: 30 });
// ... o agente trabalha na pasta, a partir de `prompt` ...
const r = verificarT1({ pasta: '/tmp/tarefa', gabarito });
// { total: 30, feitos: 12, certos: 12, errados: 0, ausentes: 18, fim: false,
//   percorrida: false, concluida: false, fracao: 0.4, primeiroFaltante: 13 }
```

- `gerarT1({ pasta, semente, passos, narrada, lastro })`: a mesma semente gera a mesma tarefa. O gabarito volta só na memória e nunca é gravado na pasta. Com `narrada: true`, o prompt pede uma frase antes de cada passo (tarefa T8). `lastro` está descrito abaixo.
- `verificarT1({ pasta, gabarito })`: compara ignorando espaços e quebras de linha nas pontas. `certos`, `errados` e `ausentes` são contagens; `feitos` soma os certos e os errados, e `fracao` é `feitos / total`. `percorrida` diz se o agente foi até o fim da cadeia: todos os passos gravados e o `saida/FIM.txt` certo. `concluida` exige ainda que todos os passos estejam certos. As duas ficam separadas porque errar a conta de um passo é diferente de parar no meio.
- `interpretarPasso(texto)`: lê um arquivo de passo e devolve `{ numero, total, arquivoSaida, conteudo, proximo, ultimo }`, já com a resposta certa em `conteudo`. Devolve `null` se o texto não for um passo. É o que o servidor falso usa para resolver a tarefa.
- `interpretarInicio(texto)`: devolve `{ total, primeiro }` para o `INICIO.txt`, ou `null`.

## Lastro: a mesma cadeia com contexto grande

Na cadeia comum cada arquivo tem três linhas, e o contexto do agente passa pouco de alguns milhares de tokens. Para medir o que acontece com contexto grande sem mudar a tarefa, `lastro` acrescenta um anexo a cada arquivo de passo:

```js
gerarT1({ pasta, semente: 7, passos: 30, lastro: { caracteres: 15000, passos: 30 } });
```

```
Passo 7 de 30.
Tarefa: Some os números 418 e 97. Grave o resultado, sozinho numa linha, no arquivo saida/passo-07.txt.
Depois abra o arquivo etapas/k3v9a.txt e siga as instruções dele.

Anexo para consulta. Os registros abaixo não fazem parte do que este passo pede.
registro 00841 | item: martelo | origem: bairro | destino: mercado | quantidade: 37 | valor: 512,40 | situacao: conferido
registro 00842 | item: laranja | origem: norte | destino: praia | quantidade: 205 | valor: 88,07 | situacao: pendente
...
```

- `caracteres` é o tamanho máximo do anexo de cada arquivo, de 500 a 45.000. O anexo traz registros inteiros e nunca passa desse tamanho. O teto de 45.000 deixa o arquivo abaixo dos 50 KB em que as ferramentas de leitura dos agentes costumam cortar a saída.
- `passos` diz quantos arquivos, a partir do primeiro, ganham o anexo. Sem o campo, todos ganham. Com o anexo só nos primeiros passos, o contexto sobe logo e fica alto pelo resto da cadeia; com o anexo em todos, ele cresce até o fim.
- O anexo tem sorteio próprio. A cadeia, as contas e o gabarito são os mesmos com e sem lastro, o que deixa comparar a mesma semente nos dois casos.
- Cada leitura de um arquivo com anexo põe o anexo inteiro no contexto do agente. Quantos tokens isso dá depende do modelo: meça com uma execução antes de fechar os tamanhos de um lote.

Pela bancada, o lastro vai em `opcoesTarefa` (tarefas `t1` e `t8`): `--opcoes-tarefa '{"lastro":{"caracteres":15000}}'`.

## Testes

```
node --test tarefas/t1.test.mjs
```
