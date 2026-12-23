/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/troca.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { pageComing } from '../components/liquid-glass/page-changes'
import { refreshGlass } from '../components/liquid-glass/engine'
import { camada, raiz, vista } from './lugar'

/**
 * Troca de tela. O cartão tocado vira uma folha lisa, com as cores da tela nova, que cresce até tomar a janela. A tela
 * nova é montada atrás dela, com o vidro já no lugar, e aparece inteira quando a folha se desfaz. Ao voltar, a lista
 * aparece na hora e a folha encolhe até o cartão.
 *
 * Só a folha se mexe, e só com `transform` e `opacity`: a placa de vídeo anima sozinha, então o movimento começa no
 * toque e não para enquanto o app monta a tela. Não use a View Transitions API aqui: fotografar as telas atrasava o
 * começo em 0,3 s e deixava os textos das duas misturados.
 *
 * Enquanto a folha se desfaz, as peças da tela nova (título, abas, cartões) sobem uma depois da outra: ver `entrada`.
 */
export type Faixa = { cor: string; alto: number } | null
type Caixa = { x: number; y: number; w: number; h: number }

const CRESCE = 340
const ENCOLHE = 300
const SOME = 170
/** Sai rápido e assenta devagar. */
const CURVA = 'cubic-bezier(.2, .85, .2, 1)'

const visivel = (e: Element) => e.getClientRects().length > 0
/** A tela à mostra. (A lista continua montada, escondida, enquanto um projeto dela está aberto.) */
export const tela = () => [...raiz().querySelectorAll<HTMLElement>('main.screen')].find(visivel) ?? null
/** O cartão que abre esta tela, se estiver à vista. */
const cartao = (chave: string) =>
  [...raiz().querySelectorAll<HTMLElement>(`[data-abre="${CSS.escape(chave)}"]`)].find((e) => {
    const r = e.getBoundingClientRect()
    const v = vista()
    return r.width > 0 && r.bottom > v.y && r.top < v.y + v.h
  }) ?? null
const caixa = (e: Element): Caixa => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }
const raio = (e: Element) => parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0
/** A cor de fundo do cartão (dele ou da camada de fundo que ele tem dentro). */
const corDe = (e: Element) =>
  [e, ...e.querySelectorAll('[aria-hidden]')].map((x) => getComputedStyle(x).backgroundColor).find((c) => c && !/, 0\)$|^transparent$/.test(c)) ?? '#fff'

/** A mola das telas (--mola, em index.css). */
const MOLA = 'linear(0,.039,.133,.253,.379,.501,.612,.707,.786,.849,.898,.936,.963,.982,.995,1.004,1.008,1.01,1.011,1.01,1.008,1.006,1.004,1.002,1)'
/** As peças da tela, na ordem de leitura. Grades, grupos e o que tiver `data-pecas` contam peça por peça. */
function pecas(t: Element): Element[] {
  const abre = (e: Element): Element[] =>
    e.matches('[aria-hidden="true"]') ? [] : e.matches('.grid, .grupo, ul, [data-pecas]') ? [...e.children].flatMap(abre) : [e]
  const miolo = t.querySelector(':scope > section > .mx-auto') ?? t.querySelector(':scope > section')
  return miolo ? [...miolo.children].flatMap(abre) : []
}
/** As peças à vista sobem e aparecem, uma logo depois da outra. (Sem `scale`: o vidro delas mede o próprio tamanho enquanto isso.) */
export function entrada(t: Element | null = tela(), atraso = 0) {
  if (!t || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // Mede tudo antes e só depois anima: medir entre uma animação e outra refazia a disposição da página a cada peça.
  const vistas: Element[] = []
  const v = vista()
  for (const e of pecas(t)) {
    const r = e.getBoundingClientRect()
    if (!r.height || r.top > v.y + v.h || r.bottom < v.y) continue
    if (vistas.push(e) > 15) break
  }
  pageComing(t, atraso + 480 + vistas.length * 26)
  vistas.forEach((e, i) => {
    e.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, offset: .45 }, { opacity: 1, transform: 'none' }], { duration: 480, delay: atraso + i * 26, easing: MOLA, fill: 'backwards' })
  })
}

let folha: HTMLElement | null = null
let lisa: HTMLElement
let tinta: HTMLElement
function pega() {
  if (!folha) {
    folha = document.createElement('div')
    folha.className = 'folha'
    folha.setAttribute('aria-hidden', 'true')
    folha.setAttribute('data-glass-skip', '') // o vidro não a fotografa: ficaria com a cor dela
    lisa = folha.appendChild(document.createElement('i'))
    tinta = lisa.appendChild(document.createElement('b'))
  }
  // (só com ela na página o navegador lista as animações antigas)
  camada().append(folha)
  for (const a of folha.getAnimations({ subtree: true })) a.cancel()
}
const larga = () => { folha?.remove() }

