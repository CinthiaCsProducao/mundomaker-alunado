/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/lugar.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Onde o app mora. No site é a página inteira. Como aba de outro sistema (src/aba) é uma caixa: nada é escrito, ouvido ou
// desenhado fora dela, e tudo se desliga quando ela sai da tela.
type Lugar = { raiz: HTMLElement; rola: HTMLElement; portais: HTMLElement }
let lugar: Lugar | null = null

/** A caixa do app: o que o vidro fotografa e observa. */
export const raiz = (): HTMLElement => lugar?.raiz ?? document.body
/** Onde ficam as marcas que valem para o app todo (data-glass-tempo, data-sem-vidro). */
export const marcas = (): HTMLElement => lugar?.raiz ?? document.documentElement
/** Onde entram as camadas soltas (a folha das trocas de tela, a letra digitada): recortadas pela caixa. */
export const camada = (): HTMLElement => lugar?.rola ?? document.body
/** Onde abrem menus e janelas. (No site, quem decide é a biblioteca.) */
export const portais = (): HTMLElement | undefined => lugar?.portais
/** É a página do app que rolou, e não uma caixa dentro dela? */
export const rolouTudo = (alvo: EventTarget | null) => (lugar ? alvo === lugar.rola : !(alvo instanceof Element))
export const rolagem = () => (lugar ? { x: lugar.rola.scrollLeft, y: lugar.rola.scrollTop } : { x: window.scrollX, y: window.scrollY })
export const rolaPara = (top: number, behavior: ScrollBehavior = 'auto') => (lugar?.rola ?? window).scrollTo({ left: 0, top, behavior })
/** O pedaço da janela que o app ocupa. */
export function vista() {
  if (!lugar) return { x: 0, y: 0, w: innerWidth, h: innerHeight }
  const r = lugar.rola.getBoundingClientRect()
  return { x: r.left, y: r.top, w: lugar.rola.clientWidth, h: r.height }
}

/* ---------------- ligar e desligar ---------------- */
type Ligacao = { liga: () => () => void; desliga: (() => void) | null }
const ligacoes = new Set<Ligacao>()
let aberto = true
/** Algo que vale enquanto o app está na tela. `liga` devolve como desfazer, e roda de novo se o app voltar. */
export function enquantoAberto(liga: () => () => void) {
  ligacoes.add({ liga, desliga: aberto ? liga() : null })
}
/** addEventListener que some junto com o app. (Os tipos são os de `window`; `alvo` pode mudar quando o app volta.) */
export function ouve<K extends keyof WindowEventMap>(alvo: EventTarget | (() => EventTarget), tipo: K, f: (e: WindowEventMap[K]) => void, op?: AddEventListenerOptions | boolean) {
  enquantoAberto(() => {
    const a = typeof alvo === 'function' ? alvo() : alvo
    a.addEventListener(tipo, f as EventListener, op)
    return () => a.removeEventListener(tipo, f as EventListener, op)
  })
}
/** Observa mudanças na página do app. */
export function observa(f: MutationCallback, alvo: () => Node, op: MutationObserverInit) {
  enquantoAberto(() => {
    const o = new MutationObserver(f)
    o.observe(alvo(), op)
    return () => o.disconnect()
  })
}
/** A aba entrou na tela: o app passa a morar em `l`. */
export function entraNaCaixa(l: Lugar) {
  lugar = l
  aberto = true
  for (const x of ligacoes) x.desliga ??= x.liga()
}
/** A aba saiu: desliga tudo o que ouvia ou observava a página. */
export function saiDaCaixa() {
  for (const x of ligacoes) { x.desliga?.(); x.desliga = null }
  aberto = false
  lugar = null
}
/** Antes de a caixa existir, nada se liga na página de quem recebe a aba (só a aba chama, ao ser carregada). */
export function comecaFechado() {
  aberto = false
}
