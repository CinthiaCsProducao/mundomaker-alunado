/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/celular.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useSyncExternalStore } from 'react'

// Celular: tela estreita. Nele o app é só para consultar e configurar: a impressão fica no
// computador ligado na ZT231 (a ponte roda nele).
const consulta = '(max-width: 767px)'
const assinar = (avisar: () => void) => {
  const m = matchMedia(consulta)
  m.addEventListener('change', avisar)
  return () => m.removeEventListener('change', avisar)
}

export function useCelular(): boolean {
  return useSyncExternalStore(assinar, () => matchMedia(consulta).matches, () => false)
}

