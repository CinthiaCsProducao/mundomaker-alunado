/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/fixa.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// ZPL das etiquetas fixas de 100 x 70 mm. Mesmo cabeçalho do molde 60x40 do ZebraDesigner.
import { guarda } from './guarda'
import { FIXA } from './zpl'
import { gfa } from './qr'

const LS = 'mm-etq-suporte-esquerda-100x70'
const limitar = (n: number) => Math.max(0, Math.min(FIXA.esquerdaMax, Math.round(n)))
export const lerEsquerda = () => {
  const n = parseInt(guarda.getItem(LS) ?? '', 10)
  return Number.isFinite(n) ? limitar(n) : FIXA.esquerdaPadrao
}
export const salvarEsquerda = (n: number) => guarda.setItem(LS, String(limitar(n)))

/** `folha`: o desenho em tamanho real (1 ponto por pixel), em fundo branco. */
export function buildFixaZpl(folha: HTMLCanvasElement, qtd: number, esquerda: number): string {
  return [
    `~SD${FIXA.escuridao}`,
    '^XA',
    '^MTT',
    '^PR2,2,2', // velocidade mínima
    '^MNW',
    `^PW${esquerda + FIXA.w}`,
    `^LL${FIXA.h}`,
    '^LH0,0',
    gfa(folha, esquerda),
    `^PQ${qtd},0,1,N`,
    '^XZ',
  ].join('\n')
}
