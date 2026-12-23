/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/aquece.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { camada, raiz } from './lugar'
import { folhaDeAmostra, tela } from './troca'

/**
 * Aquecimento da placa de vídeo, atrás da tela de carregar.
 *
 * Depois de abrir o navegador, a primeira vez que cada tipo de desenho é pintado (uma sombra, um degradê, um cartão de cantos
 * redondos no meio do salto) faz a placa parar de 50 a 220 ms para se preparar. Abrir Projetos juntava 22 dessas paradas: a
 * animação mostrava 12 quadros e perdia 72. Aqui a lista de Projetos, que já está montada e escondida, é copiada para um palco
 * e pintada antes de a tela aparecer, com a folha que abre as telas e um quadro de amostras do resto. Num F5 a placa já está
 * pronta, e o palco some em dois ou três quadros.
 *
 * Não é o antigo "ensaio", que rodava depois de carregar e fazia o vidro entrar em pedaços: aqui nada do app espera nem muda.
 */
const quadro = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()))
/** As listas são montadas em segundo plano (<Activity>, em App.tsx), logo depois da primeira tela. */
const ESPERA = 500
/** O máximo que se espera a placa em cada parte. */
const PARTE = 900

const traco = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M7 14h10v7H7z"/></svg>'
const cartao = (dentro: string, jeito = '') => `<div class="am-cartao" style="${jeito}">${dentro}</div>`
const camadas = (jeito = '') => `<i class="am-faixa"></i><div class="am-miolo" style="${jeito}">Texto<b class="am-folha"></b></div>`
/** O que o app pinta e a lista de Projetos não tem: cada peça aqui é um desenho que a placa precisa preparar. */
const AMOSTRAS = `
${cartao(camadas())}
${cartao(camadas('transform:rotate(-1.2deg) scale(1.01)'), 'translate:0 -2.5px;scale:.985;opacity:.8')}
${cartao(`<i class="faixa-atencao" style="inset:0"></i><b class="am-botao">Texto ${traco}</b>`)}
<i class="faixa-atencao am-solta" style="left:700px"></i>
<i class="am-solta" style="background:#39df18;opacity:.6"></i>
<i class="am-solta am-sombra" style="left:900px"></i><i class="am-solta am-bola" style="left:1000px;top:420px"></i><i class="am-solta" style="left:1100px"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M4 6l10 2-3 9z"/></svg></i>
<div class="am-pagina"><b class="am-muda am-peca">Texto</b><span class="am-muda am-peca" style="left:180px">${traco}</span><b class="am-muda am-peca am-dentro" style="left:300px">Aa</b>
<div class="am-cartao" style="left:420px;top:0"><b class="am-muda am-peca" style="left:-8px;top:-8px">Texto</b><span class="am-muda" style="left:110px;top:60px">${traco}</span><b class="am-muda am-peca am-dentro" style="left:20px;top:80px">Aa</b></div></div>
<canvas width="512" height="256" style="left:0;top:0;width:64px"></canvas><canvas width="512" height="256" style="left:70px;top:0;width:64px"></canvas>`

/** O que o vidro pinta na foto que tira da página (dom-snapshot.ts). `tudo`: com traços e recortes, que a placa trata à parte. */
function fotografa(tela: HTMLCanvasElement, figura: CanvasImageSource | null, tudo: boolean, limpa: boolean) {
  const c = tela.getContext('2d')
  if (!c) return
  const listras = c.createLinearGradient(0, 0, 512, 0)
  for (let i = 0; i <= 12; i++) listras.addColorStop(i / 12, i % 2 ? '#a6dcc2' : '#1f7cf0')
  const redondo = (x: number, y: number, w: number, h: number, cor: string | CanvasGradient) => { c.fillStyle = cor; c.beginPath(); c.roundRect(x, y, w, h, Math.min(w, h) / 2); c.fill() }
  // (na segunda vez a tela não é limpa: pintar por cima do que já existe é outro preparo)
  c.fillStyle = '#f3f6f1'
  c.fillRect(0, 0, limpa ? 512 : 256, 256)
  c.fillStyle = listras
  c.fillRect(0, 0, 512, 8)
  redondo(10, 20, 200, 40, '#fff')
  redondo(10, 70, 200, 6, listras)
  c.fillStyle = '#0f1a12'
  c.font = '600 18px "Outfit Variable", sans-serif'
  c.fillText('Etiquetas', 24, 46)
  if (figura) { c.drawImage(figura, 230, 20, 120, 24); c.drawImage(figura, 230.4, 60.3, 121.5, 24.6) }
  if (!tudo) return
  c.save()
  c.beginPath()
  c.roundRect(10, 100, 200, 60, 20)
  c.clip()
  redondo(0, 90, 120, 50, '#39df18')
  if (figura) c.drawImage(figura, 90, 110, 120, 24)
  c.restore()
  c.save()
  c.beginPath()
  c.moveTo(300, 100); c.lineTo(400, 120); c.lineTo(320, 160); c.lineTo(360, 90)
  c.clip()
  c.fillRect(290, 90, 120, 80)
  c.restore()
  c.lineWidth = 2
  c.lineCap = c.lineJoin = 'round'
  c.stroke(new Path2D('M430 110l30 0l-12 24M480 120a14 14 0 1 0 .1 0'))
  c.fill(new Path2D('M430 180l30 4l-12 24z'))
}

