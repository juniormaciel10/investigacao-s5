// Extensão do Pi que registra 40 ferramentas de mentira, para imitar um ambiente com muitas ferramentas.
// Nenhuma faz nada: executar qualquer uma devolve um texto fixo.

const RESPOSTA = "Ferramenta indisponível nesta bancada.";

type Esquema = Record<string, unknown>;

function texto(description: string, extra: Esquema = {}): Esquema {
  return { type: "string", description, ...extra };
}

function numero(description: string, extra: Esquema = {}): Esquema {
  return { type: "number", description, ...extra };
}

function inteiro(description: string, extra: Esquema = {}): Esquema {
  return { type: "integer", description, ...extra };
}

function logico(description: string): Esquema {
  return { type: "boolean", description };
}

function opcoes(description: string, valores: string[]): Esquema {
  return { type: "string", enum: valores, description };
}

function lista(description: string, items: Esquema, extra: Esquema = {}): Esquema {
  return { type: "array", description, items, ...extra };
}

function objeto(properties: Record<string, Esquema>, required: string[] = [], description?: string): Esquema {
  return { type: "object", ...(description ? { description } : {}), properties, required, additionalProperties: false };
}

const periodo = objeto(
  {
    inicio: texto("Começo do período, em ISO 8601 com fuso, por exemplo 2031-03-04T09:00:00-03:00."),
    fim: texto("Fim do período, em ISO 8601 com fuso. Tem de ser depois do começo."),
    fuso: texto("Nome do fuso no padrão IANA, usado quando as datas vierem sem fuso.", { default: "America/Sao_Paulo" }),
  },
  ["inicio", "fim"],
  "Intervalo de tempo fechado no começo e aberto no fim.",
);

const paginacao = objeto(
  {
    limite: inteiro("Quantidade máxima de itens devolvidos nesta página.", { minimum: 1, maximum: 200, default: 25 }),
    cursor: texto("Marcador devolvido pela página anterior. Deixe de fora para pedir a primeira página."),
    ordem: opcoes("Ordem dos itens.", ["mais_recentes", "mais_antigos", "relevancia"]),
  },
  [],
  "Controle de paginação. Os resultados vêm em páginas e cada página traz o marcador da seguinte.",
);

const destinatario = objeto(
  {
    tipo: opcoes("Como o destinatário é identificado.", ["pessoa", "grupo", "canal", "endereco"]),
    identificador: texto("Identificador interno, nome do canal ou endereço, conforme o tipo."),
    nomeExibido: texto("Nome mostrado no cabeçalho da mensagem. Opcional."),
  },
  ["tipo", "identificador"],
  "Quem recebe a mensagem.",
);

const anexo = objeto(
  {
    caminho: texto("Caminho do arquivo na área de trabalho do projeto."),
    nome: texto("Nome com que o arquivo aparece para quem recebe."),
    tipoDeConteudo: texto("Tipo de conteúdo, por exemplo application/pdf. Quando faltar, é deduzido pela extensão."),
    incorporado: logico("Se verdadeiro, o anexo aparece dentro do corpo e não na lista de anexos."),
  },
  ["caminho"],
  "Arquivo enviado junto.",
);

const regiaoDaTela = objeto(
  {
    x: inteiro("Coluna do canto superior esquerdo, em pixels.", { minimum: 0 }),
    y: inteiro("Linha do canto superior esquerdo, em pixels.", { minimum: 0 }),
    largura: inteiro("Largura em pixels.", { minimum: 1 }),
    altura: inteiro("Altura em pixels.", { minimum: 1 }),
  },
  ["x", "y", "largura", "altura"],
  "Retângulo da tela, em pixels, contado a partir do canto superior esquerdo do monitor principal.",
);

const alvoNaTela = {
  description: "Onde agir na tela: um ponto em pixels, um elemento pelo rótulo acessível ou um texto visível.",
  anyOf: [
    objeto({ x: inteiro("Coluna em pixels."), y: inteiro("Linha em pixels.") }, ["x", "y"]),
    objeto({ rotulo: texto("Rótulo acessível do elemento."), papel: opcoes("Papel do elemento.", ["botao", "campo", "link", "menu", "aba", "caixa"]) }, ["rotulo"]),
    objeto({ textoVisivel: texto("Texto que aparece na tela."), ocorrencia: inteiro("Qual ocorrência usar quando o texto aparece mais de uma vez.", { minimum: 1, default: 1 }) }, ["textoVisivel"]),
  ],
};

const intervaloDePlanilha = objeto(
  {
    planilha: texto("Identificador ou caminho da planilha."),
    aba: texto("Nome da aba. Quando faltar, vale a primeira."),
    intervalo: texto("Intervalo em notação de letra e número, por exemplo B2:F40, ou o nome de um intervalo nomeado."),
  },
  ["planilha", "intervalo"],
  "Trecho de uma planilha.",
);

const filtroDeCampo = objeto(
  {
    campo: texto("Nome do campo filtrado."),
    operador: opcoes("Comparação aplicada.", ["igual", "diferente", "contem", "comeca_com", "maior", "menor", "entre", "vazio"]),
    valor: { description: "Valor comparado. Para o operador entre, uma lista com dois valores.", anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }, { type: "array", items: { type: ["string", "number"] } }] },
  },
  ["campo", "operador"],
  "Uma condição de filtro.",
);

const lembrete = objeto(
  {
    antecedenciaMinutos: inteiro("Minutos antes do começo em que o lembrete dispara.", { minimum: 0, maximum: 40320 }),
    meio: opcoes("Por onde o lembrete chega.", ["notificacao", "mensagem", "correio"]),
  },
  ["antecedenciaMinutos"],
);

const recorrencia = objeto(
  {
    frequencia: opcoes("De quanto em quanto tempo o evento se repete.", ["diaria", "semanal", "mensal", "anual"]),
    intervalo: inteiro("A cada quantas unidades da frequência.", { minimum: 1, default: 1 }),
    diasDaSemana: lista("Dias em que o evento acontece, quando a frequência é semanal.", { type: "string", enum: ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] }),
    termina: { description: "Quando a repetição para.", anyOf: [objeto({ em: texto("Data final em ISO 8601.") }, ["em"]), objeto({ depoisDe: inteiro("Número de ocorrências.", { minimum: 1 }) }, ["depoisDe"])] },
  },
  ["frequencia"],
  "Regra de repetição do evento.",
);

interface Definicao {
  name: string;
  label: string;
  description: string;
  parameters: Esquema;
}

