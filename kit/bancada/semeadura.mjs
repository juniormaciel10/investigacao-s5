// Semeadura no fio: transforma o corpo de cada pedido de uma execução da cadeia, plantando paradas
// seguidas de mensagem de continuar a partir do pedido em que o histórico chega a um passo combinado.
import { semear, passosComFronteira } from '../reenvio/semear.mjs';

const ehObjeto = (valor) => valor !== null && typeof valor === 'object' && !Array.isArray(valor);

// Diz de que API é o pedido, pelo caminho e pelo corpo: "chat", "responses" ou null quando o pedido
// não é de cadeia (outra rota, corpo sem a lista da rota, ou com as duas listas).
export function apiDoPedido(caminho, corpo) {
  if (typeof caminho !== 'string' || !ehObjeto(corpo)) return null;
  const rota = caminho.split('?')[0].replace(/\/+$/, '');
  const temMensagens = Array.isArray(corpo.messages);
  const temInput = Array.isArray(corpo.input);
  if (temMensagens && temInput) return null;
  if (/\/chat\/completions$/.test(rota)) return temMensagens ? 'chat' : null;
  if (/\/responses$/.test(rota)) return temInput ? 'responses' : null;
  return null;
}

/**
 * Cria a semeadura de uma execução.
 * ponto: o passo P. Os pedidos passam a sair semeados quando o resultado da gravação do passo P já
 * está no histórico. Obrigatório quando ciclos não é vazia.
 * ciclos: os passos que ganham uma parada e uma mensagem de continuar, cada um de 1 a P. Pode ser vazia.
 * semRaciocinio: true tira os itens "reasoning" de todos os pedidos da Responses, desde o primeiro.
 * "depoisDoPonto" tira só dos pedidos semeados: antes do ponto o pedido segue com o raciocínio, como
 * veio. Pede ciclos com algum passo.
 * empurrao e anuncios são opcionais e vão ao semear; sem eles valem os textos padrão dele.
 *
 * Devolve { transformar, resumo }.
 * transformar({ n, caminho, corpo }) é a função do gancho `transformar` do gravador. Devolve o corpo
 * novo, ou undefined quando o pedido segue como veio. Não altera o corpo recebido. Lança erro quando
 * a gravação do passo P está no corpo e falta a de algum passo de ciclos.
 * resumo() devolve { pedidos, semeados, primeiroSemeado, semRaciocinio, semOPonto }: quantos pedidos
 * passaram pela função, quantos saíram com as paradas plantadas, o n do primeiro deles (ou null),
 * quantos tiveram itens de raciocínio tirados e quantos pedidos de cadeia, depois do primeiro semeado,
 * vieram sem a gravação do passo P no corpo e por isso saíram sem as paradas. semOPonto só conta
 * quando há ciclos.
 */
export function criarSemeadura({ ponto = null, ciclos = [], semRaciocinio = false, empurrao, anuncios } = {}) {
  if (!Array.isArray(ciclos) || ciclos.some((c) => !Number.isInteger(c) || c < 1)) throw new RangeError('semeadura: ciclos tem de ser uma lista de passos inteiros.');
  if (new Set(ciclos).size !== ciclos.length) throw new RangeError('semeadura: ciclos tem passo repetido.');
  if (typeof semRaciocinio !== 'boolean' && semRaciocinio !== 'depoisDoPonto') throw new TypeError('semeadura: semRaciocinio tem de ser true, false ou "depoisDoPonto".');
  if (semRaciocinio === 'depoisDoPonto' && ciclos.length === 0) throw new RangeError('semeadura: semRaciocinio "depoisDoPonto" pede ciclos com pelo menos um passo.');
  if (ciclos.length > 0 || ponto !== null) {
    if (!Number.isInteger(ponto) || ponto < 1) throw new RangeError('semeadura: ponto tem de ser um passo inteiro, a partir de 1.');
    if (ciclos.some((c) => c > ponto)) throw new RangeError('semeadura: cada passo de ciclos tem de estar entre 1 e o ponto.');
  }
  const lista = [...ciclos].sort((a, b) => a - b);
  const textos = { ...(empurrao !== undefined ? { empurrao } : {}), ...(anuncios !== undefined ? { anuncios } : {}) };
  const contas = { pedidos: 0, semeados: 0, primeiroSemeado: null, semRaciocinio: 0, semOPonto: 0 };

  const transformar = ({ n, caminho, corpo } = {}) => {
    contas.pedidos += 1;
    const api = apiDoPedido(caminho, corpo);
    if (api === null) return undefined;
    // Nos pedidos semeados o raciocínio sai com true e com "depoisDoPonto"; antes do ponto, só com true.
    const tirar = semRaciocinio !== false && api === 'responses';
    const tirarAntes = semRaciocinio === true && api === 'responses';

    if (lista.length > 0) {
      const passos = passosComFronteira(corpo, caminho);
      if (passos.includes(ponto)) {
        const faltam = lista.filter((passo) => !passos.includes(passo));
        if (faltam.length > 0) {
          throw new Error(`semeadura: o corpo tem a gravação do passo ${ponto} e não tem a do passo ${faltam.join(', ')}`);
        }
        // O semear só usa a tarefa para conferir que é a cadeia; t1 e t8 dão o mesmo corpo.
        const r = semear({ corpo, caminho, tarefa: 't1', ciclos: lista, modo: 'parada', semRaciocinio: tirar, noFim: true, ...textos });
        contas.semeados += 1;
        contas.primeiroSemeado ??= n ?? null;
        if (r.semeado.raciocinioTirados > 0) contas.semRaciocinio += 1;
        return r.corpo;
      }
      // Depois do primeiro pedido semeado, um pedido de cadeia sem a gravação do ponto segue sem as
      // paradas: o histórico encolheu. Ele entra na conta.
      if (contas.semeados > 0) contas.semOPonto += 1;
    }
    if (tirarAntes && corpo.input.some((item) => item?.type === 'reasoning')) {
      contas.semRaciocinio += 1;
      return semear({ corpo, caminho, tarefa: 't1', ciclos: [], semRaciocinio: true }).corpo;
    }
    return undefined;
  };

  return { transformar, resumo: () => ({ ...contas }) };
}
