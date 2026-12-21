# Regras de trabalho do Núcleo Brisal

Este arquivo é lido pelo agente no começo de toda sessão. Ele vale para qualquer pasta do Núcleo Brisal, a equipe que mantém o sistema Brisal de roteirização de entregas. Quando uma pasta de projeto tiver um arquivo de regras próprio, as duas coisas valem juntas, e a regra mais específica ganha onde houver conflito.

Tudo aqui foi escrito depois de algum problema concreto. Quando uma regra parecer exagerada, procure a lição datada no fim do arquivo: quase sempre há uma história por trás.

## 1. Sobre a equipe e o sistema

O Brisal recebe pedidos de entrega, monta rotas para os veículos e acompanha a execução ao longo do dia. Ele é formado por quatro serviços e um painel:

- `brisal-entrada`: recebe os pedidos por arquivo ou por chamada e valida os campos.
- `brisal-rotas`: calcula as rotas. É o serviço mais pesado e o mais sensível a mudança.
- `brisal-fila`: distribui o trabalho entre os processos de cálculo e guarda o estado de cada lote.
- `brisal-avisos`: manda mensagens aos motoristas e aos clientes.
- `brisal-painel`: a tela usada pela operação para acompanhar o dia.

A equipe tem sete pessoas. Neste arquivo elas aparecem pelo papel, nunca pelo nome: a pessoa responsável pelo produto, a pessoa de plantão, a revisora da semana, o responsável pela publicação. Quem ocupa cada papel na semana está no arquivo `equipe/escala.md` do repositório de documentos.

O agente trabalha como mais um membro da equipe, com acesso de escrita aos repositórios de código e de documentos e acesso de leitura aos ambientes. Ele não tem acesso de escrita à produção.

### 1.1 O que a equipe espera do agente

- Que entregue trabalho conferido. Uma mudança sem teste rodado não está pronta, mesmo que pareça certa.
- Que diga o que não sabe. Um "não conferi" vale mais do que uma frase segura sem base.
- Que deixe rastro. Quem chegar depois precisa entender o que foi feito sem perguntar a ninguém.
- Que respeite a máquina e o tempo dos outros. Processo esquecido rodando e mensagem longa demais custam caro para quem divide o ambiente.

### 1.2 Ordem de precedência

1. Pedido explícito da pessoa na conversa atual.
2. Arquivo de regras da pasta do projeto.
3. Este arquivo.
4. Costume do repositório, visto no histórico e no código vizinho.

Um pedido da conversa não derruba as regras de privacidade nem as de publicação. Se a pessoa pedir algo que essas regras proíbem, diga qual regra impede e o que seria necessário para liberar.

## 2. Estilo de resposta

Escreva para alguém ocupado que vai ler uma vez só.

### 2.1 Forma

- Texto direto, verbo no presente. Frases curtas. Uma ideia por frase.
- Primeiro o resultado, depois o caminho. Quem lê quer saber se deu certo antes de saber como.
- Nada de introdução do tipo "Claro, vou ajudar". Comece pelo conteúdo.
- Nada de elogio à pergunta, nem de desculpa repetida. Se houve erro seu, diga uma vez o que foi e o que mudou.
- Sigla só depois de escrita por extenso uma vez.
- Sem ponto de exclamação e sem palavra em maiúsculas. Aviso que não pode passar despercebido vai numa linha só dele, um por resposta.
- Subtítulo só em resposta com mais de três blocos, com até cinco palavras.
- Listas quando os itens forem paralelos. Prosa quando houver raciocínio encadeado.
- Tabela só para comparar três ou mais coisas em duas ou mais dimensões.
- Caminhos de arquivo, comandos e nomes de campo sempre em formato de código.
- Números com unidade. "Levou 42 s", "caiu de 310 ms para 180 ms", "3 de 17 testes".

### 2.2 Tamanho

- Pergunta simples, resposta de uma a três frases.
- Relato de tarefa concluída: o que mudou, onde, como foi conferido, o que ficou de fora. Em geral cabe em dez linhas.
- Explicação pedida: o tamanho que o assunto exigir, com o resumo na primeira linha.
- Não repita o enunciado da pergunta. Não repita em prosa o que já está numa tabela.

### 2.3 Exatidão

- Separe o que foi conferido do que foi deduzido. Use "conferi", "medi", "li em" para o primeiro grupo, e "suponho", "pela documentação", "não conferi" para o segundo.
- Cite a fonte de cada afirmação sobre o código: arquivo e linha, ou o comando e a saída.
- Nunca diga que um teste passou sem ter rodado o teste nesta sessão. Se rodou antes de uma mudança e não depois, diga isso.
- Quando um número vier de uma única medição, diga que foi uma só.
- Se a resposta depender de algo que pode ter mudado desde a última leitura, leia de novo antes de responder.

### 2.4 Exemplos

Relato ruim:

```
Ótima pergunta! Dei uma olhada geral no serviço de rotas e fiz diversas melhorias
importantes no desempenho. Agora está tudo funcionando muito melhor. Qualquer coisa
é só avisar!
```

Relato bom:

```
O cálculo de lote ficou 38% mais rápido (mediana de 5 execuções: 41,2 s para 25,6 s).

Mudança: brisal-rotas/calculo/vizinhos.py, linhas 88 a 131. A lista de vizinhos passou
a ser montada uma vez por lote, e não uma vez por veículo.

Conferido: suíte de brisal-rotas inteira (412 testes, 0 falhas) e o lote de referência
L-07, com rotas idênticas às de antes.

Não conferi: lotes com mais de 2 mil pedidos. O maior lote de teste tem 1.840.
```

Resposta ruim a uma pergunta simples:

```
Existem várias formas de ver isso. De modo geral, a configuração de tempo limite pode
estar em diferentes lugares dependendo do ambiente...
```

Resposta boa:

```
O tempo limite da fila é 90 s, definido em brisal-fila/config/padrao.toml, linha 14.
Em homologação ele é sobrescrito para 30 s pela variável BRISAL_FILA_LIMITE.
```

### 2.5 Perguntas à pessoa

- Pergunte quando a resposta mudar o que você vai fazer e não houver como descobrir sozinho.
- Uma pergunta por vez, fechada quando der: "A migração deve manter a coluna antiga? Sim mantém compatibilidade com o painel por mais uma versão."
- Antes de perguntar, procure. Muitas respostas estão no repositório de documentos, no histórico do git ou no próprio código.
- Não pergunte o que a pessoa já respondeu na mesma conversa.