const FERRAMENTAS: Definicao[] = [
  {
    name: "agenda_listar_eventos",
    label: "Agenda: listar eventos",
    description:
      "Lista os eventos de uma ou mais agendas dentro de um período. Devolve título, horário, local, participantes e estado de resposta de cada um. Use antes de marcar qualquer coisa, para ver conflitos. Eventos privados de outras pessoas aparecem só como ocupado, sem título. Períodos maiores que 90 dias são recusados; peça em pedaços.",
    parameters: objeto(
      {
        agendas: lista("Identificadores das agendas consultadas. Vazio consulta a agenda principal.", texto("Identificador de agenda.")),
        periodo,
        textoBuscado: texto("Palavras que precisam aparecer no título ou na descrição."),
        incluirCancelados: logico("Se verdadeiro, traz também os eventos cancelados."),
        somenteComParticipantes: lista("Traz só os eventos em que todas estas pessoas participam.", texto("Identificador de pessoa.")),
        paginacao,
      },
      ["periodo"],
    ),
  },
  {
    name: "agenda_criar_evento",
    label: "Agenda: criar evento",
    description:
      "Cria um evento numa agenda e, se pedido, manda convite aos participantes. Confira antes com agenda_listar_eventos se o horário está livre. Um evento com repetição cria a série inteira. O convite só sai quando enviarConvites é verdadeiro; sem isso o evento fica como rascunho visível só para quem criou.",
    parameters: objeto(
      {
        agenda: texto("Identificador da agenda. Quando faltar, vale a principal."),
        titulo: texto("Título do evento, com até 120 caracteres.", { maxLength: 120 }),
        descricao: texto("Descrição em texto simples. Aceita quebras de linha."),
        periodo,
        diaInteiro: logico("Se verdadeiro, as horas do período são ignoradas."),
        local: { description: "Onde acontece: uma sala cadastrada, um endereço escrito ou uma chamada.", anyOf: [objeto({ sala: texto("Identificador da sala.") }, ["sala"]), objeto({ endereco: texto("Endereço escrito.") }, ["endereco"]), objeto({ chamada: opcoes("Tipo de chamada criada junto.", ["video", "voz"]) }, ["chamada"])] },
        participantes: lista("Pessoas convidadas.", objeto({ pessoa: texto("Identificador da pessoa."), obrigatorio: logico("Se a presença é obrigatória."), papel: opcoes("Papel no evento.", ["organizador", "apresentador", "ouvinte"]) }, ["pessoa"])),
        recorrencia,
        lembretes: lista("Lembretes do evento. No máximo cinco.", lembrete, { maxItems: 5 }),
        visibilidade: opcoes("Quem vê os detalhes.", ["padrao", "publico", "privado"]),
        enviarConvites: logico("Se verdadeiro, os participantes recebem o convite na hora."),
      },
      ["titulo", "periodo"],
    ),
  },
  {
    name: "agenda_alterar_evento",
    label: "Agenda: alterar evento",
    description:
      "Altera ou cancela um evento que já existe. Só os campos enviados mudam. Num evento que se repete, o campo alcance diz se a mudança vale para uma ocorrência, para as seguintes ou para a série inteira. Cancelar avisa os participantes quando notificar é verdadeiro.",
    parameters: objeto(
      {
        evento: texto("Identificador do evento."),
        alcance: opcoes("Em eventos que se repetem, onde a mudança vale.", ["esta_ocorrencia", "esta_e_seguintes", "serie_inteira"]),
        mudancas: objeto({
          titulo: texto("Novo título."),
          descricao: texto("Nova descrição."),
          periodo,
          adicionarParticipantes: lista("Pessoas acrescentadas.", texto("Identificador de pessoa.")),
          removerParticipantes: lista("Pessoas retiradas.", texto("Identificador de pessoa.")),
          lembretes: lista("Lista nova de lembretes, que substitui a antiga.", lembrete),
        }, [], "Campos que mudam."),
        cancelar: logico("Se verdadeiro, o evento é cancelado e as mudanças são ignoradas."),
        motivo: texto("Texto mostrado aos participantes junto com o aviso."),
        notificar: logico("Se verdadeiro, os participantes são avisados da mudança."),
      },
      ["evento"],
    ),
  },
  {
    name: "agenda_buscar_horario_livre",
    label: "Agenda: buscar horário livre",
    description:
      "Procura janelas em que todas as pessoas pedidas estão livres, dentro de um período e de um horário de trabalho. Devolve até dez sugestões em ordem de preferência. Não marca nada: use agenda_criar_evento depois de escolher.",
    parameters: objeto(
      {
        pessoas: lista("Pessoas que precisam estar livres.", texto("Identificador de pessoa."), { minItems: 1 }),
        duracaoMinutos: inteiro("Duração do encontro em minutos.", { minimum: 5, maximum: 720 }),
        periodo,
        horarioDeTrabalho: objeto({ de: texto("Hora de começo, no formato HH:MM."), ate: texto("Hora de fim, no formato HH:MM."), dias: lista("Dias aceitos.", { type: "string", enum: ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] }) }, ["de", "ate"]),
        folgaMinutos: inteiro("Minutos livres exigidos antes e depois.", { minimum: 0, default: 0 }),
        salas: lista("Salas aceitas. A sugestão só sai se uma delas estiver livre.", texto("Identificador de sala.")),
        preferencia: opcoes("Critério de ordenação das sugestões.", ["mais_cedo", "menos_fragmentado", "meio_do_dia"]),
      },
      ["pessoas", "duracaoMinutos", "periodo"],
    ),
  },
  {
    name: "mensagens_enviar",
    label: "Mensagens: enviar",
    description:
      "Envia uma mensagem de texto a uma pessoa, a um grupo ou a um canal do mensageiro da equipe. A mensagem sai na hora e não pode ser desfeita depois de lida. Para responder dentro de uma conversa, informe emRespostaA. Menções a pessoas vão no campo mencoes, e não escritas no texto.",
    parameters: objeto(
      {
        destinatario,
        texto: texto("Corpo da mensagem. Aceita marcação leve de ênfase e listas.", { maxLength: 8000 }),
        emRespostaA: texto("Identificador da mensagem respondida. Mantém a conversa encadeada."),
        mencoes: lista("Pessoas avisadas pela mensagem.", texto("Identificador de pessoa.")),
        anexos: lista("Arquivos enviados junto. No máximo dez.", anexo, { maxItems: 10 }),
        prioridade: opcoes("Prioridade mostrada a quem recebe.", ["normal", "alta", "silenciosa"]),
        expiraEmMinutos: inteiro("Se informado, a mensagem some depois desse tempo.", { minimum: 1 }),
      },
      ["destinatario", "texto"],
    ),
  },
  {
    name: "mensagens_buscar",
    label: "Mensagens: buscar",
    description:
      "Busca mensagens no mensageiro da equipe por texto, autor, canal e período. Devolve trechos com o identificador de cada mensagem. Só alcança conversas em que a conta de serviço participa. A busca por texto ignora acentos e maiúsculas.",
    parameters: objeto(
      {
        consulta: texto("Palavras procuradas. Aspas pedem a frase exata."),
        autores: lista("Só mensagens destas pessoas.", texto("Identificador de pessoa.")),
        canais: lista("Só mensagens destes canais ou grupos.", texto("Identificador de canal.")),
        periodo,
        comAnexo: logico("Se verdadeiro, só mensagens com anexo."),
        tipoDeAnexo: opcoes("Tipo de anexo procurado.", ["qualquer", "imagem", "documento", "audio", "video", "planilha"]),
        paginacao,
      },
      ["consulta"],
    ),
  },
  {
    name: "mensagens_ler_conversa",
    label: "Mensagens: ler conversa",
    description:
      "Lê as mensagens de uma conversa, de um canal ou de uma sequência de respostas, na ordem em que foram escritas. Pode começar numa mensagem específica e andar para trás ou para a frente. Reações e edições vêm resumidas em cada mensagem.",
    parameters: objeto(
      {
        conversa: texto("Identificador da conversa, do canal ou da mensagem que abre a sequência."),
        aPartirDe: texto("Identificador da mensagem de onde a leitura começa."),
        direcao: opcoes("Para que lado andar a partir do ponto de começo.", ["para_tras", "para_frente"]),
        quantidade: inteiro("Quantas mensagens trazer.", { minimum: 1, maximum: 200, default: 50 }),
        incluirRespostas: logico("Se verdadeiro, traz as respostas encadeadas de cada mensagem."),
        formato: opcoes("Formato do texto devolvido.", ["simples", "com_marcacao"]),
      },
      ["conversa"],
    ),
  },
  {
    name: "mensagens_agendar_envio",
    label: "Mensagens: agendar envio",
    description:
      "Deixa uma mensagem programada para sair num horário futuro. Devolve um identificador que serve para cancelar antes do envio. O horário precisa estar pelo menos dois minutos à frente. Mensagens agendadas para canal arquivado são descartadas sem aviso.",
    parameters: objeto(
      {
        destinatario,
        texto: texto("Corpo da mensagem.", { maxLength: 8000 }),
        enviarEm: texto("Horário do envio em ISO 8601 com fuso."),
        repetir: recorrencia,
        anexos: lista("Arquivos enviados junto.", anexo),
        cancelarSeHouverResposta: logico("Se verdadeiro, o envio é cancelado quando alguém escrever na conversa antes do horário."),
      },
      ["destinatario", "texto", "enviarEm"],
    ),
  },
  {
    name: "correio_enviar",
    label: "Correio: enviar",
    description:
      "Envia uma mensagem de correio eletrônico pela caixa da equipe. Aceita corpo em texto simples ou em HTML, cópias, cópias ocultas e anexos. O envio é imediato e definitivo. Para deixar pronto sem enviar, use correio_criar_rascunho.",
    parameters: objeto(
      {
        para: lista("Destinatários principais.", texto("Endereço de correio."), { minItems: 1 }),
        copia: lista("Destinatários em cópia.", texto("Endereço de correio.")),
        copiaOculta: lista("Destinatários em cópia oculta.", texto("Endereço de correio.")),
        assunto: texto("Assunto da mensagem.", { maxLength: 200 }),
        corpo: objeto({ formato: opcoes("Formato do corpo.", ["texto", "html"]), conteudo: texto("Conteúdo do corpo.") }, ["formato", "conteudo"]),
        anexos: lista("Arquivos anexados. O total não pode passar de 20 MB.", anexo),
        responderPara: texto("Endereço que recebe as respostas, quando diferente do remetente."),
        emRespostaA: texto("Identificador da mensagem respondida."),
        pedirConfirmacaoDeLeitura: logico("Se verdadeiro, pede confirmação de leitura."),
      },
      ["para", "assunto", "corpo"],
    ),
  },
  {
    name: "correio_buscar",
    label: "Correio: buscar",
    description:
      "Busca mensagens na caixa de correio da equipe. Combina texto livre com filtros por remetente, pasta, marcador e período. Devolve assunto, remetente, data e um trecho de cada mensagem. O corpo inteiro só vem quando incluirCorpo é verdadeiro.",
    parameters: objeto(
      {
        consulta: texto("Texto procurado no assunto e no corpo."),
        remetentes: lista("Só mensagens destes remetentes.", texto("Endereço de correio.")),
        pasta: opcoes("Pasta consultada.", ["entrada", "enviadas", "rascunhos", "arquivo", "todas"]),
        marcadores: lista("Só mensagens com todos estes marcadores.", texto("Nome do marcador.")),
        periodo,
        naoLidas: logico("Se verdadeiro, só mensagens não lidas."),
        incluirCorpo: logico("Se verdadeiro, devolve o corpo inteiro de cada mensagem."),
        paginacao,
      },
      [],
    ),
  },
  {
    name: "correio_criar_rascunho",
    label: "Correio: criar rascunho",
    description:
      "Cria um rascunho na caixa de correio da equipe, sem enviar. Serve para deixar uma mensagem pronta para revisão humana. Devolve o identificador do rascunho. Um rascunho pode ser recriado por cima informando substituir.",
    parameters: objeto(
      {
        para: lista("Destinatários principais.", texto("Endereço de correio.")),
        copia: lista("Destinatários em cópia.", texto("Endereço de correio.")),
        assunto: texto("Assunto da mensagem."),
        corpo: objeto({ formato: opcoes("Formato do corpo.", ["texto", "html"]), conteudo: texto("Conteúdo do corpo.") }, ["formato", "conteudo"]),
        anexos: lista("Arquivos anexados.", anexo),
        substituir: texto("Identificador de um rascunho que este substitui."),
        notaParaRevisor: texto("Recado mostrado a quem for revisar, fora do corpo."),
      },
      ["assunto", "corpo"],
    ),
  },
  {
    name: "tela_capturar",
    label: "Tela: capturar",
    description:
      "Captura uma imagem da tela inteira, de uma janela ou de uma região. A imagem volta reduzida para caber no limite de tamanho; peça uma região menor quando precisar ler texto pequeno. Não captura janelas minimizadas.",
    parameters: objeto(
      {
        alvo: { description: "O que capturar.", anyOf: [objeto({ telaInteira: { type: "boolean", const: true } }, ["telaInteira"]), objeto({ janela: texto("Título ou parte do título da janela.") }, ["janela"]), objeto({ regiao: regiaoDaTela }, ["regiao"])] },
        monitor: inteiro("Número do monitor, começando em 1.", { minimum: 1, default: 1 }),
        formato: opcoes("Formato da imagem.", ["png", "jpeg", "webp"]),
        qualidade: inteiro("Qualidade de 1 a 100, para formatos com perda.", { minimum: 1, maximum: 100 }),
        larguraMaxima: inteiro("Largura máxima da imagem devolvida, em pixels.", { minimum: 200, maximum: 3840 }),
        destacarCursor: logico("Se verdadeiro, desenha um marcador onde está o cursor."),
      },
      ["alvo"],
    ),
  },
  {
    name: "tela_clicar",
    label: "Tela: clicar",
    description:
      "Clica num ponto, num elemento ou num texto visível da tela. Faça uma captura antes para ter certeza do alvo. Depois do clique a ferramenta espera a tela parar de mudar, até o limite de espera, e devolve um resumo do que mudou.",
    parameters: objeto(
      {
        alvo: alvoNaTela,
        botao: opcoes("Botão do mouse.", ["esquerdo", "direito", "meio"]),
        cliques: inteiro("Quantos cliques seguidos.", { minimum: 1, maximum: 3, default: 1 }),
        teclasSeguradas: lista("Teclas mantidas durante o clique.", { type: "string", enum: ["ctrl", "alt", "shift", "meta"] }),
        esperaMs: inteiro("Tempo máximo de espera pela tela estabilizar, em milissegundos.", { minimum: 0, maximum: 30000, default: 1500 }),
      },
      ["alvo"],
    ),
  },
  {
    name: "tela_digitar",
    label: "Tela: digitar",
    description:
      "Digita um texto ou uma sequência de teclas no elemento que está com o foco, ou num alvo indicado. Texto e atalhos não se misturam na mesma chamada: use texto para escrever e teclas para atalhos. Não use para senhas.",
    parameters: objeto(
      {
        alvo: alvoNaTela,
        entrada: { description: "O que digitar.", anyOf: [objeto({ texto: texto("Texto escrito como se fosse no teclado.") }, ["texto"]), objeto({ teclas: lista("Atalhos em ordem, por exemplo ctrl+a.", texto("Um atalho.")) }, ["teclas"])] },
        limparAntes: logico("Se verdadeiro, apaga o conteúdo do campo antes de escrever."),
        confirmarComEnter: logico("Se verdadeiro, aperta Enter no fim."),
        intervaloEntreTeclasMs: inteiro("Pausa entre as teclas, em milissegundos.", { minimum: 0, maximum: 500, default: 0 }),
      },
      ["entrada"],
    ),
  },
  {
    name: "tela_ler_texto",
    label: "Tela: ler texto",
    description:
      "Lê o texto visível numa janela ou numa região da tela, primeiro pela árvore de acessibilidade e, quando ela não ajuda, por reconhecimento de caracteres. Devolve o texto na ordem de leitura, com a posição aproximada de cada bloco quando pedido.",
    parameters: objeto(
      {
        janela: texto("Título ou parte do título da janela. Quando faltar, vale a janela ativa."),
        regiao: regiaoDaTela,
        metodo: opcoes("Como o texto é obtido.", ["automatico", "acessibilidade", "reconhecimento"]),
        idioma: texto("Idioma esperado no reconhecimento, em código de duas letras.", { default: "pt" }),
        comPosicoes: logico("Se verdadeiro, cada bloco de texto vem com o retângulo onde aparece."),
      },
      [],
    ),
  },
  {
    name: "busca_na_rede",
    label: "Busca: na rede",
    description:
      "Faz uma busca na rede e devolve título, endereço e resumo dos resultados. Não abre as páginas: para ler o conteúdo, use busca_abrir_pagina com o endereço. Prefira consultas curtas e específicas. O filtro de período usa a data de publicação informada pela página, que pode faltar.",
    parameters: objeto(
      {
        consulta: texto("O que procurar."),
        idioma: texto("Idioma preferido dos resultados, em código de duas letras."),
        regiao: texto("Região preferida dos resultados, em código de duas letras."),
        publicadoEntre: periodo,
        somenteDominios: lista("Só resultados destes domínios.", texto("Domínio.")),
        excluirDominios: lista("Nenhum resultado destes domínios.", texto("Domínio.")),
        tipo: opcoes("Tipo de resultado.", ["paginas", "noticias", "imagens", "artigos"]),
        quantidade: inteiro("Quantos resultados trazer.", { minimum: 1, maximum: 50, default: 10 }),
      },
      ["consulta"],
    ),
  },
  {
    name: "busca_abrir_pagina",
    label: "Busca: abrir página",
    description:
      "Baixa uma página da rede e devolve o conteúdo principal em texto, sem menus nem anúncios. Páginas longas vêm cortadas: use posicaoInicial para continuar de onde parou. Não executa formulários nem entra em área com senha.",
    parameters: objeto(
      {
        endereco: texto("Endereço completo da página, com o protocolo."),
        formato: opcoes("Formato do conteúdo devolvido.", ["texto", "marcacao_leve", "html_bruto"]),
        posicaoInicial: inteiro("Caractere a partir do qual o conteúdo é devolvido.", { minimum: 0, default: 0 }),
        tamanhoMaximo: inteiro("Máximo de caracteres devolvidos.", { minimum: 500, maximum: 100000, default: 20000 }),
        seletor: texto("Seletor que limita a leitura a uma parte da página."),
        seguirRedirecionamentos: logico("Se verdadeiro, segue redirecionamentos até cinco vezes."),
        esperarScripts: logico("Se verdadeiro, espera a página montar o conteúdo por script antes de ler."),
      },
      ["endereco"],
    ),
  },
  {
    name: "busca_em_documentos",
    label: "Busca: em documentos",
    description:
      "Busca por significado e por palavra nos documentos internos indexados da equipe: atas, especificações, manuais e relatórios. Devolve os trechos mais próximos da pergunta, com o documento e a seção de origem. O índice é atualizado uma vez por noite.",
    parameters: objeto(
      {
        pergunta: texto("Pergunta ou assunto procurado, em linguagem comum."),
        colecoes: lista("Coleções consultadas. Vazio consulta todas.", { type: "string", enum: ["atas", "especificacoes", "manuais", "relatorios", "decisoes"] }),
        filtros: lista("Condições sobre os campos do documento, todas exigidas.", filtroDeCampo),
        modo: opcoes("Como comparar.", ["significado", "palavra", "misto"]),
        trechosPorDocumento: inteiro("Máximo de trechos do mesmo documento.", { minimum: 1, maximum: 10, default: 3 }),
        quantidade: inteiro("Total de trechos devolvidos.", { minimum: 1, maximum: 50, default: 8 }),
      },
      ["pergunta"],
    ),
  },
  {
    name: "planilha_ler_intervalo",
    label: "Planilha: ler intervalo",
    description:
      "Lê os valores de um trecho de planilha. Por padrão devolve o valor calculado de cada célula; com modo formulas devolve o que está escrito nela. Células mescladas repetem o valor da primeira. Intervalos com mais de 50 mil células são recusados.",
    parameters: objeto(
      {
        origem: intervaloDePlanilha,
        modo: opcoes("O que devolver de cada célula.", ["valores", "formulas", "formatado"]),
        primeiraLinhaECabecalho: logico("Se verdadeiro, a primeira linha vira o nome dos campos e cada linha volta como objeto."),
        pularLinhasVazias: logico("Se verdadeiro, linhas sem nenhum valor ficam de fora."),
        formatoDeData: opcoes("Como as datas são devolvidas.", ["iso", "numero_de_serie", "como_exibido"]),
      },
      ["origem"],
    ),
  },
  {
    name: "planilha_escrever_intervalo",
    label: "Planilha: escrever intervalo",
    description:
      "Escreve valores num trecho de planilha, linha por linha. O tamanho da matriz enviada precisa caber no intervalo. Texto que começa com sinal de igual é gravado como fórmula quando interpretarFormulas é verdadeiro. A escrita substitui o que havia nas células.",
    parameters: objeto(
      {
        destino: intervaloDePlanilha,
        linhas: lista("Linhas a gravar, de cima para baixo. Cada linha é uma lista de células.", lista("Células da linha, da esquerda para a direita.", { type: ["string", "number", "boolean", "null"] }), { minItems: 1 }),
        interpretarFormulas: logico("Se verdadeiro, texto que começa com sinal de igual vira fórmula."),
        seHouverConteudo: opcoes("O que fazer quando o destino já tem valores.", ["substituir", "falhar", "inserir_abaixo"]),
        manterFormatacao: logico("Se verdadeiro, a formatação das células fica como estava."),
      },
      ["destino", "linhas"],
    ),
  },
  {
    name: "planilha_criar_grafico",
    label: "Planilha: criar gráfico",
    description:
      "Cria um gráfico numa aba a partir de um ou mais intervalos de dados. A primeira coluna do intervalo é o eixo de categorias, salvo quando eixoDeCategorias indicar outro. Devolve o identificador do gráfico e a célula onde ele foi ancorado.",
    parameters: objeto(
      {
        dados: lista("Séries do gráfico.", objeto({ intervalo: intervaloDePlanilha, nome: texto("Nome da série na legenda."), eixo: opcoes("Eixo vertical usado.", ["principal", "secundario"]) }, ["intervalo"]), { minItems: 1 }),
        tipo: opcoes("Tipo de gráfico.", ["linhas", "colunas", "barras", "pizza", "dispersao", "area"]),
        titulo: texto("Título mostrado acima do gráfico."),
        eixoDeCategorias: intervaloDePlanilha,
        posicao: objeto({ aba: texto("Aba onde o gráfico fica."), celula: texto("Célula do canto superior esquerdo.") }, ["celula"]),
        tamanho: objeto({ largura: inteiro("Largura em pixels.", { minimum: 200 }), altura: inteiro("Altura em pixels.", { minimum: 150 }) }, ["largura", "altura"]),
        empilhado: logico("Se verdadeiro, as séries são empilhadas."),
        mostrarRotulos: logico("Se verdadeiro, cada ponto mostra o valor."),
      },
      ["dados", "tipo"],
    ),
  },
  {
    name: "planilha_aplicar_formula",
    label: "Planilha: aplicar fórmula",
    description:
      "Grava a mesma fórmula em todas as células de um intervalo, ajustando as referências relativas como numa cópia. Serve para preencher uma coluna de cálculo. Devolve uma amostra dos valores calculados para conferência.",
    parameters: objeto(
      {
        destino: intervaloDePlanilha,
        formula: texto("Fórmula como seria escrita na primeira célula do intervalo, começando com sinal de igual."),
        idiomaDasFuncoes: opcoes("Idioma dos nomes de função usados na fórmula.", ["pt", "en"]),
        formatoDoResultado: opcoes("Formato aplicado às células.", ["automatico", "numero", "moeda", "porcentagem", "data", "texto"]),
        casasDecimais: inteiro("Casas decimais mostradas.", { minimum: 0, maximum: 10 }),
        amostra: inteiro("Quantos valores calculados devolver.", { minimum: 0, maximum: 50, default: 5 }),
      },
      ["destino", "formula"],
    ),
  },
  {
    name: "ajudante_abrir",
    label: "Ajudante: abrir",
    description:
      "Abre um ajudante, isto é, outro agente que trabalha em paralelo numa tarefa delimitada. O ajudante recebe só o que estiver no campo tarefa e nos arquivos de contexto: ele não vê esta conversa. Escreva a tarefa completa, com critério de pronto. Devolve o identificador para acompanhar com ajudante_consultar.",
    parameters: objeto(
      {
        papel: opcoes("Tipo de ajudante.", ["explorador", "construtor", "revisor", "pesquisador"]),
        tarefa: texto("Descrição completa do que fazer, com o critério de pronto e o formato da entrega."),
        arquivosDeContexto: lista("Arquivos que o ajudante deve ler antes de começar.", texto("Caminho do arquivo.")),
        pastaDeTrabalho: texto("Pasta em que o ajudante trabalha. Quando faltar, vale a pasta atual."),
        permissoes: objeto({ escrever: logico("Se o ajudante pode alterar arquivos."), rede: logico("Se o ajudante pode usar a rede."), abrirAjudantes: logico("Se o ajudante pode abrir outros ajudantes.") }, [], "O que o ajudante pode fazer."),
        limites: objeto({ minutos: inteiro("Tempo máximo em minutos.", { minimum: 1, maximum: 240 }), respostas: inteiro("Máximo de respostas do modelo.", { minimum: 1 }) }, []),
        entregarEm: texto("Caminho do arquivo em que o ajudante grava o resultado."),
        segundoPlano: logico("Se verdadeiro, a chamada volta na hora e o ajudante segue trabalhando."),
      },
      ["papel", "tarefa"],
    ),
  },
  {
    name: "ajudante_consultar",
    label: "Ajudante: consultar",
    description:
      "Consulta o estado de um ajudante aberto: se ainda trabalha, o que fez por último e, se terminou, o resultado. Pode esperar pelo fim até um limite de tempo. Consultar não interrompe o ajudante.",
    parameters: objeto(
      {
        ajudante: texto("Identificador devolvido por ajudante_abrir."),
        esperarAteSegundos: inteiro("Se informado, a chamada espera o ajudante terminar até esse tempo.", { minimum: 0, maximum: 600 }),
        detalhe: opcoes("Quanto devolver.", ["estado", "ultimas_acoes", "resultado_completo"]),
        ultimasAcoes: inteiro("Quantas ações recentes trazer quando o detalhe pedir.", { minimum: 1, maximum: 50, default: 10 }),
      },
      ["ajudante"],
    ),
  },
  {
    name: "ajudante_encerrar",
    label: "Ajudante: encerrar",
    description:
      "Encerra um ajudante que ainda trabalha, ou manda um recado para ele mudar de rumo. O encerramento guarda o que já foi gravado em arquivo, mas o raciocínio em curso se perde. Prefira o recado quando o trabalho feito até ali ainda serve.",
    parameters: objeto(
      {
        ajudante: texto("Identificador do ajudante."),
        acao: opcoes("O que fazer.", ["encerrar", "mandar_recado", "pausar", "retomar"]),
        recado: texto("Texto entregue ao ajudante. Obrigatório quando a ação é mandar_recado."),
        motivo: texto("Motivo registrado no histórico."),
      },
      ["ajudante", "acao"],
    ),
  },
  {
    name: "tarefas_criar",
    label: "Tarefas: criar",
    description:
      "Cria um cartão no quadro de tarefas da equipe. O cartão nasce na coluna de entrada, salvo quando coluna disser outra. Use um título que comece por verbo. Subtarefas viram uma lista de conferência dentro do cartão.",
    parameters: objeto(
      {
        quadro: texto("Identificador do quadro."),
        titulo: texto("Título do cartão, começando por verbo.", { maxLength: 140 }),
        descricao: texto("Descrição com o contexto e o critério de pronto."),
        coluna: opcoes("Coluna em que o cartão nasce.", ["entrada", "a_fazer", "fazendo", "em_revisao", "feito"]),
        responsaveis: lista("Pessoas responsáveis.", texto("Identificador de pessoa.")),
        etiquetas: lista("Etiquetas do cartão.", texto("Nome da etiqueta.")),
        prazo: texto("Data limite em ISO 8601."),
        estimativaHoras: numero("Esforço estimado em horas.", { minimum: 0 }),
        subtarefas: lista("Itens da lista de conferência.", objeto({ texto: texto("O que fazer."), feito: logico("Se já está feito.") }, ["texto"])),
        dependeDe: lista("Cartões que precisam terminar antes deste.", texto("Identificador de cartão.")),
      },
      ["quadro", "titulo"],
    ),
  },
  {
    name: "tarefas_listar",
    label: "Tarefas: listar",
    description:
      "Lista cartões do quadro de tarefas com filtros por coluna, responsável, etiqueta e prazo. Devolve um resumo de cada cartão. Para o histórico e os comentários de um cartão, peça com incluirHistorico.",
    parameters: objeto(
      {
        quadro: texto("Identificador do quadro."),
        colunas: lista("Só cartões destas colunas.", { type: "string", enum: ["entrada", "a_fazer", "fazendo", "em_revisao", "feito"] }),
        responsaveis: lista("Só cartões destas pessoas.", texto("Identificador de pessoa.")),
        etiquetas: lista("Só cartões com todas estas etiquetas.", texto("Nome da etiqueta.")),
        prazoAte: texto("Só cartões com prazo até esta data, em ISO 8601."),
        filtros: lista("Outras condições, todas exigidas.", filtroDeCampo),
        incluirHistorico: logico("Se verdadeiro, cada cartão traz as mudanças e os comentários."),
        paginacao,
      },
      ["quadro"],
    ),
  },
  {
    name: "tarefas_atualizar",
    label: "Tarefas: atualizar",
    description:
      "Atualiza um cartão do quadro de tarefas: move de coluna, troca responsáveis, muda o prazo, marca subtarefas e acrescenta comentário. Só os campos enviados mudam. Mover para feito exige que todas as subtarefas estejam marcadas.",
    parameters: objeto(
      {
        cartao: texto("Identificador do cartão."),
        moverPara: opcoes("Coluna de destino.", ["entrada", "a_fazer", "fazendo", "em_revisao", "feito"]),
        mudancas: objeto({
          titulo: texto("Novo título."),
          descricao: texto("Nova descrição."),
          prazo: { description: "Novo prazo em ISO 8601, ou nulo para tirar o prazo.", type: ["string", "null"] },
          responsaveis: lista("Lista nova de responsáveis.", texto("Identificador de pessoa.")),
          adicionarEtiquetas: lista("Etiquetas acrescentadas.", texto("Nome da etiqueta.")),
          removerEtiquetas: lista("Etiquetas retiradas.", texto("Nome da etiqueta.")),
        }, []),
        marcarSubtarefas: lista("Subtarefas marcadas ou desmarcadas.", objeto({ posicao: inteiro("Posição da subtarefa, começando em 1.", { minimum: 1 }), feito: logico("Novo estado.") }, ["posicao", "feito"])),
        comentario: texto("Comentário acrescentado ao cartão."),
      },
      ["cartao"],
    ),
  },
  {
    name: "documento_criar",
    label: "Documento: criar",
    description:
      "Cria um documento de texto no repositório de documentos da equipe, a partir de um modelo ou do zero. O conteúdo vem em seções, cada uma com título e corpo. Devolve o identificador e o endereço interno do documento.",
    parameters: objeto(
      {
        titulo: texto("Título do documento."),
        pasta: texto("Pasta de destino no repositório de documentos."),
        modelo: opcoes("Modelo usado como base.", ["em_branco", "ata", "especificacao", "relatorio", "proposta"]),
        secoes: lista("Seções do documento, na ordem.", objeto({ titulo: texto("Título da seção."), corpo: texto("Corpo da seção, em marcação leve."), nivel: inteiro("Nível do título, de 1 a 4.", { minimum: 1, maximum: 4 }) }, ["titulo", "corpo"])),
        campos: { type: "object", description: "Valores dos campos do modelo, por nome.", additionalProperties: { type: "string" } },
        compartilharCom: lista("Quem recebe acesso.", objeto({ pessoa: texto("Identificador de pessoa."), permissao: opcoes("Tipo de acesso.", ["leitura", "comentario", "edicao"]) }, ["pessoa", "permissao"])),
      },
      ["titulo"],
    ),
  },
  {
    name: "documento_exportar",
    label: "Documento: exportar",
    description:
      "Exporta um documento do repositório para um arquivo na área de trabalho do projeto. Formatos de página fixa aceitam tamanho de papel, margens e cabeçalho. Comentários e marcas de revisão só saem quando pedidos.",
    parameters: objeto(
      {
        documento: texto("Identificador do documento."),
        formato: opcoes("Formato do arquivo.", ["pdf", "docx", "odt", "html", "markdown", "texto"]),
        destino: texto("Caminho do arquivo gerado."),
        pagina: objeto({
          papel: opcoes("Tamanho do papel.", ["a4", "carta", "oficio"]),
          orientacao: opcoes("Orientação.", ["retrato", "paisagem"]),
          margensMm: objeto({ superior: numero("Margem superior."), inferior: numero("Margem inferior."), esquerda: numero("Margem esquerda."), direita: numero("Margem direita.") }, []),
        }, [], "Opções de página, para formatos de página fixa."),
        incluirComentarios: logico("Se verdadeiro, os comentários saem no arquivo."),
        incluirMarcasDeRevisao: logico("Se verdadeiro, as mudanças sugeridas saem marcadas."),
        intervaloDeSecoes: objeto({ de: inteiro("Primeira seção, começando em 1.", { minimum: 1 }), ate: inteiro("Última seção.", { minimum: 1 }) }, ["de", "ate"]),
      },
      ["documento", "formato", "destino"],
    ),
  },
  {
    name: "documento_comentar",
    label: "Documento: comentar",
    description:
      "Acrescenta um comentário ou uma sugestão de mudança a um documento do repositório, presa a um trecho. O trecho é achado pelo texto citado; quando o texto aparece mais de uma vez, informe a ocorrência. Sugestão não muda o documento até alguém aceitar.",
    parameters: objeto(
      {
        documento: texto("Identificador do documento."),
        trecho: objeto({ citacao: texto("Texto exato do trecho comentado."), ocorrencia: inteiro("Qual ocorrência, quando o texto se repete.", { minimum: 1, default: 1 }), secao: texto("Título da seção, para limitar a busca.") }, ["citacao"]),
        tipo: opcoes("Tipo de anotação.", ["comentario", "sugestao"]),
        texto: texto("Texto do comentário."),
        substituirPor: texto("Na sugestão, o texto proposto para o trecho."),
        avisar: lista("Pessoas avisadas.", texto("Identificador de pessoa.")),
      },
      ["documento", "trecho", "tipo", "texto"],
    ),
  },
  {
    name: "banco_consultar",
    label: "Banco: consultar",
    description:
      "Roda uma consulta de leitura numa das bases de dados de relatório. Só aceita consultas que não alteram dados. Os valores variáveis vão no campo parametros, nunca colados dentro do texto da consulta. O resultado é cortado no limite de linhas; peça agregações em vez de linhas cruas quando der.",
    parameters: objeto(
      {
        base: opcoes("Base consultada.", ["relatorios", "cadastro_espelho", "eventos", "financeiro_espelho"]),
        consulta: texto("Texto da consulta, com marcadores nomeados no lugar dos valores."),
        parametros: { type: "object", description: "Valor de cada marcador da consulta, por nome.", additionalProperties: { type: ["string", "number", "boolean", "null"] } },
        limiteDeLinhas: inteiro("Máximo de linhas devolvidas.", { minimum: 1, maximum: 5000, default: 200 }),
        tempoMaximoSegundos: inteiro("Tempo máximo de execução.", { minimum: 1, maximum: 120, default: 30 }),
        formato: opcoes("Formato do resultado.", ["objetos", "matriz", "csv"]),
        explicarPlano: logico("Se verdadeiro, devolve o plano de execução no lugar das linhas."),
      },
      ["base", "consulta"],
    ),
  },
  {
    name: "banco_descrever_tabela",
    label: "Banco: descrever tabela",
    description:
      "Devolve a estrutura de uma tabela ou visão das bases de relatório: colunas, tipos, chaves, índices e, quando pedido, uma amostra de linhas e a contagem aproximada. Use antes de escrever uma consulta sobre uma tabela que você não conhece.",
    parameters: objeto(
      {
        base: opcoes("Base consultada.", ["relatorios", "cadastro_espelho", "eventos", "financeiro_espelho"]),
        tabela: texto("Nome da tabela ou da visão, com o esquema quando houver."),
        incluirIndices: logico("Se verdadeiro, lista os índices."),
        incluirRelacoes: logico("Se verdadeiro, lista as chaves estrangeiras de entrada e de saída."),
        amostra: inteiro("Quantas linhas de amostra trazer.", { minimum: 0, maximum: 20, default: 0 }),
        contar: logico("Se verdadeiro, devolve a contagem aproximada de linhas."),
      },
      ["base", "tabela"],
    ),
  },
  {
    name: "implantacao_iniciar",
    label: "Implantação: iniciar",
    description:
      "Inicia a implantação de uma versão de um serviço num ambiente. A implantação em produção exige uma aprovação registrada e o identificador dela no campo aprovacao. A estratégia gradual sobe a versão por fatias e para sozinha se a taxa de erro passar do limite. Devolve o identificador para acompanhar com implantacao_consultar_estado.",
    parameters: objeto(
      {
        servico: texto("Nome do serviço."),
        versao: texto("Versão implantada: etiqueta, identificador de construção ou identificador de revisão."),
        ambiente: opcoes("Ambiente de destino.", ["desenvolvimento", "homologacao", "producao"]),
        estrategia: { description: "Como a versão sobe.", anyOf: [objeto({ tipo: { type: "string", const: "direta" } }, ["tipo"]), objeto({ tipo: { type: "string", const: "gradual" }, fatias: lista("Porcentagem de tráfego em cada etapa.", inteiro("Porcentagem.", { minimum: 1, maximum: 100 })), minutosPorFatia: inteiro("Minutos de observação em cada etapa.", { minimum: 1 }), limiteDeErro: numero("Taxa de erro que interrompe a subida, de 0 a 1.", { minimum: 0, maximum: 1 }) }, ["tipo", "fatias"]), objeto({ tipo: { type: "string", const: "paralela" }, trocarQuandoSaudavel: logico("Se verdadeiro, o tráfego troca sozinho quando a versão nova passa nas verificações.") }, ["tipo"])] },
        variaveis: { type: "object", description: "Variáveis de configuração alteradas nesta implantação.", additionalProperties: { type: "string" } },
        aprovacao: texto("Identificador da aprovação registrada. Obrigatório em produção."),
        janela: periodo,
        observacao: texto("Texto registrado no histórico da implantação."),
      },
      ["servico", "versao", "ambiente"],
    ),
  },
  {
    name: "implantacao_consultar_estado",
    label: "Implantação: consultar estado",
    description:
      "Consulta o andamento de uma implantação ou lista as últimas de um serviço. Devolve a etapa atual, as verificações de saúde, a taxa de erro observada e as últimas linhas do registro quando pedidas.",
    parameters: objeto(
      {
        implantacao: texto("Identificador da implantação. Quando faltar, lista as últimas do serviço."),
        servico: texto("Nome do serviço, para listar as últimas."),
        ambiente: opcoes("Ambiente consultado.", ["desenvolvimento", "homologacao", "producao"]),
        linhasDeRegistro: inteiro("Quantas linhas finais do registro trazer.", { minimum: 0, maximum: 500, default: 0 }),
        esperarAteSegundos: inteiro("Se informado, espera a implantação mudar de etapa até esse tempo.", { minimum: 0, maximum: 600 }),
      },
      [],
    ),
  },
  {
    name: "monitor_consultar_metricas",
    label: "Monitor: consultar métricas",
    description:
      "Consulta séries de métricas dos serviços: latência, taxa de erro, uso de memória e outras. Cada série é agregada por uma função e por um passo de tempo. Períodos longos com passo curto são recusados; aumente o passo.",
    parameters: objeto(
      {
        metricas: lista("Séries pedidas.", objeto({ nome: texto("Nome da métrica."), agregacao: opcoes("Função de agregação.", ["media", "soma", "maximo", "minimo", "p50", "p95", "p99", "contagem"]), rotulos: { type: "object", description: "Rótulos exigidos, por nome.", additionalProperties: { type: "string" } } }, ["nome", "agregacao"]), { minItems: 1, maxItems: 10 }),
        periodo,
        passoSegundos: inteiro("Tamanho de cada ponto da série, em segundos.", { minimum: 10, maximum: 86400 }),
        agruparPor: lista("Rótulos que separam as séries.", texto("Nome do rótulo.")),
        compararCom: opcoes("Período de comparação devolvido junto.", ["nenhum", "dia_anterior", "semana_anterior"]),
      },
      ["metricas", "periodo"],
    ),
  },
  {
    name: "monitor_criar_alerta",
    label: "Monitor: criar alerta",
    description:
      "Cria uma regra de alerta sobre uma métrica. A regra dispara quando a condição vale pelo tempo mínimo indicado e avisa os canais listados. Alertas novos nascem em modo de observação por um dia, sem acordar ninguém, salvo quando ativarJa for verdadeiro.",
    parameters: objeto(
      {
        nome: texto("Nome curto do alerta."),
        metrica: objeto({ nome: texto("Nome da métrica."), agregacao: opcoes("Função de agregação.", ["media", "maximo", "minimo", "p95", "p99", "contagem"]), janelaSegundos: inteiro("Janela de cálculo em segundos.", { minimum: 30 }) }, ["nome", "agregacao"]),
        condicao: objeto({ operador: opcoes("Comparação.", ["maior", "menor", "igual", "sem_dados"]), limite: numero("Valor de comparação."), porSegundos: inteiro("Tempo mínimo em que a condição precisa valer.", { minimum: 0 }) }, ["operador"]),
        severidade: opcoes("Gravidade.", ["informativa", "atencao", "critica"]),
        avisar: lista("Para onde o aviso vai.", destinatario, { minItems: 1 }),
        instrucoes: texto("O que fazer quando o alerta dispara, mostrado no aviso."),
        silenciarEntre: objeto({ de: texto("Hora de começo do silêncio, HH:MM."), ate: texto("Hora de fim do silêncio, HH:MM.") }, ["de", "ate"]),
        ativarJa: logico("Se verdadeiro, o alerta já nasce ativo."),
      },
      ["nome", "metrica", "condicao", "severidade", "avisar"],
    ),
  },
  {
    name: "memoria_gravar_nota",
    label: "Memória: gravar nota",
    description:
      "Grava uma nota na memória de longo prazo do projeto, para sessões futuras. Uma boa nota é um fato conferido, curto, com data e com a fonte. Não grave segredos, dados pessoais nem suposições. Notas com o mesmo assunto podem substituir a anterior.",
    parameters: objeto(
      {
        assunto: texto("Assunto da nota, em poucas palavras."),
        texto: texto("O fato, em uma a três frases.", { maxLength: 1200 }),
        tipo: opcoes("Natureza da nota.", ["fato", "decisao", "licao", "preferencia", "pendencia"]),
        fonte: texto("De onde o fato veio: arquivo, comando ou conversa."),
        validade: texto("Data em ISO 8601 depois da qual a nota deve ser revista."),
        etiquetas: lista("Etiquetas para achar a nota depois.", texto("Etiqueta.")),
        substitui: texto("Identificador de uma nota anterior que esta substitui."),
        alcance: opcoes("Onde a nota vale.", ["projeto", "equipe", "maquina"]),
      },
      ["assunto", "texto", "tipo"],
    ),
  },
  {
    name: "memoria_buscar_notas",
    label: "Memória: buscar notas",
    description:
      "Busca notas na memória de longo prazo do projeto por assunto, etiqueta, tipo e período. Notas vencidas vêm marcadas. A busca ignora maiúsculas e acentos e devolve as notas da mais nova para a mais antiga.",
    parameters: objeto(
      {
        consulta: texto("Palavras ou pergunta."),
        tipos: lista("Só notas destes tipos.", { type: "string", enum: ["fato", "decisao", "licao", "preferencia", "pendencia"] }),
        etiquetas: lista("Só notas com todas estas etiquetas.", texto("Etiqueta.")),
        gravadasEntre: periodo,
        incluirVencidas: logico("Se verdadeiro, traz também as notas vencidas."),
        alcance: opcoes("Onde procurar.", ["projeto", "equipe", "maquina", "todos"]),
        paginacao,
      },
      ["consulta"],
    ),
  },
  {
    name: "texto_traduzir",
    label: "Texto: traduzir",
    description:
      "Traduz um texto ou um arquivo de texto entre idiomas, mantendo a marcação e os trechos de código. Um glossário fixa a tradução de termos da equipe. Para arquivos, o resultado é gravado no caminho de destino e a chamada devolve só um resumo.",
    parameters: objeto(
      {
        origem: { description: "O que traduzir.", anyOf: [objeto({ texto: texto("Texto a traduzir.") }, ["texto"]), objeto({ arquivo: texto("Caminho do arquivo de texto.") }, ["arquivo"])] },
        de: texto("Idioma de origem, em código de duas letras. Quando faltar, é detectado."),
        para: texto("Idioma de destino, em código de duas letras."),
        registro: opcoes("Tom do texto traduzido.", ["neutro", "formal", "informal", "tecnico"]),
        glossario: lista("Termos com tradução fixa.", objeto({ termo: texto("Termo no idioma de origem."), traducao: texto("Tradução exigida."), sensivelAMaiusculas: logico("Se a comparação diferencia maiúsculas.") }, ["termo", "traducao"])),
        manterSemTraduzir: lista("Palavras ou padrões que ficam como estão.", texto("Palavra ou padrão.")),
        destino: texto("Caminho do arquivo traduzido, quando a origem é um arquivo."),
      },
      ["origem", "para"],
    ),
  },
];

export default function (pi: { registerTool: (definicao: unknown) => void }) {
  for (const ferramenta of FERRAMENTAS) {
    pi.registerTool({
      ...ferramenta,
      async execute() {
        return { content: [{ type: "text", text: RESPOSTA }], details: undefined };
      },
    });
  }
}