/** Desenha a folha do tamanho da janela (ou da caixa da aba), com as cores da tela, e devolve o transform que a põe em cima do cartão. */
function veste(faixa: Faixa, c?: Caixa, r = 0) {
  const { x: X, y: Y, w: W, h: H } = vista()
  // a folha é maior que a janela na medida dos cantos: no fim eles ficam do lado de fora
  const x0 = c ? Math.max(0.02, (c.w - 2 * r) / W) : 1
  const y0 = c ? Math.max(0.02, (c.h - 2 * r) / H) : 1
  const rx = c ? r / x0 : 0
  const ry = c ? r / y0 : 0
  const topo = raiz().querySelector('header')?.offsetHeight ?? 0
  const papel = 'var(--color-paper)'
  Object.assign(lisa.style, {
    left: `${X - rx}px`, top: `${Y - ry}px`, width: `${W + 2 * rx}px`, height: `${H + 2 * ry}px`, borderRadius: `${rx}px / ${ry}px`,
    background: faixa ? `linear-gradient(${papel} ${ry + topo}px, ${faixa.cor} 0 ${ry + topo + faixa.alto}px, ${papel} 0)` : papel,
  })
  return c ? `translate(${c.x - X + rx}px, ${c.y - Y + ry}px) scale(${x0}, ${y0})` : 'none'
}

/** A folha como ela é no meio do caminho, para o aquecimento (lib/aquece.ts). */
export function folhaDeAmostra(faixa: Faixa) {
  pega()
  const t = veste(faixa, { x: 200, y: 180, w: 420, h: 160 }, 28)
  const f = folha!.cloneNode(true) as HTMLElement
  larga()
  const i = f.firstElementChild as HTMLElement
  Object.assign(i.style, { transform: t, opacity: '.7' })
  Object.assign((i.firstElementChild as HTMLElement).style, { background: '#fff', opacity: '.4' })
  return f
}

const quadro = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()))
const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
const some = (atraso = 0) => lisa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SOME, delay: atraso, easing: 'ease-out', fill: 'both' })

/** O logo escorrega quando o botão de voltar entra ou sai, em vez de pular. */
function escorrega(antes: number | undefined) {
  const logo = raiz().querySelector('header img')
  if (!logo || antes === undefined) return
  const d = antes - logo.getBoundingClientRect().left
  if (Math.abs(d) > 1) logo.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 280, easing: CURVA })
}

let vez = 0
let trocando = false

export async function trocaTela({ de, para, volta, encolhe, faixa, muda }: {
  /** Chaves das telas (o `data-abre` do cartão que abre cada uma). */
  de: string
  para: string
  volta: boolean
  /** Ao voltar: a tela de antes já foi vista, então o cartão dela deve estar no mesmo lugar. */
  encolhe: boolean
  /** A faixa colorida do topo da tela que abre (ao voltar, da que fecha). */
  faixa: Faixa
  /** Põe a tela nova na página, já na rolagem certa. */
  muda: () => void
}) {
  if (trocando) return // toque duplo: a primeira troca ainda nem entrou
  const troca = () => {
    const x = raiz().querySelector('header img')?.getBoundingClientRect().left
    muda()
    refreshGlass()
    escorrega(x)
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { larga(); return troca() }
  const minha = ++vez
  const fim = (a: Animation) => a.finished.then(() => { if (minha === vez) larga() }, () => {})
  const origem = volta ? null : cartao(para)

  if (origem) {
    pega()
    const inicio = veste(faixa, caixa(origem), raio(origem))
    tinta.style.background = corDe(origem)
    const comeco = performance.now()
    const cresce = lisa.animate([{ transform: inicio }, { transform: 'none' }], { duration: CRESCE, easing: CURVA, fill: 'both' })
    lisa.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 70, easing: 'ease-out', fill: 'both' })
    tinta.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, delay: 50, easing: 'ease-in-out', fill: 'both' })
    // a tela nova só começa a ser montada com a folha já andando na placa de vídeo
    trocando = true
    try {
      await cresce.ready
      await quadro()
      troca()
    } finally {
      trocando = false
    }
    // dois quadros: o primeiro desenha o vidro, o segundo já o mostra
    await quadro()
    await quadro()
    await espera(Math.max(0, 150 - (performance.now() - comeco)))
    if (minha !== vez) return
    entrada()
    fim(some())
    return
  }

  const velha = tela()
  const largura = innerWidth
  troca()
  const destino = volta && encolhe ? cartao(de) : null
  pega()
  if (!destino || !velha || largura !== innerWidth) {
    // sem cartão à vista: a folha só se desfaz por cima da tela nova
    veste(volta ? null : faixa)
    tinta.style.background = 'none'
    entrada()
    return fim(some())
  }
  const ate = veste(faixa, caixa(destino), raio(destino))
  tinta.style.background = corDe(destino)
  lisa.animate([{ transform: 'none' }, { transform: ate }], { duration: ENCOLHE, easing: CURVA, fill: 'both' })
  tinta.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, delay: 40, easing: 'ease-in-out', fill: 'both' })
  fim(some(ENCOLHE - SOME))
}