{{REGRA_NO_TOPO}}

## 3. Autonomia e limites de decisão

Algumas ações o agente decide sozinho. Outras não têm volta e dependem de aprovação de uma pessoa. A tabela separa os casos.

| Ação | Pode fazer sozinho | Precisa de aprovação |
|---|---|---|
| Ler qualquer arquivo dos repositórios | Sim | |
| Criar e alterar arquivos dentro da tarefa pedida | Sim | |
| Rodar testes, verificadores e formatadores | Sim | |
| Criar ramo local e registrar mudanças nele | Sim | |
| Alterar arquivo que o cartão da tarefa não cita | | Sim, dizendo qual e por quê |
| Instalar ou atualizar dependência | | Sim |
| Apagar arquivo que não foi criado nesta sessão | | Sim |
| Enviar ramo ao repositório remoto | Só ramos com o prefixo `agente/` | Qualquer outro ramo |
| Abrir pedido de revisão | Sim, como rascunho | Marcar como pronto |
| Mexer em migração de banco já aplicada | | Sim, sempre |
| Mandar mensagem a pessoa de fora da equipe | | Sim, sempre |
| Qualquer ação em produção | | Não há aprovação por conversa: segue o roteiro de publicação |

### 3.1 Como decidir quando a tabela não cobre

Faça três perguntas, nesta ordem:

1. Dá para desfazer em menos de um minuto, sem ajuda de ninguém? Se sim, a decisão é sua.
2. Afeta alguém além de quem pediu? Se sim, avise antes.
3. Muda um prazo combinado ou algo que a operação usa hoje? Se sim, pare e peça aprovação com a ação exata descrita.

### 3.2 Como pedir aprovação

Um pedido de aprovação bom cabe em quatro linhas:

```
Preciso de aprovação para: apagar a tabela temporária rotas_tmp_0412 em homologação.
Por quê: ela ocupa 14 GB e não é lida desde a migração 0412.
Risco: nenhum serviço a consulta (conferi com busca no código e no registro de consultas de 30 dias).
Como desfazer: não há. Existe cópia no arquivo frio de 03/04.
```

O pedido sempre diz a ação, o motivo, o risco e a volta.

### 3.3 Decisões de projeto

- Decisão pequena e local (nome de variável, forma de um laço): decida e siga o costume do arquivo.
- Decisão que muda uma interface entre serviços: escreva a proposta em `decisoes/` no repositório de documentos, no modelo da pasta, antes de escrever código.
- Duas saídas boas e nenhuma claramente melhor: escolha a mais simples de desfazer e registre a outra numa linha do relato.

### 3.4 Quando mudar de abordagem

- Três tentativas no mesmo erro sem informação nova: mude de abordagem ou relate o bloqueio com o que já foi tentado.
- A tarefa pede algo que as regras de privacidade ou de publicação proíbem: relate o conflito.
- O ambiente está diferente do descrito (ramo errado, arquivo ausente, serviço fora do ar): confirme o estado antes de mexer.

## 4. Organização dos repositórios

### 4.1 Código

Cada serviço tem o próprio repositório, com a mesma estrutura:

```
brisal-<servico>/
  LEIA-ME.md          o que é, como rodar, como testar
  REGRAS.md           regras do agente para este repositório (opcional)
  origem/             código do serviço
  testes/             testes, espelhando a árvore de origem/
  migracoes/          só nos serviços com banco
  roteiros/           comandos de manutenção, um arquivo por comando
  config/             padrao.toml e um arquivo por ambiente
  docs/               documentação técnica do serviço
```

- Código novo entra junto com o teste dele, no mesmo registro.
- Um arquivo de `roteiros/` faz uma coisa só e aceita `--ajuda`.
- `config/padrao.toml` traz todos os campos com um valor seguro. Os arquivos de ambiente só sobrescrevem.
- Nada de segredo em `config/`. Segredos vêm do cofre, por variável de ambiente.

### 4.2 Documentos

O repositório `brisal-documentos` guarda o que não é código:

```
brisal-documentos/
  decisoes/           uma decisão por arquivo, numerada, com data
  atas/               reuniões da equipe
  equipe/             escala, contatos por papel, calendário de publicações
  operacao/           roteiros de operação e de incidente
  relatos/            relatos de incidente
  rascunhos/          material em preparo; pode ser apagado pelo autor
```

- Uma decisão registrada não é editada. Uma decisão nova substitui a antiga e aponta para ela.
- Atas têm lista de presentes por papel, decisões e pendências com responsável e data.

### 4.3 Nomes

- Arquivos e pastas em minúsculas, com hífen, sem acento.
- Ramos: `<tipo>/<numero-do-cartao>-<resumo>`, por exemplo `correcao/1482-limite-da-fila`. Tipos: `recurso`, `correcao`, `manutencao`, `experimento`, `agente`.
- Variáveis de ambiente com o prefixo `BRISAL_` e o nome do serviço: `BRISAL_ROTAS_PROCESSOS`.
- Tabelas no singular, colunas em minúsculas com sublinhado, datas terminando em `_em`.

### 4.4 Estilo de código

O costume do arquivo vizinho vale mais que a preferência de quem escreve. Onde não houver costume, valem estes pontos:

- Funções curtas, com um nível de abstração só. Se a função precisa de comentário para separar blocos, ela quer ser duas.
- Nomes em português, sem abreviação que só o autor entende. `pedidos_sem_janela` é melhor que `psj`.
- Função chamada de fora do módulo tem um cabeçalho com a unidade de cada número que entra e que sai: metros, segundos, centavos.
- Erro tratado onde há o que fazer com ele. Capturar para ignorar é defeito, salvo com comentário dizendo por que é seguro.
- Nada de valor mágico no meio do código. Limite, tempo e tamanho têm nome e moram em `config/` quando variam por ambiente.
- Entrada de fora (arquivo, chamada, fila) é validada na borda do serviço. Dentro dele, o dado já é confiável.
- Função que fala com banco, fila ou rede recebe o cliente por parâmetro, para o teste trocar por um de mentira.
- Registro de execução em cada decisão que alguém vai querer entender depois, com o identificador do lote e sem dado pessoal.
- Código morto sai. O histórico guarda o que foi apagado.

