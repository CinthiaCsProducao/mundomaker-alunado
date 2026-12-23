/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/digitacao.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { camada, ouve, raiz } from './lugar'

// Cada letra digitada entra com uma mola. Enquanto ela se mexe, uma cópia do texto aparece por cima do
// campo (o texto do campo fica transparente); parou de digitar, volta o campo normal. O valor nunca é tocado.
// Só vale para letra acrescentada no fim de um texto que cabe inteiro no campo; no resto, o campo age como sempre.
const TIPOS = /^(text|email|search|tel|url|)$/
type Vez = { campo: HTMLInputElement; capa: HTMLDivElement; cor: string; caret: string; valor: string; fim: number }
let vez: Vez | null = null

function encerra() {
  if (!vez) return
  clearTimeout(vez.fim)
  vez.campo.style.color = vez.cor
  vez.campo.style.caretColor = vez.caret
  vez.capa.remove()
  vez = null
}

function comeca(campo: HTMLInputElement, antes: string): Vez | null {
  const e = getComputedStyle(campo)
  if (e.textAlign === 'center' || e.textAlign === 'right' || e.textAlign === 'end') return null
  const r = campo.getBoundingClientRect()
  const n = (v: string) => parseFloat(v) || 0
  const capa = document.createElement('div')
  capa.className = 'digita'
  capa.setAttribute('aria-hidden', 'true')
  capa.setAttribute('data-glass-skip', '')
  const pl = n(e.paddingLeft) + n(e.borderLeftWidth), pr = n(e.paddingRight) + n(e.borderRightWidth)
  Object.assign(capa.style, {
    left: `${r.left + pl}px`, top: `${r.top}px`, width: `${r.width - pl - pr}px`, height: `${r.height}px`,
    font: e.font, letterSpacing: e.letterSpacing, color: e.color, fontKerning: e.fontKerning, fontVariationSettings: e.fontVariationSettings,
  })
  const texto = document.createElement('span')
  texto.textContent = antes
  capa.append(texto)
  camada().append(capa)
  const v: Vez = { campo, capa, cor: campo.style.color, caret: campo.style.caretColor, valor: antes, fim: 0 }
  campo.style.caretColor = e.caretColor === 'auto' ? e.color : e.caretColor
  campo.style.color = 'transparent'
  return v
}

let ligada = false
export function animarDigitacao() {
  if (ligada || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  ligada = true
  ouve(document, 'input', (ev) => {
    const campo = ev.target
    const e = ev as InputEvent
    if (!(campo instanceof HTMLInputElement) || !TIPOS.test(campo.type) || !raiz().contains(campo)) return
    const v = campo.value, letra = e.data ?? ''
    const serve = e.inputType === 'insertText' && !e.isComposing && letra.length === 1 && v.endsWith(letra) && campo.scrollWidth <= campo.clientWidth + 1
    if (!serve || (vez && (vez.campo !== campo || vez.valor + letra !== v))) encerra()
    if (!serve) return
    vez ??= comeca(campo, v.slice(0, -1))
    if (!vez) return
    vez.valor = v
    const b = document.createElement('b')
    b.textContent = letra
    vez.capa.append(b)
    clearTimeout(vez.fim)
    vez.fim = window.setTimeout(encerra, 380)
  }, true)
  for (const t of ['focusout', 'scroll', 'pointerdown', 'keydown', 'resize'] as const)
    ouve(window, t, (ev) => { if (t !== 'keydown' || (ev as KeyboardEvent).key.length > 1) encerra() }, true)
}
