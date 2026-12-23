/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/years.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Cores dos anos escolares, tiradas do quadro de projetos da Mundo Maker.
export const YEARS = [
  { key: 'G5', label: 'Ed. Infantil', color: '#00e68a', text: '#0f1a12' },
  { key: '1', label: '1º ano', color: '#a6dcc2', text: '#0f1a12' },
  { key: '2', label: '2º ano', color: '#74d7f0', text: '#0f1a12' },
  { key: '3', label: '3º ano', color: '#19c2f0', text: '#0f1a12' },
  { key: '4', label: '4º ano', color: '#1f7cf0', text: '#ffffff' },
  { key: '5', label: '5º ano', color: '#1b23c8', text: '#ffffff' },
  { key: '6', label: '6º ano', color: '#ffc000', text: '#0f1a12' },
  { key: '7', label: '7º ano', color: '#ff9a00', text: '#0f1a12' },
  { key: '8', label: '8º ano', color: '#ff5a3c', text: '#0f1a12' },
  { key: '9', label: '9º ano', color: '#ff1f1f', text: '#ffffff' },
  { key: 'EM', label: 'Ensino médio', color: '#8f5bd6', text: '#ffffff' },
  { key: 'X', label: 'Outros', color: '#b9c4b6', text: '#0f1a12' },
] as const

export type YearKey = (typeof YEARS)[number]['key']

export function yearOf(key?: string) {
  return YEARS.find((y) => y.key === key) ?? YEARS[YEARS.length - 1]
}

/**
 * Os primeiros cartões de uma lista por ano: o que cabe na tela. A tela abre com eles e o resto entra logo depois
 * (useLevas, em ui.tsx), sem segurar a abertura.
 */
export function primeiros<T, G extends { items: T[] }>(grupos: G[], cabem = 18): G[] {
  const lista: G[] = []
  for (const g of grupos) {
    if (cabem <= 0) break
    lista.push({ ...g, items: g.items.slice(0, cabem) })
    cabem -= g.items.length
  }
  return lista
}
