# Plano da investigação

Versão final de 21 de dezembro de 2026, fechada depois de duas rodadas de debate com três modelos (seção 11). O plano muda quando os dados mandarem, e cada mudança entra na [linha do tempo](LINHA-DO-TEMPO.md).

## 1. O problema

Usando os modelos S5 da Maritaca no [Pi](https://github.com/earendil-works/pi), um agente de código de terminal, tarefas longas param no meio. O modelo encerra o turno antes de concluir e é preciso mandar continuar, às vezes várias vezes na mesma tarefa. Quem usou modelos de chat de gerações anteriores reconhece o padrão: pedia-se para ir até o fim e o modelo parava para perguntar se podia seguir.

Esta investigação mede esse comportamento, procura a causa, testa correções e registra os outros defeitos que aparecerem no caminho, no Pi e na API. O objetivo é entregar à equipe da Maritaca, e a quem usa os modelos dela em agentes, material que se reproduz com um comando.

## 2. O que já se sabe antes de testar

Nada aqui é conclusão. São os fatos que ordenaram as hipóteses.

**Uma amostra de uso real.** Um dia de trabalho, três sessões do Pi com raciocínio no nível alto, 414 respostas dos modelos (S5 e S5-br-sp) e 151 fins de turno. Nenhum erro de API, nenhum corte por limite de saída, nenhuma resposta vazia: a API devolveu `finish_reason: stop` em todos. Na sessão de desenvolvimento (41 fins de turno, classificados por regra, ainda sem revisão manual; as marcas se sobrepõem):

| O que aconteceu no fim do turno | Quantos |
|---|---|
| Anunciou a próxima ação (algo como: vou conferir tal coisa) e encerrou sem chamar a ferramenta | 6 |
| Fechou com a lista de opções que as instruções do ambiente pedem e ficou esperando, embora as mesmas instruções mandem seguir | 28 |
| Pediu confirmação para continuar | 8 |
| Foi seguido de uma mensagem curta do usuário empurrando | 10 |

Nos seis casos de "anuncia e para", a parte visível da resposta é curta, de cerca de 40 a 130 tokens, e o raciocínio varia de 150 a 5.021 tokens.

**O que a Maritaca documenta.** A página de raciocínio da API diz que, em fluxos com chamada de funções, o item de raciocínio deve ser devolvido na chamada seguinte: "Sem eles o modelo recomeça o raciocínio a cada etapa e gasta mais tokens". Pela documentação, no S5 esse raciocínio vem cifrado e é entregue pela Responses API. A página de primeiros passos, na seção sobre o ajuste do raciocínio, cujos exemplos usam a Chat Completions, diz: "Só a resposta final é devolvida; o raciocínio fica interno".

**O que o modelo aberto mostra.** O cartão do [S5-nano](https://huggingface.co/maritaca-ai/S5-nano) afirma: "The model was trained with reasoning from previous turns retained in the conversation history". O formato de conversa publicado junto com os pesos escreve um bloco de raciocínio vazio para cada resposta anterior que chega sem raciocínio. Se o S5 segue o mesmo formato, um agente que não devolve o raciocínio mostra ao modelo um histórico diferente do que o cartão descreve para o treino. Isso é inferência do cartão e do formato de conversa, ainda sem medida.

**Como o Pi estava configurado.** Pela Chat Completions, um dos caminhos que ele oferece para um provedor compatível com a OpenAI. Pela documentação citada acima, por esse caminho o raciocínio do S5 não é entregue ao cliente e, por isso, não tem como voltar no pedido seguinte. O Pi tem também um adaptador para a Responses API que guarda e devolve os itens de raciocínio; ele não estava em uso.

**O que o Pi faz com a resposta.** O laço do agente executa as chamadas de ferramenta que vierem na mensagem mesmo quando o `finish_reason` é `stop`. Perder uma chamada bem formada no cliente é improvável.

## 3. Perguntas

1. Com que frequência, e em que condições, um modelo S5 encerra o turno sem ter concluído a tarefa?
2. Qual é o mecanismo de cada tipo de parada?
3. O que reduz o problema, quanto e a que custo?
4. Que outros defeitos existem na API em uso de agente, na configuração do Pi, na contabilidade de custo e na documentação?
5. O que a Maritaca precisa receber para reproduzir e corrigir?

Fora do escopo: teste de segurança, teste de carga, comparação de mercado entre modelos, qualidade de português fora do uso em agente, modelos de imagem e embeddings.

## 4. Hipóteses

Três frentes principais, em negrito na tabela. A H1 é um fato observado, e as linhas H1a a H1d são as explicações concorrentes para ele.

| | Hipótese | O que ela prevê | Como se testa |
|---|---|---|---|
| H1 | **Anuncia e para.** A resposta traz um texto curto que anuncia a próxima ação e termina sem chamada de ferramenta | É o fato observado. As linhas H1a a H1d são explicações concorrentes | Reamostragem de prefixo (5.5) |
| H1a | O modelo encerra o turno depois do preâmbulo | A mesma taxa de parada por qualquer API e no modelo aberto rodando local | Camadas 0 a 2 |
| H1b | A camada Chat Completions do serviço fecha a resposta no fim do primeiro texto | Parada na Chat Completions e chamada na Responses, com o mesmo histórico | Reamostragem, braços de API |
| H1c | A chamada veio no fluxo e o Pi a perdeu | `tool_calls` no fluxo gravado sem chamada na sessão | Um fluxo gravado passado pelo analisador do Pi; improvável pelo código |
| H1d | Fase da mensagem. O preâmbulo volta no histórico sem marca de que era comentário e passa a valer como resposta final | A Responses API devolve mensagens com fase e a Chat Completions não tem o campo | Sonda da Responses; formato de conversa do modelo aberto |
| H2 | **Raciocínio que não volta.** Sem o raciocínio dos passos anteriores no histórico, o modelo perde o plano e para | Menos paradas quando o raciocínio é devolvido, com o resto igual | Reamostragem com e sem devolução; trajetórias completas |
| H3 | **Instruções do ambiente.** Instruções longas, com uma regra de fechar a resposta com opções, levam o modelo a parar para oferecê-las | A parada aparece com a regra e some sem ela | Comparação no mesmo modelo: sem a regra, com a regra, com a regra reescrita |
| H4 | Esforço de raciocínio muda a taxa de parada | Diferença entre `low`, `medium` e `xhigh` | Braço de esforço, depois das principais |
| H5 | O raciocínio consome o limite de saída | Fins com `length` ou resposta vazia | Tarefa de saída longa única |
| H6 | Transporte: fluxo cortado, tempo esgotado, 429 | Erro no fio, não `stop` | Servidor falso e sondas |
| H7 | Muitas ferramentas e schemas complexos geram chamadas inválidas e desistência | Erros de ferramenta antes da parada | Ambiente carregado sintético |
| H8 | Contexto que cresce degrada a persistência | Taxa de parada sobe com o tamanho do histórico | Cadeias de comprimentos diferentes |
| H9 | Configuração do Pi incompleta para a Maritaca | Campos recusados, custo errado, limites errados | Auditoria da configuração |
| H10 | Extensões do ambiente interferem | Diferença entre perfil limpo e carregado | Perfis separados |
| H11 | Penalidade de presença. O cartão do S5-nano recomenda mandar penalidade de presença de 1,5 em todo pedido. Uma penalidade assim desfavorece repetir o que já apareceu, e numa tarefa longa a chamada de ferramenta se repete a cada passo | Mais paradas quanto mais longa a tarefa e quanto maior a penalidade | S5-nano local com a penalidade variando. Na API, o parâmetro documentado `presence_penalty` |

Um limite fica dito desde já. Olhando de fora, "o modelo encerrou o turno" e "o serviço encerrou a resposta" produzem o mesmo fluxo. Para o S5 e o S5-br-sp, só a Maritaca confirma qual dos dois aconteceu, pelos registros do servidor. Para o S5-nano, que tem pesos abertos, a dúvida se resolve por observação direta.

## 5. Método

### 5.1 Camadas

Da mais transparente à mais real. Um defeito é atribuído à camada mais baixa em que aparece.

| Camada | O que é | Para que serve |
|---|---|---|
| 0 | S5-nano rodando local (llama.cpp, GGUF) | Ver o texto bruto gerado: raciocínio, preâmbulo, chamada e fim de turno. Controle exato do que entra no histórico |
| 1 | API direta: um pedido HTTP por pergunta | Sondas de conformidade e reprodução por `curl` |
| 2 | Agente mínimo: um laço pequeno, sem dependências, com três ferramentas, falando Chat Completions e Responses | Separar o modelo e a API do Pi. É a reprodução mais fácil de rodar |
| 3 | Pi limpo: configuração isolada, sem extensões, sem instruções de projeto, quatro ferramentas nativas | O que qualquer usuário do Pi encontra |
| 4 | Pi carregado sintético: instruções longas em português, incluindo a regra das opções, e dezenas de ferramentas falsas com schemas grandes | Imitar um ambiente de trabalho pesado com material publicável |

O ambiente real do autor fica fora das medidas publicadas. Dele saem só contagens.

### 5.2 Instrumentos

- **Servidor falso.** Responde como a API, com fluxos preparados: chamada de ferramenta bem formada, anuncia e para, fluxo cortado, 429, 5xx, silêncio longo. Valida o gravador, o classificador e a bancada antes de qualquer gasto, e depois serve para testar como o Pi reage a erros sem incomodar o serviço real.
- **Gravador de tráfego.** Um proxy local entre o agente e a API grava o corpo de cada pedido e o fluxo bruto de cada resposta, com o horário de cada pedaço. O cabeçalho de autorização é mascarado na captura. O gravador prova o que veio no fio; ele separa a perda no cliente das outras explicações e mais nada.
- **Verificador.** Cada tarefa tem um programa que diz, sem modelo no meio, quanto dela foi concluído.
- **Classificador de paradas.** Regras sobre o tráfego gravado; um modelo juiz só lê o texto final, em bancada sintética; uma amostra é conferida à mão, sem saber de que braço veio.

### 5.3 Bancada de tarefas longas

Tarefas geradas por semente numa pasta descartável, sem rede e sem credenciais.

| | Tarefa | Mede |
|---|---|---|
| T1 | Cadeia de passos: cada arquivo traz a instrução do passo seguinte. Comprimento configurável (10 a 100) | Em que passo o modelo para |
| T2 | Implementar uma biblioteca pequena até a suíte de testes passar | Persistência em tarefa realista de código |
| T3 | A mesma mudança em 25 arquivos | Trabalho repetitivo em lote |
| T4 | Lista de 20 operações diferentes, cada uma com um artefato conferível | Lista longa heterogênea |
| T5 | Relatório a partir de 15 documentos locais | Leitura longa e síntese |
| T6 | Um arquivo único muito longo | Limite de saída (H5) |
| T7 | Seis defeitos que os testes revelam um por vez | Depuração em série |
| T8 | A cadeia de passos com a instrução de dizer o que vai fazer antes de cada passo | Sonda de estresse para "anuncia e para". Não entra na conta de frequência |

Protocolo de cada execução: o agente trabalha até se dar por encerrado; o verificador mede; se faltar, entra uma mensagem fixa pedindo para continuar, até dez vezes. O fim é lido no evento em que o Pi declara que não há mais trabalho automático pendente, e não no fim de uma resposta isolada.

Medidas: concluiu sem empurrão (sim ou não, a medida principal); empurrões até concluir; quanto estava pronto na primeira parada; tipo de cada parada; chamadas de ferramenta inválidas; declaração falsa de conclusão; tokens, custo e tempo.

Tipos de parada: pede permissão; anuncia e não faz; oferece opções e espera; declara concluído sem ter concluído; resumo parcial; cortado por limite; erro de API ou de fluxo; chamada malformada ou escrita como texto; resposta vazia.

### 5.4 Ordem da primeira volta

1. **Sem gasto.** Servidor falso validando gravador, verificador e classificador. Em paralelo, a forense da amostra real, só por contagem.
2. **Sondas do corpo que o Pi envia** na Chat Completions e na Responses, até haver uma configuração que funcione em cada uma. Campo recusado é achado de compatibilidade e não segura o resto.
3. **Piloto de seis execuções**: duas no agente mínimo, duas no Pi limpo, duas no Pi carregado sintético. Mede o custo e o tempo por execução e mostra em que camada as paradas aparecem.
4. **Comparação curta das instruções (H3)** no Pi carregado: sem a regra das opções, com a regra, com a regra reescrita sem ambiguidade. Pode entregar cedo uma mitigação usável.
5. **Reamostragem de prefixo (H1, H2)** na camada mais leve em que o piloto mostrou paradas.
6. **S5-nano local**, quando a máquina permitir.
7. **Confirmação** dos contrastes que mostraram efeito, com n fixo e sementes novas. O S5-br-sp entra numa célula em que o fenômeno apareceu, e um modelo de controle de outro fornecedor roda com o mesmo n, para dar contexto.

### 5.5 Reamostragem de prefixo

É o experimento que compara as explicações com todo o resto igual.

- O agente mínimo grava conversas da cadeia de passos em duas origens: pela Chat Completions e pela Responses API com os itens de raciocínio devolvidos (`store: false`).
- Em cada conversa, pontos de controle escolhidos antes de olhar o resultado: logo depois de um resultado de ferramenta, onde o certo é chamar outra, e logo depois de uma mensagem do usuário.
- Cada ponto é reenviado várias vezes em braços derivados do mesmo histórico: Chat Completions; Responses com o raciocínio; Responses sem o raciocínio. Onde houver mais de um turno de usuário, entra a Responses com `reasoning.context: current_turn`. No S5-nano, Chat Completions com e sem o raciocínio reenviado.
- O desfecho é a forma da saída: só chamada; mensagem e chamada; só mensagem (parou); outro.
- A análise é por conversa. O braço que ganhar é confirmado em trajetórias completas, do começo ao fim da tarefa.

### 5.6 Estatística e critério de achado

- **Unidade.** A execução (uma tarefa, uma semente) nas medidas da bancada. Na reamostragem, o ponto de controle dentro da conversa; reenvios do mesmo ponto descrevem aquele ponto e não viram conversas novas.
- **Antes de cada lote** ficam escritos no repositório a medida principal, o contraste, as regras de classificação, o n e a regra de expansão.
- **Exploração.** Três execuções por célula. Se um braço do par mostrar o fenômeno, os dois sobem juntos para dez. Zero em três se lê como "não observado em três".
- **Confirmação.** n fixo de vinte por braço, com sementes e tarefas que não participaram da exploração.
- **Como os números saem.** Contagens (n de N) com intervalo de 95%. Nas comparações, a diferença pareada por tarefa e semente, com intervalo. A ordem dos braços é sorteada dentro de cada bloco, e uma célula sentinela se repete em todos os blocos para denunciar mudança do modelo no servidor.
- **Falha de infraestrutura** (rede, 5xx, 429, queda da bancada) vai em coluna própria e a execução é repetida. Nada some.
- **Achado.** Pelo menos três reproduções, roteiro de um comando, tráfego bruto guardado e conferência de um revisor independente contra esse bruto. O título de cada achado é o fato observado. O mecanismo vem depois, como alternativas, com o que cada observação exclui e o grau de confiança.
- **Ganho mínimo útil de uma correção.** Reduzir à metade as execuções com parada prematura, sem aumentar em mais de 50% o custo por tarefa concluída.

### 5.7 Sondas de API

Cada sonda tem o esperado, tirado da documentação da Maritaca ou do comportamento de referência da OpenAI, e o observado. Primeiro as que tocam os campos que o Pi envia; o resto na terceira volta.

- Parâmetros aceitos e recusados (`store`, `stream_options`, `parallel_tool_calls`, `tool_choice`, os dois nomes do limite de saída, `reasoning_effort` em todos os valores, `response_format`, `seed`, `stop`).
- Papéis e formatos de mensagem (`developer`, várias mensagens de sistema, conteúdo nulo com chamadas, resultado de ferramenta em lista, `reasoning_content` na entrada).
- Ferramentas (schemas com `anyOf`, `additionalProperties`, `strict`, quantidade, chamadas paralelas, nomes longos).
- Fluxo (formato dos deltas de chamada, `finish_reason`, `usage` no último pedaço, `[DONE]`, silêncio durante raciocínio longo, identificadores de pedido nos cabeçalhos).
- Raciocínio (campos devolvidos em cada API, devolução, contagem de tokens, `phase`).
- Limites reais, com sondas graduadas (contexto, saída, mensagem de erro de estouro).
- Erros (formato, códigos, `Retry-After`, cabeçalhos de limite).
- Cache e `usage` (tokens em cache, cobrança contra a conta).
- Responses API (`store: false`, `include`, itens de raciocínio, e uma sonda de `previous_response_id` com conteúdo sintético).
- Entrada de imagem nos modelos S5.
- Documentação contra o comportamento.

Os testes respeitam os termos de uso e os limites de taxa. Comportamento em 429 e 5xx se testa contra o servidor falso.

### 5.8 Integração com o Pi

- Configuração auditada campo a campo contra as sondas, e publicada em duas variantes: Chat Completions e Responses.
- Leitura do código do Pi nos pontos de contato: mapeamento de `finish_reason`, fim de fluxo, devolução de raciocínio, descarte de raciocínio ao trocar de modelo ou de API, repetição em erro, estouro de contexto, compactação.
- Custo: o que o Pi calcula (em dólar) contra o que a conta cobra (em real, com cache a um décimo e desconto noturno).
- Troca de modelo no meio da sessão, compactação e estouro de contexto com janela reduzida, interrupção no meio do fluxo.
- Tudo o que for do Pi é conferido também na versão mais nova antes de virar relato ao projeto (a investigação começou na 1.8.0; a atual é a 1.10.0).

### 5.9 Correções

Em degraus, do mais simples ao mais invasivo, cada um medido contra o anterior na mesma bancada:

1. Configuração do Pi (inclusive a Responses API com o raciocínio devolvido).
2. Instrução curta de persistência, em português, e a regra das opções reescrita.
3. Extensão do Pi que detecta a parada com trabalho pendente e pede mais um passo. Só é construída se os dois primeiros degraus não bastarem. É opcional, tem teto de continuações seguidas e teto total por tarefa, e é testada contra pausas legítimas: pergunta de verdade, pedido de login ou de aprovação, cancelamento, falta de progresso.
4. Correção no próprio Pi, se o defeito for dele: remendo e rascunho de relato ao projeto.

## 6. Voltas

O trabalho anda em voltas. Cada volta escolhe as hipóteses de maior valor, desenha o experimento com o custo estimado, roda, analisa, passa por um revisor independente, registra os achados, publica e decide a próxima.

- **Preparação.** Repositório, proteções de publicação, servidor falso, gravador, bancada, leitura da documentação e do código.
- **Volta 1: reproduzir e separar.** A ordem da seção 5.4.
- **Volta 2: escala e correção.** As tarefas T2 a T7; comparação das correções; confirmação em trajetórias completas.
- **Volta 3: largura.** O resto das sondas de API; integração com o Pi; documentação contra comportamento; a versão nova do Pi; se valer, um segundo agente de código para saber se o problema é só do Pi.
- **Volta 4 em diante: fechar.** Confirmar correções, encerrar hipóteses abertas, material final para a Maritaca e para o Pi.

**Quando parar.** As prioridades cobertas, as regressões passando, cada pendência com destino (achado, "em investigação" com o próximo experimento, ou descartada com o motivo) e nenhum experimento de retorno provável à vista. Daí em diante a bancada fica em observação: a célula sentinela roda de novo quando o modelo ou o Pi mudarem. Também param a investigação o orçamento e a palavra do autor.

## 7. Orçamento

- A conta é pré-paga. O teto desta investigação é de R$ 35,00, com aviso ao chegar em R$ 20,00.
- O piloto mede o custo por execução. Cada execução tem teto de pedidos, de tempo e de tokens de saída; a bancada interrompe quem passar. Antes de cada lote reserva-se o custo previsto, e o lote não parte se a reserva não couber no que resta.
- O saldo é lido antes e depois de cada lote, e o gasto vai para a linha do tempo.
- Raciocínio devolvido é cobrado como entrada: essa conta entra na comparação das correções.

## 8. Publicação e privacidade

O repositório é público e é atualizado a cada novidade. Por isso:

- Só entra o que está numa lista do que pode sair. Tráfego bruto, sessões reais, chaves, caminhos do computador e nomes de pessoas ficam fora.
- Uma varredura automática roda no commit e no push, sobre todos os objetos novos e sobre a página gerada. Suspeita bloqueia a publicação.
- Um revisor independente lê o que mudou antes de cada push.
- A evidência publicada vem de perfil limpo e de tarefas sintéticas, que é também o que outra pessoa consegue repetir.
- Conversas reais não são reenviadas nem copiadas. Delas saem contagens.
- Falha com cara de segurança não é publicada: segue em particular para a Maritaca.
- Identificadores de pedidos vão à Maritaca em particular, junto com os relatos.

### Limites de conduta

- Esta é uma investigação independente. Ela não tem vínculo com a Maritaca AI e não foi pedida nem endossada por ela. O nome da empresa e dos modelos aparece só para identificar o que foi testado.
- Os testes usam a API como qualquer cliente usa: pedidos documentados, dentro dos limites de taxa da conta. O que se registra é o comportamento observado, ou seja, o que entra e o que sai.
- Os [termos de uso](https://www.maritaca.ai/termos/) da Maritaca proíbem engenharia reversa e tentativas de descobrir o código-fonte ou componentes subjacentes dos serviços. Por isso nenhuma sonda é desenhada para identificar o que há por trás dos modelos hospedados. Quando a explicação de um comportamento depender disso, ela fica como pergunta para a Maritaca. O estudo de mecanismo usa o S5-nano, que a Maritaca publica com pesos abertos, sob licença Apache 2.0.
- Os mesmos termos informam que o conteúdo das entradas e das saídas da API fica armazenado por até 30 dias. Todos os pedidos desta investigação levam só conteúdo sintético.

## 9. Como isto ajuda a Maritaca

- Achados que se reproduzem com um comando, cada um com o esperado, o observado e a contagem.
- Uma matriz de compatibilidade da API para quem constrói agentes.
- A bancada como teste de regressão de persistência em tarefa longa, para rodar a cada versão do modelo.
- Um guia "Maritaca no Pi" com a configuração que funcionou, pronto para virar página de documentação.
- Rascunhos de relato e de contribuição para a documentação pública da Maritaca e, se houver defeito no Pi, para o Pi.
- O que funciona bem também fica registrado.

## 10. O que vai estar no repositório

```
README.md            resumo: o que é, o que já se sabe, estado atual
LINHA-DO-TEMPO.md    cada passo, com data e hora
PLANO.md             este plano
achados/             um arquivo por achado
kit/                 sondas, agente mínimo, bancada, servidor falso, gravador, analisador
resultados/          dados agregados de cada volta e os relatórios
guia-pi/             configuração do Pi para a Maritaca e instruções testadas
para-maritaca/       resumo para a equipe e rascunhos de relato
docs/                página do projeto
```

## 11. O que mudou no debate

O plano foi escrito e depois contestado por três modelos, cada um num contexto novo, com acesso só de leitura ao plano, à documentação da Maritaca e ao código do Pi: Claude Fable 5.2 (arquitetura do método), GPT-6.1 Sol (caminho mais curto até um resultado) e GPT-6 Astra (risco e validade). Foram duas rodadas: pareceres independentes e, depois, contestação das afirmações em disputa. Cada afirmação sobre o código foi conferida no arquivo antes de entrar aqui. A primeira coluna da tabela traz a posição do plano inicial ou a que foi levada à segunda rodada.

| Posição antes da contestação | Ficou assim | Quem levantou |
|---|---|---|
| O gravador de tráfego separa modelo, serviço e cliente | Separa só a perda no cliente. O limite está dito na seção 4 | Os três |
| "Anuncia e para" é a hipótese principal | Divide a frente com a regra das opções, que responde por mais fins de turno na amostra | Fable, Sol |
| Testar a devolução do raciocínio trocando a API do Pi | Isolar a devolução com o resto igual, primeiro no agente mínimo, porque a troca no Pi muda junto outras seis coisas no pedido | Os três; o agente mínimo e a lista das diferenças são do Fable |
| Sem experimento que compare as explicações com o resto igual | Reamostragem de prefixo, com duas origens de conversa e pontos escolhidos antes | Fable (proposta), Sol (correções) |
| Sem hipótese sobre a fase da mensagem | H1d | Fable |
| Três repetições por célula bastam | Exploração e confirmação separadas, regras escritas antes de cada lote, intervalo nas contagens | Astra, Sol |
| Triagem estimada em menos de R$ 5 | Piloto medido, teto por execução, reserva antes do lote | Sol, Astra |
| Cadeia narrada como tarefa comum | Sonda de estresse, fora da conta de frequência | Astra |
| Modelo de controle decide se o defeito é do modelo | Comparação dentro do mesmo modelo decide; o controle dá contexto, com o mesmo n | Sol, Fable |
| Extensão de continuação na segunda volta | Só se configuração e instrução não bastarem | Sol |
| Publicação com varredura e revisor | Mais: lista do que pode sair, bloqueio no commit, varredura de todos os objetos novos | Astra |
| Confirmar os resultados no ambiente real do autor | O ambiente real fica fora das medidas. Conversas reais não são reenviadas nem copiadas; delas saem contagens | Fable e Astra apontaram o risco |

Entraram ainda, depois da primeira rodada, a camada do modelo aberto rodando local e a base documental da hipótese do raciocínio, achadas no cartão e no formato de conversa do S5-nano.

## 12. Decisões que ficam com o autor

| Decisão | O que vale sem resposta |
|---|---|
| Teto de gasto | R$ 35,00 |
| Mudar a configuração de uso diário para a Responses API | Só com o sim dele. Até lá, a variante fica disponível ao lado da atual |
| Ligar a continuação automática no uso diário | Só com o sim dele |
| Enviar os relatos à Maritaca | Os rascunhos ficam prontos em `para-maritaca/`; o envio é dele |
