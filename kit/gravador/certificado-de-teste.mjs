// Gera, na hora e so na memoria, um certificado autoassinado para 127.0.0.1 e
// localhost. Serve para os testes subirem um servidor https local sem rede
// externa e sem arquivo de chave guardado no repositorio.

import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';

function tamanho(n) {
  if (n < 0x80) return Buffer.from([n]);
  const bytes = [];
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

// Um elemento DER: marca, tamanho e conteudo.
function der(marca, ...partes) {
  const conteudo = Buffer.concat(partes);
  return Buffer.concat([Buffer.from([marca]), tamanho(conteudo.length), conteudo]);
}

const sequencia = (...partes) => der(0x30, ...partes);
const oid = (...bytes) => der(0x06, Buffer.from(bytes));

function horaUTC(data) {
  const texto = data.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z';
  return der(0x17, Buffer.from(texto, 'ascii'));
}

// Devolve { chave, certificado } em PEM. O certificado vale por um dia.
export function gerarCertificadoDeTeste() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const algoritmo = sequencia(oid(0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02)); // ecdsa-with-SHA256
  const nome = sequencia(
    der(0x31, sequencia(oid(0x55, 0x04, 0x03), der(0x0c, Buffer.from('localhost', 'utf8')))),
  );
  const agora = Date.now();
  const validade = sequencia(horaUTC(new Date(agora - 3600_000)), horaUTC(new Date(agora + 24 * 3600_000)));
  const serie = Buffer.concat([Buffer.from([0x01]), randomBytes(8)]);
  const nomesAlternativos = sequencia(
    der(0x82, Buffer.from('localhost', 'ascii')),
    der(0x87, Buffer.from([127, 0, 0, 1])),
  );
  const extensoes = der(0xa3, sequencia(sequencia(oid(0x55, 0x1d, 0x11), der(0x04, nomesAlternativos))));
  const corpo = sequencia(
    der(0xa0, der(0x02, Buffer.from([0x02]))), // versao 3
    der(0x02, serie),
    algoritmo,
    nome,
    validade,
    nome,
    publicKey.export({ type: 'spki', format: 'der' }),
    extensoes,
  );
  const assinatura = sign('sha256', corpo, privateKey);
  const certificado = sequencia(corpo, algoritmo, der(0x03, Buffer.from([0x00]), assinatura));
  const linhas = certificado.toString('base64').match(/.{1,64}/g).join('\n');
  return {
    chave: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    certificado: `-----BEGIN CERTIFICATE-----\n${linhas}\n-----END CERTIFICATE-----\n`,
  };
}