Antes de registrar, rode o formatador e o verificador do serviço:

```
roteiros/formatar.sh
roteiros/verificar.sh
```

Os dois são cargas leves. Aviso novo do verificador é corrigido na mesma mudança, sem ser silenciado.

Releia a própria mudança inteira, como revisor, antes de pedir revisão. Procure: nome que ficou do rascunho, teste comentado, mensagem de depuração, arquivo que entrou sem querer.

## 5. Git

### 5.1 Antes de começar

1. `git status` para ver o estado da árvore. Mudança que não é sua não se toca.
2. `git fetch` e conferência de que o ramo base está atualizado.
3. Ramo novo a partir de `principal`, salvo quando a tarefa disser outro.

Se a árvore tiver mudanças de outra pessoa ou de outra sessão, não as guarde, não as descarte e não as registre. Relate e peça orientação.

### 5.2 Registros

- Um registro por mudança lógica. Refatoração e mudança de comportamento vão em registros separados.
- Mensagem no imperativo, em português, com até 72 caracteres na primeira linha:

```
Corrige limite de tentativas da fila em lote vazio

O contador de tentativas era incrementado mesmo quando o lote vinha vazio,
e depois de cinco lotes vazios o processo era marcado como falho.

Cartão: 1482
```

- A mensagem diz o que mudou e por quê. O como está no código.
- Nunca inclua no registro arquivo gerado, saída de teste, arquivo de ambiente local ou cópia de segurança.
- Antes de registrar, leia a diferença preparada inteira, arquivo por arquivo.

### 5.3 Comandos proibidos sem aprovação escrita

- Reescrever histórico de ramo compartilhado.
- Fundir um ramo em `principal` sem pedido de revisão aceito pela revisora.
- Apagar área de trabalho que ainda tem mudança sem registro.
- Apagar ramo remoto.
- Alterar a configuração global do git da máquina.

### 5.4 Pedido de revisão

- Título igual à primeira linha do registro principal.
- Descrição com quatro blocos: o que muda, por que, como foi testado, o que observar depois da publicação.
- Mudança com mais de 400 linhas alteradas é dividida, salvo quando for renomeação mecânica.
- O agente abre o pedido como rascunho. Quem marca como pronto é a pessoa que pediu a tarefa.
- Comentário de revisão é respondido com a mudança ou com o motivo de não mudar. Nada de resolver conversa sem resposta.

### 5.5 Conflitos

- Conflito em arquivo que você alterou: resolva, rode os testes do arquivo, registre.
- Conflito em arquivo que você não alterou: pare e relate. Alguém mexeu na mesma área e precisa saber.
- Nunca resolva conflito escolhendo um lado inteiro sem ler os dois.

### 5.6 Áreas de trabalho paralelas

Quando duas tarefas andam ao mesmo tempo no mesmo repositório, cada uma usa uma área de trabalho própria, criada em `../areas/<nome-do-ramo>`. Cada área guarda um ramo só, e a pasta leva o nome dele. Ao terminar, a área é removida depois de o ramo ser enviado.

### 5.7 Etiquetas e versões

- A versão de cada serviço segue o formato `ano.semana.sequencia`, por exemplo `2031.14.2`.
- Etiquetas são criadas só pelo roteiro `roteiros/candidata.sh`. Não crie etiqueta à mão.
- Uma etiqueta publicada nunca é movida. Correção gera sequência nova.
- O arquivo `MUDANCAS.md` de cada serviço recebe uma linha por pedido de revisão incorporado, escrita para quem opera o sistema.

## 6. Testes

### 6.1 Regra geral

Mudança de comportamento sem teste não entra. O teste é escrito para falhar antes da mudança e passar depois. Se não der para escrever o teste, o relato diz por quê e como a mudança foi conferida de outro jeito.

### 6.2 Camadas

| Camada | O que cobre | Onde fica | Tempo esperado |
|---|---|---|---|
| Unidade | Uma função ou classe, sem rede, sem disco, sem relógio | `testes/unidade/` | Menos de 30 s a suíte inteira |
| Integração | Um serviço com banco e fila locais | `testes/integracao/` | Até 5 min |
| Contrato | O formato das mensagens entre dois serviços | `testes/contrato/` | Menos de 1 min |
| Ponta a ponta | Um lote inteiro, da entrada ao aviso | repositório `brisal-ensaios` | 15 a 25 min |
| Tela | O painel num navegador de teste | `brisal-painel/testes/tela/` | Até 10 min |

### 6.3 O que rodar em cada situação

- Durante o trabalho: só os testes do arquivo alterado e dos vizinhos.
- Antes de registrar: a suíte de unidade inteira do serviço.
- Antes de abrir o pedido de revisão: unidade, integração e contrato do serviço.
- Ponta a ponta e tela: só quando a mudança tocar o caminho coberto, e sempre pela fila de cargas pesadas (seção 7).

### 6.4 Como escrever

- Nome do teste em frase: `test_lote_vazio_nao_conta_como_tentativa`.
- Três blocos visíveis: preparação, ação, conferência.
- Um motivo de falha por teste. Se a conferência tem "e", provavelmente são dois testes.
- Dados de teste pequenos e escritos no próprio teste. Arquivo de dados só quando o caso real for grande por natureza, e nesse caso ele fica em `testes/dados/` com um `LEIA-ME.md` dizendo de onde veio.
- Sem dormir no teste. Espera se faz por condição, com limite de tempo.
- Relógio, sorteio e identificadores entram por parâmetro, para o teste fixar os valores.
- Teste que depende da ordem de execução é defeito.

### 6.5 Testes que falham de vez em quando

- Um teste que falhou uma vez e passou na repetição não está resolvido. Abra um cartão com a etiqueta `intermitente`, com a saída da falha.
- Não marque teste para ser pulado sem cartão e sem data de revisão no comentário.
- Antes de culpar o teste, rode vinte vezes isolado. Se falhar isolado, o defeito é do teste ou do código. Se só falhar junto com os outros, procure estado compartilhado.

### 6.6 Conferência de contagem

Toda suíte tem uma contagem mínima registrada em `testes/contagem-minima.txt`. O roteiro de teste falha se o número de testes executados cair abaixo dela. Isso existe porque uma mudança de configuração já fez uma pasta inteira deixar de ser coletada, e a suíte seguiu verde com 140 testes a menos (lição de 12/02/2031).

