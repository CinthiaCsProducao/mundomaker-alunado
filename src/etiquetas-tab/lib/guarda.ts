/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/guarda.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// O que o app lembra. No site, é o localStorage. Na aba, quem guarda é o sistema que a recebe (src/aba/armazenamento.ts).
export type Guarda = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
let atual: Guarda | null = null
export const usaGuarda = (g: Guarda | null) => { atual = g }
export const guarda: Guarda = {
  getItem: (k) => (atual ?? localStorage).getItem(k),
  setItem: (k, v) => (atual ?? localStorage).setItem(k, v),
  removeItem: (k) => (atual ?? localStorage).removeItem(k),
}
