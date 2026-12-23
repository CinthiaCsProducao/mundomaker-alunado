/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/printer.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Fala com a ponte local (servidor-impressao.ps1) ou com o Zebra Browser Print: mesma API.
const BASES = ['http://localhost:9100', 'https://localhost:9101']
let base: string | null = null

export type Device = { name: string; uid?: string; online?: boolean; [k: string]: unknown }

/** A ponte respondeu, mas com erro: não adianta (e, ao imprimir, não se deve) tentar o outro endereço. */
class Recusou extends Error {}

async function bpFetch(path: string, init?: RequestInit): Promise<Response> {
  const list = base ? [base] : BASES
  let last: unknown = null
  for (const b of list) {
    try {
      const r = await fetch(b + path, { signal: AbortSignal.timeout(15000), ...init, targetAddressSpace: 'loopback' } as RequestInit)
      if (!r.ok) throw new Recusou(`HTTP ${r.status}`)
      base = b
      return r
    } catch (e) {
      last = e
      if (e instanceof Recusou && init?.method === 'POST') throw e
    }
  }
  base = null
  throw last instanceof Error ? last : new Error('Ponte de impressão indisponível')
}

/** Procura a ZT231. Devolve null se a ponte responde mas não há ZT231; lança erro se a ponte não responde.
 *  `online: false` = o Windows tem a impressora instalada, mas ela está desligada ou sem o cabo USB. */
export async function findZT231(): Promise<Device | null> {
  const r = await bpFetch('/available')
  const data = (await r.json()) as { printer?: Device[] }
  return (data.printer || []).find((d) => d && /ZT231/i.test(d.name)) || null
}

export function sendZpl(device: Device, zpl: string): Promise<void> {
  // clique duplo: o mesmo trabalho que ainda está indo não vai de novo
  const igual = indo.get(zpl)
  if (igual) return igual
  const p = manda(device, zpl).finally(() => indo.delete(zpl))
  indo.set(zpl, p)
  return p
}
const indo = new Map<string, Promise<void>>()
async function manda(device: Device, zpl: string): Promise<void> {
  await bpFetch('/write', {
    method: 'POST',
    // espera bastante: desistir cedo diria "não recebeu" de uma etiqueta que ainda vai sair, e a pessoa imprimiria em dobro
    signal: AbortSignal.timeout(90000),
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ device, data: zpl }),
  })
}