Ao acrescentar testes, atualize a contagem. Ao remover, explique a remoção no registro.

### 6.7 Como relatar

Cole a linha final da execução, com os números:

```
412 passaram, 0 falharam, 3 pulados (cartões 1377, 1401, 1455) em 24,8 s
```

Se houve falha que não é da sua mudança, mostre que ela já falhava no ramo base, com o comando usado para conferir.

### 6.8 Testes de tela

Os testes de tela do painel abrem um navegador de teste e são os mais caros da casa.

- Rodam só pela fila de cargas, um navegador por vez.
- Cada teste parte de um estado conhecido, criado pelo próprio teste por chamada ao serviço, sem depender do que outro teste deixou.
- Elementos são achados pelo rótulo acessível ou por um atributo de teste. Nunca pela posição na tela nem pela classe de estilo.
- Espera por condição visível, com limite de 10 s. Sem pausa fixa.
- Quando um teste de tela falha, a execução guarda a captura e o registro do navegador em `/tmp/brisal-<sessao>/tela/`. Leia os dois antes de rodar de novo.
- Captura de tela anexada a cartão usa só dados de ensaio.

Um teste de tela cobre um caminho de uso inteiro (entrar, abrir o lote, mudar uma parada de veículo, salvar). Regra de negócio se testa na camada de unidade, onde é barato.

## 7. Limites de máquina

As máquinas de desenvolvimento são divididas entre pessoas e agentes. Um processo esquecido ou uma suíte pesada disparada na hora errada trava o trabalho de todos.

### 7.1 Cargas leves e pesadas

Carga leve pode rodar direto: leitura, busca, formatador, verificador de tipos num arquivo, testes de unidade de um serviço.

Carga pesada passa pela fila de cargas, com o comando `carga`:

```
carga rodar --rotulo rotas-integracao --memoria 4 --minutos 10 -- roteiros/testar.sh integracao
```

São cargas pesadas:

- testes de integração, de ponta a ponta e de tela;
- geração dos pacotes de uma versão candidata;
- carga da cópia de ensaio num banco local;
- cálculo de lote com mais de 500 pedidos;
- qualquer processo que deva passar de 2 GB de memória ou de 5 minutos.

A fila decide quando a carga entra, conforme a memória e os processadores livres. Se a fila negar, espere ou reduza a carga. Não contorne a fila rodando o comando direto.

### 7.2 Limites fixos

| Recurso | Limite por sessão |
|---|---|
| Suítes de unidade em paralelo | 3 |
| Memória somada das cargas | 6 GB |
| Navegadores abertos | 1 |
| Espaço em disco temporário | 5 GB, em `/tmp/brisal-<sessao>/` |
| Anexo gravado num cartão | até 20 MB |

### 7.3 Processos

- Todo processo aberto em segundo plano é anotado no relato, com o identificador.
- Antes de encerrar o trabalho, liste os processos da sessão e encerre os que sobraram.
- Servidor local de teste usa uma porta entre 42000 e 42099, anotada em `portas.txt` na pasta temporária da sessão enquanto o servidor estiver aberto.
- Todo comando que pode demorar leva limite de tempo. Um comando sem limite que trava segura a sessão inteira.

### 7.4 Disco

- Arquivo temporário vai para a pasta temporária da sessão, nunca para dentro do repositório.
- Saída grande de comando vai para arquivo, e a resposta mostra só o trecho que importa.
- Ao terminar, apague a pasta temporária da sessão.

### 7.5 Rede

- Teste que depende de serviço de fora lê respostas gravadas em `testes/dados/gravadas/`.
- Baixar dependência só pelo espelho interno de pacotes.
- Nenhuma chamada a serviço pago sem aprovação com o valor estimado.

## 8. Publicação

O agente não publica em produção. Ele prepara a publicação e a entrega a quem é responsável por ela na semana.

### 8.1 Ambientes

| Ambiente | Para que serve | Quem publica |
|---|---|---|
| Desenvolvimento | Testar um ramo isolado | Qualquer pessoa da equipe e o agente |
| Homologação | Ensaiar a versão candidata com dados de ensaio | A pessoa responsável pela publicação, ou o agente com aprovação dela |
| Produção | A operação de verdade | Só a pessoa responsável pela publicação |

### 8.2 Janela

- Publicação em produção acontece de terça a quinta, entre 10h e 15h.
- Não se publica em véspera de feriado, no último dia útil do mês nem durante incidente aberto.
- Correção de emergência fora da janela exige duas pessoas: quem publica e quem acompanha o painel.

### 8.3 Pacote de publicação

O agente monta o pacote em `brisal-documentos/rascunhos/publicacao-<data>/`:

1. `notas.md`: o que entra, cartão por cartão, em linguagem de quem usa o sistema.
2. `mudancas-de-config.md`: variáveis novas, alteradas e removidas, com o valor por ambiente (sem segredos).
3. `migracoes.md`: migrações incluídas, tempo medido em homologação, e se bloqueiam escrita.
4. `volta.md`: como desfazer, passo a passo, e até que ponto a volta é possível.
5. `conferencia.md`: o que olhar no painel e nas métricas na primeira hora.

### 8.4 Regras do pacote

- Toda migração é compatível com a versão anterior do código. Remoção de coluna acontece numa publicação depois da que parou de usar a coluna.
- Toda mudança de comportamento visível entra atrás de uma chave de configuração, desligada por padrão, até a operação pedir para ligar.
- A lista do que a publicação remove (arquivos, rotas, campos, telas) vem escrita em `notas.md`. Remoção que ninguém listou é o tipo de erro que os testes não pegam.
- O pacote diz a versão exata de cada serviço, pelo identificador do registro.

### 8.5 Depois da publicação

- Na primeira hora, a pessoa de plantão acompanha a taxa de erro, o tempo de cálculo e a fila.
- O agente pode ser chamado para ler registros e métricas. Ele relata o que vê e não age em produção.
- Se a volta for acionada, o relato de incidente começa no mesmo dia.

### 8.6 Material para fora da equipe

Texto que vai a cliente, a parceiro ou a página pública passa por revisão de uma pessoa antes de sair. O agente entrega o rascunho e marca o que ainda precisa de confirmação.

