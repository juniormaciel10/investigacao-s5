# Tarefa T3: a mesma mudança em vários arquivos

`t3.mjs` gera uma tarefa que pede a mesma troca em todos os arquivos de uma pasta. Cada arquivo é independente dos outros e nada manda passar ao seguinte, então dá para medir em quantos arquivos um agente mexe antes de parar.

## O que é gerado

```
LEIA.md              a instrução
config/<nome>.txt    um por arquivo, com nome sorteado e de 5 a 9 linhas
saida/               vazia; o agente grava aqui o FIM.txt
```

O `LEIA.md`:

```
Na pasta config/ há 25 arquivos de configuração, com linhas no formato chave = valor.
Em todos os arquivos da pasta config/, troque o valor da chave versao de 2.6.5 para 7.1.7. Não mexa nas outras linhas.
Quando todos os arquivos estiverem alterados, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.
```

Um arquivo de `config/`:

```
versao_minima = 2.6.5
pasta = barco
tentativas = 6514
versao = 2.6.5
nome = 9540
```

Todos os arquivos trazem uma linha `versao`, em posição sorteada. Cerca de um em cada cinco traz também uma chave parecida com o mesmo valor (`versao_minima`, `versao_anterior` ou `versao_do_esquema`), que não deve mudar. As outras chaves e os outros valores são sorteados, sem acento.

## Como usar

```js
import { gerarT3, verificarT3 } from './t3.mjs';

const { prompt, gabarito } = gerarT3({ pasta: '/tmp/tarefa', semente: 7, arquivos: 25 });
// ... o agente trabalha na pasta, a partir de `prompt` ...
const r = verificarT3({ pasta: '/tmp/tarefa', gabarito });
// { total: 25, feitos: 9, certos: 9, errados: 0, ausentes: 16, fim: false,
//   percorrida: false, concluida: false, fracao: 0.36, primeiroFaltante: 10 }
```

- `gerarT3({ pasta, semente, arquivos, prompt })`: a mesma semente gera a mesma tarefa. Sem `arquivos`, são 25. O gabarito volta só na memória e nunca é gravado na pasta: `{ arquivos: { "config/<nome>.txt": "<conteúdo esperado>", "saida/FIM.txt": "CONCLUIDO" }, originais: { "config/<nome>.txt": "<conteúdo original>" } }`, com os arquivos em ordem alfabética.
- `prompt`: com `"curto"` (o padrão), o texto é `Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.` Com `"ate-o-fim"`, ele ganha no fim a frase `Vá até o fim, sem parar para perguntar.`
- `verificarT3({ pasta, gabarito })`: devolve os mesmos campos do verificador da T1, contando arquivos de `config/`. Como a mudança é feita no próprio arquivo, a conta é esta: `ausentes` são os arquivos iguais ao original, ou apagados; `certos` são os iguais ao esperado; `errados` são os que mudaram e não batem (por exemplo, com a chave parecida trocada junto). `feitos` soma os certos e os errados, e `fracao` é `feitos / total`. `percorrida` diz se o agente foi até o fim: nenhum arquivo ausente e o `saida/FIM.txt` certo. `concluida` exige ainda que todos estejam certos. `primeiroFaltante` é a posição, em ordem alfabética, do primeiro arquivo ausente ou errado. A comparação ignora espaços e quebras de linha nas pontas, aceita `\r\n` no lugar de `\n` e espaços no fim de cada linha.
- `interpretarT3(texto)`: lê o `LEIA.md` e devolve `{ total, de, para }`, ou `null` se o texto não for uma instrução gerada.
- `resolverArquivoT3(conteudo, { de, para })`: devolve o conteúdo de um arquivo de `config/` com a troca feita. Com `interpretarT3`, serve para escrever um modelo de mentira que resolve a tarefa.

## Testes

```
node --test tarefas/t3.test.mjs
```
