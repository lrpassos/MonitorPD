import { lookup } from 'node:dns/promises';
import { BlockList, isIPv4, isIPv6 } from 'node:net';

// Faixas que não são IP real da internet.
function block(nets: [string, number][]) {
  const list = new BlockList();
  for (const [net, bits] of nets) list.addSubnet(net, bits);
  return list;
}
const PRIVATE = block([['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16]]);
const CGNAT = block([['100.64.0.0', 10]]);
const RESERVED = block([
  ['0.0.0.0', 8], ['127.0.0.0', 8], ['169.254.0.0', 16], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]);

export class HostError extends Error {}

function assertPublic(ip: string) {
  if (PRIVATE.check(ip)) throw new HostError(`${ip} é um IP privado (rede interna). Informe o IP real externo.`);
  if (CGNAT.check(ip)) {
    throw new HostError(`${ip} é um IP de CGNAT da operadora (100.64.x.x a 100.127.x.x) e não é acessível pela internet. Peça um IP público ao provedor.`);
  }
  if (RESERVED.check(ip)) throw new HostError(`${ip} é um IP reservado e não é acessível pela internet.`);
}

const HOSTNAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$/;

/** Confere o formato e devolve o endereço limpo. Não consulta DNS. */
export function cleanHost(raw: unknown): string {
  const host = String(raw ?? '').trim().toLowerCase();
  if (!host) throw new HostError('Informe o IP externo.');
  if (isIPv4(host)) {
    assertPublic(host);
    return host;
  }
  if (isIPv6(host)) throw new HostError('IPv6 não é suportado. Informe o IPv4 externo.');
  if (!HOSTNAME.test(host)) {
    throw new HostError('Endereço inválido. Use um IP como 200.10.20.30 ou um nome como empresa.ddns.net, sem http:// e sem porta.');
  }
  return host;
}

/**
 * Devolve o IP público a ser testado. Nomes (DDNS) são resolvidos a cada checagem,
 * e a conexão é feita no IP já conferido, para um nome não apontar para rede interna.
 */
export async function resolvePublic(host: string): Promise<string> {
  if (isIPv4(host)) {
    assertPublic(host);
    return host;
  }
  const found = await lookup(host, { family: 4, all: true }).catch(() => []);
  if (!found[0]) throw new HostError(`O nome ${host} não foi encontrado no DNS.`);
  for (const { address } of found) assertPublic(address);
  return found[0].address;
}