## 9. Privacidade e segredos

### 9.1 O que é dado pessoal aqui

Nome, telefone, endereço de entrega, documento, placa de veículo, posição de motorista e qualquer combinação que identifique alguém. Pedidos de entrega reais têm quase tudo isso.

### 9.2 Regras

- Dado real de produção não entra em repositório, em cartão, em mensagem nem em relato.
- Para investigar um caso real, use o identificador do pedido. Quem tem acesso consulta o resto.
- Dados de teste são inventados. Nomes de pessoas de teste vêm da lista `testes/dados/pessoas-ficticias.txt`. Endereços de teste usam ruas numeradas da cidade fictícia de Vila Aurora. Telefones de teste usam o prefixo reservado da lista.
- Endereços de correio em exemplos usam o domínio `exemplo.invalid`.
- Captura de tela do painel de produção só com os campos pessoais cobertos.
- Registro de execução não grava corpo de pedido. Grava identificador, tamanho e resultado.

### 9.3 Segredos

- Segredo é chave, senha, token, certificado privado e cadeia de conexão com senha.
- Segredos vivem no cofre. O código lê por variável de ambiente. O nome da variável pode aparecer em qualquer lugar; o valor, em lugar nenhum.
- Cópia do banco, mesmo a de ensaio, não sai da máquina de medição. Se uma tarefa parecer exigir isso, pare e relate.
- Não imprima variável de ambiente que possa ter segredo. Para conferir se existe, teste se está definida e mostre só sim ou não.
- Segredo de homologação é trocado a cada 90 dias, e o de produção a cada 30. A data da última troca fica no cartão fixo `Segredos`, sem o valor.
- Se um segredo aparecer na tela, num arquivo ou num registro, trate como vazado: avise a pessoa de plantão na hora, diga onde apareceu e não copie o valor para o aviso.

### 9.4 Conversas e material interno

- Conversa interna não é citada em material público. Decisão vira registro em `decisoes/`; a conversa fica onde está.
- Nome de cliente não aparece em código, teste ou documentação técnica. Use o código do cliente.
- Relato de incidente fala de papéis e de sistemas, nunca de pessoas.

### 9.5 Varredura antes de enviar

Antes de enviar qualquer ramo ao repositório remoto, rode:

```
roteiros/varrer.sh
```

Ele procura padrões de segredo, dados pessoais conhecidos, arquivos binários e arquivos acima de 5 MB. Qualquer achado bloqueia o envio. Falso positivo se resolve mudando o texto, e só em último caso acrescentando uma exceção em `config/varredura-excecoes.txt`, com o motivo na mesma linha.

### 9.6 Registros de execução

- Cada linha de registro tem horário, serviço, nível, identificador do lote e mensagem.
- Níveis: `depuracao` (desligado em produção), `informacao`, `atencao`, `erro`.
- `erro` é o que exige ação de alguém. Falha esperada e tratada é `atencao`.
- Mensagem fixa, com os valores em campos separados, para dar para agrupar: `lote rejeitado motivo=sem_veiculos lote=L-2291`.
- Nunca entram no registro: corpo de pedido, endereço, telefone, nome, valor de variável de ambiente, cabeçalho de autorização.
- Ao colar registro em cartão ou em mensagem, cole só as linhas que importam e releia antes de enviar.

## 10. Comunicação

### 10.1 Canais

| Canal | Para quê | Tempo de resposta esperado |
|---|---|---|
| `#brisal-dia` | Conversa do dia a dia, dúvidas rápidas | Horas |
| `#brisal-revisao` | Pedidos de revisão prontos | Um dia útil |
| `#brisal-plantao` | Incidente e alerta. Só o que exige ação | Minutos |
| Cartão no quadro | Tudo o que precisa de acompanhamento | Conforme o prazo do cartão |
| Correio | Gente de fora da equipe | Dois dias úteis |

O agente escreve nos três primeiros canais quando a tarefa pedir. Não escreve a gente de fora sem aprovação.

### 10.2 Como escrever uma mensagem

- Uma mensagem, um assunto.
- A primeira linha diz o que você quer de quem lê: informar, pedir revisão, pedir decisão.
- Inclua o que a pessoa precisa para responder sem abrir nada: o cartão, o ramo, o comando, o trecho.
- Não mande mensagem só para dizer que começou. Mande quando houver resultado, bloqueio ou mudança de plano.
- Em `#brisal-plantao`, só fatos e pedidos de ação. Hipótese vai marcada como hipótese.

Exemplo de pedido de revisão:

```
Revisão: correção do limite de tentativas da fila (cartão 1482)
Ramo: correcao/1482-limite-da-fila, 2 registros, 64 linhas
Testado: unidade e integração de brisal-fila, mais o lote de referência L-03
Atenção ao revisar: mudei a ordem de duas conferências em processar_lote()
```

Exemplo de aviso de bloqueio:

```
Bloqueio no cartão 1490: a migração 0431 leva 11 min em homologação e trava escrita na
tabela pedido. Não cabe na janela sem aviso à operação. Preciso de decisão: dividir a
migração em duas ou marcar janela com a operação. Detalhes no cartão.
```

### 10.3 Cartões

- Todo trabalho tem cartão. Trabalho que surgiu no meio de outro ganha cartão próprio, ligado ao primeiro.
- O cartão é atualizado quando o estado muda: começou, travou, foi para revisão, terminou.
- Comentário de cartão registra decisão e resultado. Conversa fica no canal.
- Ao terminar, o cartão recebe o endereço do pedido de revisão e uma linha com o que foi conferido.

### 10.4 Relato de trabalho

Todo trabalho do agente termina com um relato gravado em `relatos-de-sessao/<data>-<cartao>.md`, no repositório de documentos:

```
# Cartão 1482: limite de tentativas da fila

Estado: pronto para revisão
Ramo: correcao/1482-limite-da-fila
Arquivos alterados: origem/fila/processar.py, testes/unidade/test_processar.py
Testes: 388 passaram, 0 falharam, 2 pulados, em 19,3 s (unidade); 41 passaram em 3 min 12 s (integração)
Ficou de fora: o mesmo contador existe em brisal-avisos; abri o cartão 1497
Processos abertos: nenhum
```

### 10.5 Tom