/** Resolve quando a placa terminou de pôr `e` na tela. */
function naTela(e: HTMLElement, nome: string) {
  return new Promise<void>((ok) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes('element')) return void quadro().then(quadro).then(quadro).then(ok)
    const o = new PerformanceObserver((l) => { if (l.getEntries().some((x) => (x as PerformanceEntry & { identifier?: string }).identifier === nome)) fim() })
    const fim = () => { o.disconnect(); clearTimeout(t); ok() }
    const t = setTimeout(fim, PARTE)
    e.setAttribute('elementtiming', nome)
    o.observe({ type: 'element' })
  })
}
const sinal = (palco: HTMLElement, nome: string) => {
  const p = document.createElement('p')
  p.textContent = nome
  p.className = 'am-sinal'
  const pronto = naTela(p, nome)
  palco.append(p)
  return pronto
}

/** Até quando a placa continua pronta: num F5 (ou de volta ao site há pouco, na mesma aba) não há o que aquecer. */
const VALE = 30 * 60e3
const MARCA = 'etiquetas:aquecida-em'
const quente = () => { try { return Date.now() - Number(sessionStorage.getItem(MARCA)) < VALE } catch { return false } }
const marca = () => { try { sessionStorage.setItem(MARCA, String(Date.now())) } catch { /* sem armazenamento: aquece de novo */ } }

let palco: HTMLElement | null = null
let acabou = false
/** A tela de carregar vai sair: o palco some antes dela, terminado ou não. */
export function paraDeAquecer() {
  acabou = true
  palco?.remove()
  palco = null
}

/** A aba voltou para a tela: pode aquecer de novo. */
export const podeAquecer = () => { acabou = false }

export async function aquece() {
  if (quente()) return marca()
  const desde = performance.now()
  while (raiz().querySelectorAll('main.screen').length < 2 && performance.now() - desde < ESPERA) await quadro()
  if (acabou) return
  palco = document.createElement('div')
  palco.setAttribute('aria-hidden', 'true')
  palco.setAttribute('data-glass-skip', '') // o vidro do app não fotografa o palco
  palco.inert = true
  palco.className = 'palco aquecendo'
  const largo = innerWidth >= 768
  // só a lista: a tela que está à mostra já é pintada de qualquer jeito
  const lista = [...raiz().querySelectorAll<HTMLElement>('main.screen')].find((m) => m !== tela())
  if (lista) {
    const copia = lista.cloneNode(true) as HTMLElement
    copia.style.removeProperty('display')
    // (sem nome nem id: um grupo de opções copiado mexeria no de verdade)
    for (const e of copia.querySelectorAll('[id], [name], [data-abre]')) for (const a of ['id', 'name', 'data-abre']) e.removeAttribute(a)
    palco.append(copia)
  }
  const amostras = document.createElement('div')
  amostras.className = 'amostras'
  amostras.innerHTML = AMOSTRAS
  palco.append(amostras, folhaDeAmostra({ cor: 'var(--color-maker)', alto: largo ? 340 : 300 }))
  const telas = [...amostras.querySelectorAll('canvas')]
  const logo = raiz().querySelector<HTMLImageElement>('header img')
  const figura = logo?.complete && logo.naturalWidth ? logo : null
  const fotos = (limpa: boolean) => telas.forEach((t, i) => fotografa(t, figura, i === 0, limpa))
  fotos(true)
  try {
    const pintou = sinal(palco, 'palco')
    camada().append(palco)
    await pintou
    if (!palco) return
    // e a segunda pintura: só um pedaço de uma camada que já existe
    const repintou = sinal(palco, 'palco2')
    for (const e of amostras.querySelectorAll('.am-muda')) e.classList.add('am-mudou')
    fotos(false)
    await repintou
    if (palco) marca()
  } finally {
    palco?.remove()
    palco = null
  }
}
