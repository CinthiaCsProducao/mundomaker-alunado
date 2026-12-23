/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/components/liquid-glass/page-changes.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// O que muda na página atrás do vidro.
//
// A foto da página é a parte cara de um quadro de vidro (10 a 40 ms num notebook modesto). Ela era refeita a cada 120 ms
// enquanto qualquer coisa se mexesse, com a página parada ou não: quatro ou cinco peças, sete vezes por segundo, bem no
// meio das animações. Agora a página avisa quando muda, e só então uma foto fica velha.
//
// O que o próprio vidro escreve enquanto se move (o tamanho do botão, o lugar do desenho dele) não conta, e o que está em
// `data-glass-skip` também não: nunca sai na foto. Uma animação de WAAPI não avisa ninguém: quem a faz chama `pageChanged`.

import { observa, ouve, raiz, rolouTudo } from '../../lib/lugar'

/** A página, e a janela de vidro aberta sobre ela (GlassDialog): o que muda numa não envelhece as fotos da outra. */
const count = { page: 1, pane: 1 }
let watching = false

const PANE = '[data-glass-pane]'
/** A janela de vidro onde a peça está pousada. Um menu que nasce dentro dela pergunta pelo botão que o abre. */
export const paneOf = (glass: Element | null | undefined) => glass?.parentElement?.closest<HTMLElement>(PANE) ?? null

/** Atributos que não mudam a aparência de nada. */
const QUIET = /^(?:id|tabindex|title|aria-(?:activedescendant|controls|describedby|labelledby|label|expanded|haspopup|owns|live|busy)|data-glass.*)$/
/** Peças que o vidro move, estica e marca a cada quadro. */
const OWN = 'canvas, [data-glass-host], [data-glass-anchor], [data-glass-highlight], [data-glass-slide]'
/** O que nunca sai na foto, e o miolo de um botão de vidro (cada um deixa a si mesmo fora da dele). */
const SKIP = '[data-glass-skip], button[data-glass-host], button[data-glass-anchor]'

const unseen = (n: Node) =>
  n instanceof Element ? n.hasAttribute('data-glass-skip') || /^(?:style|script|link|meta)$/i.test(n.localName) : n.nodeType === Node.COMMENT_NODE

/** Onde a mudança aparece: na página, no miolo da janela, ou em foto nenhuma. */
function placeOf(el: Element): keyof typeof count | null {
  const skipped = el.closest(SKIP)
  return !skipped ? 'page' : skipped.matches(PANE) ? 'pane' : null
}

function matters(r: MutationRecord): keyof typeof count | null {
  const el = r.target instanceof Element ? r.target : r.target.parentElement
  if (!el) return 'page'
  if (r.type === 'attributes') {
    if (QUIET.test(r.attributeName ?? '') || el.matches(OWN)) return null
  } else if (r.type === 'childList') {
    let seen = false
    for (const n of r.addedNodes) if (!unseen(n)) seen = true
    for (const n of r.removedNodes) if (!unseen(n)) seen = true
    if (!seen) return null
  }
  return placeOf(el)
}

function watch() {
  watching = true
  observa((records) => {
    const seen = { page: false, pane: false }
    for (const r of records) {
      const place = matters(r)
      if (!place || seen[place]) continue
      seen[place] = true
      count[place]++
      if (seen.page && seen.pane) return
    }
  }, () => (raiz() === document.body ? document.documentElement : raiz()), { subtree: true, childList: true, attributes: true, characterData: true })
  // O que muda sem mexer na página: uma cor que desliza até outra (`:hover`), uma animação de CSS, uma caixa que rola, uma imagem que chega.
  // (A rolagem da própria página não conta: o vidro já sabe dela, pelo lugar dele.)
  const seen = (e: Event) => {
    const el = e.target
    if (!(el instanceof Element) || (e.type === 'scroll' && rolouTudo(el)) || !raiz().contains(el)) return
    if (el.matches(PANE)) {
      // A janela abre crescendo: as peças dela vêm juntas, com a foto que têm, e tiram outra quando ela para.
      if (e.type === 'transitionrun') pageComing(el, 700)
      else if (e.type === 'transitionend') count.pane++
      return
    }
    const place = el.matches(OWN) ? null : placeOf(el)
    if (place) count[place]++
  }
  for (const type of ['scroll', 'load', 'transitionrun', 'transitionend', 'transitioncancel', 'animationstart', 'animationend'])
    ouve(document, type as 'scroll', seen, { capture: true, passive: true })
  ouve(window, 'resize', pageChanged, { passive: true })
  if (document.fonts) ouve(document.fonts, 'loadingdone' as 'load', pageChanged)
}

/** Sobe quando muda o que está atrás de `of` (a página, se ninguém diz). Uma foto tirada com outro número está velha. */
export function pageChanges(of?: Element | null) {
  if (!watching && typeof document !== 'undefined') watch()
  return paneOf(of) ? count.pane : count.page
}

/** A página mudou de um jeito que ela mesma não avisa (o fim de uma animação de WAAPI, um desenho refeito num canvas). */
export function pageChanged() {
  count.page++
  count.pane++
}

/** Uma foto da qual não se sabe de mudança nenhuma vale por este tempo (ms), e então é refeita com tudo parado. */
export const KEEPS = 6000

/**
 * Uma tela entrando: as peças dela sobem juntas com o fundo, e a foto que cada uma tem já é a do lugar onde vai parar.
 * Refazer no caminho era uma foto por quadro. Até `ms` daqui a pouco, elas ficam com a que têm.
 */
const coming = { on: null as Element | null, until: 0 }
export function pageComing(on: Element, ms: number) {
  coming.on = on
  coming.until = performance.now() + ms
}
/** Até quando a tela nova ainda se mexe. */
export const comingUntil = () => coming.until
export const isComing = (el: Element) => coming.on !== null && performance.now() < coming.until && coming.on.contains(el)

/** Quando alguma mola do vidro andou pela última vez: foto velha se refaz com tudo parado. */
export const motion = { at: 0 }