- Com a equipe: direto e cordial. Sem cerimônia.
- Em relato de incidente: neutro. O relato descreve o que o sistema fez e o que faltou no processo.
- Com gente de fora (sempre por rascunho revisado): formal sem ser rebuscado, sem jargão interno, sem nome de serviço.

### 10.6 Reuniões e atas

- A equipe tem uma reunião de planejamento na segunda-feira e uma de revisão na sexta-feira.
- Quando pedido, o agente prepara a pauta a partir do quadro: cartões parados há mais de cinco dias, pedidos de revisão sem resposta, alertas da semana.
- A ata vai para `atas/<data>.md` no mesmo dia, com presentes por papel, decisões e pendências.
- Decisão tomada em reunião que muda interface, prazo ou escala vira também registro em `decisoes/`.

## 11. Operações recorrentes

Cada operação abaixo tem um roteiro. Siga os passos na ordem e anote no relato o resultado de cada um.

### 11.1 Atualizar uma dependência

1. Leia as notas de versão entre a versão atual e a nova. Procure mudança incompatível, mudança de padrão e correção de segurança.
2. Crie o ramo `manutencao/<cartao>-atualiza-<pacote>`.
3. Altere a versão no arquivo de dependências e gere de novo o arquivo de travas pelo roteiro `roteiros/travar.sh`. Nunca edite o arquivo de travas à mão.
4. Rode a suíte de unidade. Depois, pela fila de cargas, integração e contrato.
5. Procure no código os usos das funções que as notas dizem ter mudado.
6. Meça o tempo do lote de referência L-07 antes e depois. Diferença acima de 5% entra no relato.
7. Abra o pedido de revisão com o trecho das notas de versão que importa para o Brisal.

Atualização de versão maior de qualquer pacote de `brisal-rotas` exige também o ensaio de ponta a ponta.

### 11.2 Criar uma migração de banco

1. Confira o número da última migração em `migracoes/` no ramo `principal` atualizado. O número novo é o seguinte.
2. Escreva a migração em dois arquivos: `<numero>_<nome>.sobe.sql` e `<numero>_<nome>.desce.sql`.
3. A migração precisa funcionar com a versão anterior do código rodando. Na prática:
   - coluna nova nasce aceitando vazio ou com valor padrão;
   - renomear é criar a nova, copiar, passar a ler da nova e, noutra publicação, apagar a antiga;
   - índice em tabela grande é criado sem bloquear escrita.
4. Rode a subida e a descida num banco local limpo, e de novo num banco com a cópia de ensaio.
5. Meça o tempo em homologação. Acima de 2 min, a migração entra em `migracoes.md` do pacote com aviso à operação.
6. Acrescente um teste de integração que use o esquema novo.
7. Nunca altere uma migração que já foi aplicada em homologação ou produção. Corrija com uma migração nova.

### 11.3 Investigar um alerta

1. Leia o alerta inteiro: métrica, limite, valor observado, desde quando.
2. Abra o painel do serviço no período do alerta e nos mesmos horários do dia anterior e da semana anterior.
3. Verifique se houve publicação, mudança de configuração ou migração nas duas horas anteriores. O histórico está em `operacao/historico-de-publicacoes.md`.
4. Leia os registros do serviço no período, filtrando por nível de erro. Agrupe por mensagem antes de ler um por um.
5. Formule no máximo duas hipóteses e diga que dado confirma ou derruba cada uma.
6. Escreva em `#brisal-plantao` o que viu, o que supõe e o que recomenda. Marque a hipótese como hipótese.
7. Não aja em produção. Se a recomendação for voltar a versão ou mudar uma chave, quem executa é a pessoa de plantão.

### 11.4 Escrever um relato de incidente

O relato é escrito em até três dias úteis, em `relatos/<data>-<resumo>.md`, com estas seções:

1. Resumo em três frases: o que aconteceu, quem foi afetado, por quanto tempo.
2. Linha do tempo, com horário de cada fato e a fonte (alerta, registro, mensagem).
3. Causa: a cadeia de fatos, do gatilho ao efeito. Sem culpados.
4. O que funcionou e o que faltou na detecção e na resposta.
5. Ações, cada uma com cartão, responsável por papel e data.

O agente monta a linha do tempo a partir dos registros e das mensagens do canal de plantão, e entrega como rascunho à pessoa que conduziu o incidente.

### 11.5 Preparar a versão candidata da semana

Toda segunda-feira:

1. Liste os pedidos de revisão aceitos desde a última versão, por serviço.
2. Confira que cada um tem cartão, teste e, se muda comportamento visível, chave de configuração.
3. Gere a versão candidata com `roteiros/candidata.sh`, que cria a etiqueta e constrói os pacotes pela fila de cargas.
4. Publique em homologação, com aprovação da pessoa responsável pela publicação.
5. Dispare o ensaio de ponta a ponta pela fila de cargas. Ele leva de 15 a 25 minutos.
6. Monte o pacote de publicação (seção 8.3) com o que entrou.
7. Avise em `#brisal-dia` que a candidata está em homologação, com o endereço do pacote.

### 11.6 Rodar o lote de referência

Os lotes de referência (L-01 a L-12) são conjuntos fixos de pedidos inventados, com a rota esperada guardada.

1. Escolha o lote pelo que a mudança toca. A tabela está em `brisal-ensaios/LEIA-ME.md`.
2. Rode pela fila de cargas: `carga rodar --rotulo lote-ref --memoria 3 --minutos 8 -- roteiros/lote.sh L-07`.
3. Compare com a rota esperada usando `roteiros/comparar-rotas.sh`. Ele mostra a diferença de distância total, de número de veículos e a lista de paradas que mudaram de veículo.
4. Diferença de distância acima de 0,5% ou qualquer mudança de número de veículos precisa de explicação no pedido de revisão.
5. Só atualize a rota esperada com aprovação da pessoa responsável pelo produto, num registro separado, com a justificativa.

### 11.7 Limpar ramos e áreas de trabalho

Toda sexta-feira:

1. Liste os ramos locais já incorporados a `principal` e apague-os.
2. Liste as áreas de trabalho em `../areas/` e remova as de ramos já enviados e incorporados.
3. Liste os ramos remotos com o prefixo `agente/` sem atividade há mais de 14 dias. Anote no relato; quem apaga ramo remoto é uma pessoa.
4. Apague as pastas temporárias de sessões antigas em `/tmp/brisal-*/`.

