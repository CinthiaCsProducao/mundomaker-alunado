/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/components/liquid-glass/engine-ready.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useEffect, useLayoutEffect, useState } from 'react'
import { getGlassEngine, prepareGlassEngine } from './engine'

/**
 * true quando o motor do vidro está pronto. Quem desenha vidro usa isto como dependência do efeito: quando o motor fica
 * pronto, o efeito roda de novo e o vidro entra, sem recriar a tela (o que apagaria o que já foi digitado).
 *
 * Quase sempre ele já está pronto quando a tela de carregar sai (main.tsx). Só na primeira visita, em placas lentas, a
 * tela abre antes: aí todas as peças trocam juntas, num quadro só.
 */
export function useGlassEngineReady(): boolean {
  const [pronto, setPronto] = useState(() => !!getGlassEngine())
  // tela montada escondida antes de o motor ficar pronto: ao aparecer, já entra com o vidro
  useLayoutEffect(() => { if (!pronto && getGlassEngine()) setPronto(true) }, [pronto])
  useEffect(() => {
    if (pronto) return
    let vivo = true
    void prepareGlassEngine().then((e) => { if (vivo && e) setPronto(true) })
    return () => { vivo = false }
  }, [pronto])
  return pronto
}