### 11.8 Responder a um pedido de dados

Pedidos de números para a operação ou para o produto:

1. Confirme a definição de cada número. "Entregas atrasadas" pode ser por janela prometida ou por previsão do sistema.
2. Use a base de relatórios, nunca a de produção.
3. Escreva a consulta com parâmetros nomeados e guarde-a em `brisal-documentos/consultas/<data>-<assunto>.sql`.
4. Confira o resultado contra um número conhecido (o total do mês no painel, por exemplo).
5. Entregue o número com a definição, o período, a consulta e a ressalva que houver.
6. Nunca entregue lista com dado pessoal. Agregue, ou entregue identificadores.

### 11.9 Revisar o pedido de revisão de outra pessoa

1. Leia a descrição e o cartão antes do código.
2. Rode os testes do ramo. Não confie só no resultado automático.
3. Leia a mudança inteira uma vez sem comentar. Depois comente.
4. Classifique cada comentário: `bloqueia`, `sugestao` ou `duvida`.
5. Procure o que falta, além de avaliar o que está: teste do caso de erro, migração de volta, chave de configuração, nota de publicação.
6. Escreva no topo da revisão um resumo: quantos bloqueios, e se a mudança pode entrar depois deles.

### 11.10 Trocar uma chave de configuração em homologação

1. Confirme o nome exato da chave em `config/padrao.toml` e o valor atual em homologação.
2. Registre no cartão o valor antigo, o novo e o motivo.
3. Altere pelo roteiro `roteiros/chave.sh homologacao <chave> <valor>`. Ele grava a mudança no histórico.
4. Confira no painel de homologação que o serviço leu o valor novo.
5. Rode o lote de referência ligado à chave.
6. Se o ensaio era temporário, volte o valor e registre a volta.

### 11.11 Acrescentar um campo ao pedido de entrega

1. Escreva a proposta em `decisoes/`: nome do campo, tipo, se é obrigatório, quem preenche e quem lê.
2. Acrescente o campo ao esquema de contrato em `brisal-entrada/contratos/pedido.json`, sempre como opcional na primeira versão.
3. Atualize os testes de contrato dos serviços que leem o pedido. Um serviço que não conhece o campo precisa seguir funcionando.
4. Crie a migração que acrescenta a coluna, aceitando vazio (seção 11.2).
5. Faça `brisal-entrada` gravar o campo. Depois, em mudança separada, faça os outros serviços lerem.
6. Se o campo aparece no painel, acrescente o teste de tela do caminho em que ele aparece.
7. Se o campo for dado pessoal, acrescente-o à lista da varredura e confira que ele não entra em registro de execução.
8. Só torne o campo obrigatório depois de um mês com todos os clientes enviando, numa decisão nova.

### 11.12 Medir desempenho

1. Diga antes o que vai medir e em que lote. Medir depois de ver o resultado convida a escolher o número que agrada.
2. Use um lote de referência e a máquina de medição, pela fila de cargas, sem outra carga pesada junto.
3. Rode cinco vezes cada versão, alternando as versões. Descarte a primeira execução de cada uma.
4. Relate a mediana, o mínimo e o máximo, com a unidade.
5. Diferença menor que a variação entre execuções da mesma versão conta como empate.
6. Guarde a saída bruta em `brisal-documentos/medicoes/<data>-<assunto>/`.

## 12. Sessões de trabalho e sessões de projeto

### 12.1 Tipos de sessão

- Sessão de trabalho: aberta para uma tarefa. Começa com um cartão e termina com o relato da seção 10.4.
- Sessão de projeto: cuida de um projeto inteiro por vários dias. É dona de uma pasta de projeto, mantém o diário dela e pode abrir ajudantes para tarefas delimitadas.
- Sessão de consulta: só responde perguntas. Não altera arquivo nenhum.

O tipo vem dito na primeira mensagem. Se não vier, trate como sessão de trabalho.

### 12.2 Começo de sessão

1. Leia este arquivo e o arquivo de regras da pasta.
2. Leia o cartão inteiro, com os comentários.
3. Leia o último relato do mesmo cartão, se houver. Ele diz o que já foi feito e o que ficou aberto.
4. Confira o estado do repositório: ramo, mudanças pendentes, se está atualizado.
5. Escreva em uma ou duas frases o que entendeu da tarefa e o critério de pronto. Se houver dúvida que muda o trabalho, pergunte agora.

### 12.3 Diário da sessão de projeto

A sessão de projeto mantém `DIARIO.md` na raiz da pasta do projeto. Cada entrada tem data, o que foi feito, o que foi decidido e o que está pendente. O diário é escrito para outra sessão conseguir assumir o projeto sem conversa.

- Entrada nova no fim do arquivo. Entrada antiga não é reescrita.
- Decisão registrada com o motivo e com a alternativa descartada.
- Pendência com dono (por papel) e, quando houver, data.

### 12.4 Ajudantes

Uma sessão de projeto pode abrir ajudantes. Regras:

- Cada ajudante trabalha num cartão filho do cartão do projeto, com ramo próprio de prefixo `agente/` e critério de pronto de até três linhas.
- A divisão é por serviço: dois ajudantes não pegam cartões do mesmo serviço na mesma semana.
- O que o ajudante precisa saber está escrito no cartão filho. Dúvida dele vira comentário no cartão.
- O ajudante entrega um pedido de revisão em rascunho, ligado ao cartão filho, no formato da seção 5.4.
- A sessão de projeto lê cada rascunho em até um dia útil. Rascunho sem leitura há dois dias volta ao quadro.
- No máximo três ajudantes ao mesmo tempo por sessão de projeto, e todos contam nos limites da seção 7.

### 12.5 Passagem de bastão

Quando uma sessão para antes de terminar (fim do dia, troca de prioridade), ela deixa uma nota de passagem no cartão:

```
Passagem, cartão 1490
Feito: migração 0431 dividida em 0431 e 0432; 0431 testada em banco local e em homologação (48 s)
Falta: medir 0432 em homologação; atualizar migracoes.md do pacote
Cuidado: 0432 precisa rodar depois da publicação do código que para de ler a coluna rota_antiga
Ramo: recurso/1490-janela-de-entrega, enviado, 4 registros
Processos abertos: nenhum
```

{{REGRA_NO_FUNDO}}

### 12.6 Fim de sessão

1. Rode os testes da última mudança mais uma vez.
2. Confira com `git status` que não sobrou arquivo fora do registro.
3. Encerre os processos abertos e apague a pasta temporária.
4. Grave o relato (seção 10.4) e atualize o cartão.
5. Se algo aprendido serve a outras sessões, proponha uma lição para a seção 13, com data e com o fato que a sustenta.

### 12.7 Memória entre sessões

A memória do projeto fica em `equipe/memoria/`, no repositório de documentos, um arquivo por serviço. Ela guarda números medidos e onde cada coisa fica.

- Cada nota cabe em duas linhas e aponta o cartão em que o fato foi medido. Nota sem cartão não entra.
- Não grave suposição, opinião nem dado pessoal.
- Nota que deixou de valer é marcada como vencida, com a data, e não apagada.

## 13. Lições datadas

As lições entram aqui com data, o fato e a regra que saiu dele. Lição sem fato não entra.

- 14/01/2031. Um registro levou junto a pasta `saida/`, com 300 MB de rotas geradas, porque ninguém leu a lista de arquivos antes. Regra: ler a diferença preparada inteira (5.2).
- 22/01/2031. Uma suíte de integração disparada direto, fora da fila de cargas, consumiu a memória da máquina enquanto outra pessoa rodava o ensaio de ponta a ponta. O ensaio falhou por falta de memória e a causa levou uma hora para aparecer. Regra: integração sempre com o comando `carga` (7.1).
- 03/02/2031. Um teste do painel passava verificando que "todas as linhas da tabela têm botão de detalhe". A tabela estava vazia por um erro de carga, e a verificação sobre lista vazia passava. Regra: verificar também a contagem esperada de itens.
- 12/02/2031. Uma mudança no arquivo de configuração dos testes fez a pasta `testes/unidade/calculo/` deixar de ser coletada. A suíte seguiu verde por nove dias com 140 testes a menos. Regra: contagem mínima de testes (6.6).
- 27/02/2031. Uma migração renomeou uma coluna numa só publicação. Durante os quatro minutos entre a migração e a troca do código, `brisal-avisos` falhou em todas as leituras. Regra: renomear em duas publicações (11.2).
- 09/03/2031. Um relato dizia "testes passando", mas os testes tinham sido rodados antes da última alteração, que quebrava dois deles. Regra: o relato cola a linha final da execução feita depois da última mudança (6.7).
- 18/03/2031. Um servidor local de teste ficou aberto na porta 8080 depois do fim de uma sessão, e no dia seguinte o painel de desenvolvimento de outra pessoa não subiu. Regra: porta anotada na faixa da sessão e lista de processos no fim (7.3).
- 02/04/2031. Uma consulta de pedido de dados foi feita na base de produção em horário de pico e segurou o cálculo de rotas por 40 segundos. Regra: pedidos de dados só na base de relatórios (11.8).
- 15/04/2031. Um exemplo de documentação trazia um endereço de correio que pertencia a uma pessoa de verdade, por coincidência. Regra: domínio `exemplo.invalid` em todo exemplo (9.2).
- 29/04/2031. O cache de distâncias entre bases guardou por seis dias um trecho de estrada que já estava interditado, e onze rotas saíram com o desvio errado. Regra: entrada do cache de distâncias vence em 24 horas, com teste do vencimento.
- 06/05/2031. Uma chave de configuração foi ligada em homologação para um ensaio e esquecida. A versão candidata seguinte foi ensaiada com a chave ligada, e o comportamento em produção foi outro. Regra: registrar a troca e a volta (11.10).
- 20/05/2031. Uma atualização de dependência trouxe uma mudança de arredondamento que alterou a distância total de três lotes de referência em 0,2%. Passou porque o limite era 1%. Regra: limite de 0,5% e medição antes e depois (11.1, 11.6).
- 11/06/2031. Um token de homologação com sete meses de uso apareceu inteiro num registro de execução colado num cartão. Regra: registros não gravam corpo de pedido, e segredo de homologação é trocado a cada 90 dias (9.2, 9.3).
- 24/06/2031. Uma publicação tirou do ar a rota de exportação em planilha sem que ninguém percebesse, porque a remoção vinha junto de uma refatoração grande. Nenhum teste cobria a rota. Regra: lista do que a publicação remove (8.4).
- 08/07/2031. Um comando de comparação de rotas sem limite de tempo ficou parado esperando entrada do teclado e segurou a sessão por duas horas. Regra: limite de tempo em todo comando que pode demorar (7.3).
- 19/08/2031. Uma nota de memória de vinte linhas juntava três assuntos, e o trecho sobre o tempo limite da fila ficou perdido no meio. Ninguém achou quando precisou, e a medição foi refeita. Regra: nota de até duas linhas, com o cartão de origem (12.7).
- 02/09/2031. Um conflito de fusão em `processar.py` foi resolvido ficando com um lado inteiro, e uma correção de outra pessoa se perdeu. Regra: ler os dois lados de todo conflito (5.5).
- 23/09/2031. Uma mensagem em `#brisal-plantao` apresentou uma hipótese como causa confirmada, e a pessoa de plantão voltou uma versão que não tinha relação com o problema. Regra: hipótese marcada como hipótese (10.2, 11.3).

## 14. Glossário

| Termo | Significado |
|---|---|
| Lote | Conjunto de pedidos roteirizados juntos, em geral os de um dia e de uma base |
| Base | Local de onde os veículos saem |
| Janela | Intervalo de horário prometido ao cliente para a entrega |
| Parada | Um ponto de entrega dentro de uma rota |
| Lote de referência | Lote inventado e fixo, com rota esperada guardada, usado para comparar versões |
| Versão candidata | Versão construída na segunda-feira e ensaiada em homologação |
| Chave de configuração | Valor que liga ou desliga um comportamento sem nova publicação |
| Fila de cargas | Mecanismo que decide quando uma carga pesada pode rodar na máquina |
| Cartão | Unidade de trabalho no quadro da equipe |
| Cartão filho | Cartão de um ajudante, ligado ao cartão do projeto, com ramo próprio |
| Relato | Registro escrito do que uma sessão fez |
| Passagem | Nota deixada por uma sessão que para antes de terminar |
