/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/zpl.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import qrcode from 'qrcode-generator'
// Geração do ZPL da etiqueta de Encontro (40x25 mm, 2 colunas, Zebra ZT231 203 dpi).
// Textos e logo são desenhados como imagem (^GFA), como no molde original do ZebraDesigner.
import { LOGO } from './arquivos'
import { LOGO_GFA } from './logo-gfa'
import { CORES_ETIQUETA, type CorEtiqueta } from './store'
import { yearOf } from './years'

export const LABEL = {
  colunas: 2, // etiquetas lado a lado no rolo
  larguraTotal: 831, // ^PW (q831 do .prn)
  altura: 200, // ^LL (25 mm)
  larguraEtiqueta: 320, // 40 mm
  passoColunas: 344, // início da coluna 1 até a coluna 2
  baselinePT: 42, // aumente para descer o texto
  baselineEN: 76,
  baselineEncontro: 114,
  tamanhoNome: 22,
  tamanhoEncontro: 28,
  reforcoTraco: 0.6, // 0 = sem reforço; 1 = letras mais pretas
  logoX: 88,
  logoY: 134,
}
/**
 * Etiqueta MakerLab Class, 50x25 mm, duas lado a lado no rolo, 3 mm entre elas como no rolo de 40x25
 * (molde "Etiqueta MakerLab Class (50x25mm)").
 * Linha 1 maior: "6º ano - Anime-se"; linha 2: a caixa ("Caixa de Insumos"); linha 3: o que vai dentro ("Desafio 1"); logo embaixo.
 */
export const CLASS = { colunas: 2, larguraEtiqueta: 400, passoColunas: 424, logoX: 128, logoY: 130, baseline1: 48, tamanho1: 38, baseline2: 78, baseline3: 114, tamanho23: 28 }
/** Medidas da etiqueta de cada tipo, em pontos (203 dpi = 8 por mm). */
function medidas(spec: Spec) {
  return spec.kind === 'class' ? CLASS : { colunas: LABEL.colunas, larguraEtiqueta: LABEL.larguraEtiqueta, passoColunas: LABEL.passoColunas, logoX: LABEL.logoX, logoY: LABEL.logoY }
}
export const PRINT = { velocidade: 2, escuridao: 20 } // 2 = mínima da ZT231
const FONT_FAMILY = '"Arial Narrow", Arial, sans-serif'

export type LabelProject = { pt: string; en: string; ano?: string; cor?: CorEtiqueta; escuridao?: number }

/** O que a etiqueta mostra: encontro de um projeto, etiqueta de caixa do Class, ou o texto fixo do pó de gesso. */
export type Spec =
  | { kind: 'encontro'; project: LabelProject; encontro: string }
  | { kind: 'class'; project: LabelProject; caixa: string; item: string }
  | { kind: 'gesso' }
/** Linha 1 da etiqueta Class: "6º ano - Anime-se". */
// Class: "6º ano - Anime-se" (as etiquetas de encontro não levam série).
export const tituloClass = (p: LabelProject) => [p.ano ? yearOf(p.ano).label : '', p.pt.trim()].filter(Boolean).join(' - ')
export const GESSO = { texto: 'Pó de Gesso - 1kg', tamanho: 38, baseline: 84, logoY: 112, logoW: 156 }

let logoCache: HTMLCanvasElement | null = null
function logoCanvas(): HTMLCanvasElement {
  if (logoCache) return logoCache
  const [, , wb, hex] = LOGO_GFA.split(',')
  const bpr = parseInt(wb, 10)
  const nBytes = hex.length / 2
  const w = bpr * 8
  const h = nBytes / bpr
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  // (na memória, como os desenhos que o usam: um logo na placa de vídeo levava a etiqueta inteira para lá, e ler de volta travava 0,1 s)
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  const img = ctx.createImageData(w, h)
  for (let i = 0; i < nBytes; i++) {
    const byte = parseInt(hex.substr(i * 2, 2), 16)
    for (let k = 0; k < 8; k++) {
      const x = (i % bpr) * 8 + k
      const y = Math.floor(i / bpr)
      const o = (y * w + x) * 4
      const v = (byte >> (7 - k)) & 1 ? 0 : 255
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  logoCache = cv
  return cv
}

function drawFit(ctx: CanvasRenderingContext2D, text: string, cx: number, baseline: number, weight: string, size: number, maxW: number) {
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`
  const w = ctx.measureText(text).width
  if (w > maxW) ctx.font = `${weight} ${Math.max(10, Math.floor((size * maxW) / w))}px ${FONT_FAMILY}`
  ctx.fillText(text, cx, baseline)
  if (LABEL.reforcoTraco > 0) ctx.strokeText(text, cx, baseline)
}

// logo original, só para a prévia na tela (a impressora usa o bitmap LOGO_GFA)
const logoHd = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: LOGO }) : null
/** Resolve quando o logo da prévia carregou (ou falhou). */
export const logoReady: Promise<void> = new Promise((r) => {
  if (!logoHd || logoHd.complete) return r()
  logoHd.onload = logoHd.onerror = () => r()
})

/** A letra do site (Outfit), parente da do logo. A Intro Parcial usa ela; as outras etiquetas seguem a letra dos moldes. */
export const LETRA = '"Outfit Variable", "Outfit", Arial, sans-serif'
let letraOk = false
/** Resolve quando a letra do site chegou (ou falhou): só então o texto sai com ela. */
export const letraReady = (texto = 'Aé'): Promise<void> =>
  typeof document === 'undefined' ? Promise.resolve() : document.fonts.load(`800 20px ${LETRA}`, texto).then(() => { letraOk = true }, () => {})

/** Logo com 144 pontos de largura: o original na prévia, o bitmap feito para a impressora na impressão. */
export function poeLogo(ctx: CanvasRenderingContext2D, x: number, y: number, previa: boolean) {
  if (previa && logoHd?.complete && logoHd.naturalWidth > 0) ctx.drawImage(logoHd, x, y, 144, (144 * logoHd.naturalHeight) / logoHd.naturalWidth)
  else ctx.drawImage(logoCanvas(), x, y)
}

/* ---------------- prévias ----------------
 * A prévia é o próprio desenho da etiqueta, que o componente Previa (ui.tsx) copia para a tela.
 * `px`: largura em pixels que ela vai ocupar; o desenho sai num múltiplo inteiro dos pontos da impressora (203 dpi). */
/** Largura ÷ altura de cada etiqueta: a prévia já ocupa o lugar certo antes de ser desenhada. */
export const RAZAO = { encontro: 320 / 200, class: 400 / 200, fixa: 800 / 560, romaneio: 1200 / 800 }
export const vezes = (w: number, px: number) => Math.max(1, Math.min(4, Math.ceil(px / w)))
const feitas = new Map<string, HTMLCanvasElement>()
/** Guarda os últimos desenhos: voltar para uma tela não redesenha nada. */
export function guardada(chave: string, w: number, px: number, desenha: (k: number) => HTMLCanvasElement): HTMLCanvasElement {
  const k = vezes(w, px)
  const c = `${chave}|${k}|${logoHd?.complete ? 1 : 0}${letraOk ? 1 : 0}`
  const tem = feitas.get(c)
  if (tem) return tem
  if (feitas.size >= 40) feitas.delete(feitas.keys().next().value!)
  const cv = desenha(k)
  feitas.set(c, cv)
  return cv
}
export const previewLabel = (project: LabelProject, encontro: string, px: number) =>
  guardada(`e|${project.pt}|${project.en}|${encontro}`, LABEL.larguraEtiqueta, px, (k) => drawRow({ kind: 'encontro', project, encontro }, 1, k, '#fff', true))
/** Prévia da etiqueta Class, no papel colorido (só a prévia: a impressora imprime o preto). */
export function previewClass(project: LabelProject, caixa: string, item: string, px: number) {
  const fundo = project.cor ? CORES_ETIQUETA[project.cor]?.hex : undefined
  return guardada(`c|${project.pt}|${project.ano}|${fundo}|${caixa}|${item}`, CLASS.larguraEtiqueta, px, (k) => drawRow({ kind: 'class', project, caixa, item }, 1, k, fundo, true))
}
export const previewGesso = (px: number) => guardada('g', LABEL.larguraEtiqueta, px, (k) => drawRow({ kind: 'gesso' }, 1, k, '#fff', true))
export const previewSuporte = (px: number) => guardada('s', FIXA.w, px, (k) => drawSuporte(k))
export const previewPesado = (px: number) => guardada('p', FIXA.w, px, (k) => drawPesado(k, VERMELHO_PESADO))

/** `fundo`: cor do papel, só na prévia; para a impressora o fundo é sempre branco (só o preto é impresso).
 *  `previa`: usa o logo original em vez do bitmap da impressora. */
function drawRow(spec: Spec, cols: number, k = 1, fundo = '#fff', previa = false): HTMLCanvasElement {
  const m = medidas(spec)
  const width = Math.ceil(((cols - 1) * m.passoColunas + m.larguraEtiqueta) / 8) * 8
  const cv = document.createElement('canvas')
  cv.width = width * k
  cv.height = LABEL.altura * k
  // Desenho na memória (não na placa de vídeo): virar imagem não espera o vidro compilar.
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.scale(k, k)
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, width, LABEL.altura)
  ctx.fillStyle = '#000'
  ctx.strokeStyle = '#000'
  ctx.lineWidth = LABEL.reforcoTraco
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const maxW = m.larguraEtiqueta - 20
  for (let c = 0; c < cols; c++) {
    const x0 = c * m.passoColunas
    const cx = x0 + m.larguraEtiqueta / 2
    const hd = previa && logoHd?.complete && logoHd.naturalWidth > 0
    if (spec.kind === 'gesso') {
      drawFit(ctx, GESSO.texto, cx, GESSO.baseline, 'bold', GESSO.tamanho, maxW)
      if (hd) ctx.drawImage(logoHd!, cx - GESSO.logoW / 2, GESSO.logoY, GESSO.logoW, (GESSO.logoW * logoHd!.naturalHeight) / logoHd!.naturalWidth)
      else ctx.drawImage(logoCanvas(), x0 + LABEL.logoX, LABEL.logoY)
      continue
    }
    if (spec.kind === 'class') {
      // título com mais folga nas bordas: nomes longos (Cidade em Movimento) encolhem um pouco mais
      drawFit(ctx, tituloClass(spec.project), cx, CLASS.baseline1, 'bold', CLASS.tamanho1, maxW - 28)
      drawFit(ctx, spec.caixa.trim(), cx, CLASS.baseline2, 'bold', CLASS.tamanho23, maxW)
      if (spec.item.trim()) drawFit(ctx, spec.item.trim(), cx, CLASS.baseline3, 'bold', CLASS.tamanho23, maxW)
    } else {
      const { project, encontro } = spec
      drawFit(ctx, project.pt.trim(), cx, LABEL.baselinePT, 'bold', LABEL.tamanhoNome, maxW)
      drawFit(ctx, project.en.trim(), cx, LABEL.baselineEN, 'bold', LABEL.tamanhoNome, maxW)
      drawFit(ctx, `Encontro ${encontro} / Session ${encontro}`, cx, LABEL.baselineEncontro, 'bold', LABEL.tamanhoEncontro, maxW)
    }
    poeLogo(ctx, x0 + m.logoX, m.logoY, previa)
  }
  return cv
}

/** Desenha uma linha do rolo (1 ou 2 etiquetas) e devolve o comando ^GFA. */
function rowGfa(spec: Spec, cols: number): string {
  const cv = drawRow(spec, cols)
  const width = cv.width
  const d = cv.getContext('2d')!.getImageData(0, 0, width, LABEL.altura).data
  const bpr = width / 8
  const parts: string[] = []
  for (let y = 0; y < LABEL.altura; y++) {
    for (let bx = 0; bx < bpr; bx++) {
      let b = 0
      for (let k = 0; k < 8; k++) {
        const i = (y * width + bx * 8 + k) * 4
        if (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < 140) b |= 1 << (7 - k)
      }
      parts.push((b < 16 ? '0' : '') + b.toString(16))
    }
  }
  const total = bpr * LABEL.altura
  return `^FO0,0^GFA,${total},${total},${bpr},${parts.join('').toUpperCase()}^FS`
}

function jobZpl(colunas: number, spec: Spec, qtd: number): string {
  return [
    '^XA',
    '^MTT', // transferência térmica
    `^PR${PRINT.velocidade},${PRINT.velocidade},${PRINT.velocidade}`, // velocidade mínima
    '^MNY', // etiqueta com gap
    `^PW${LABEL.larguraTotal}`,
    `^LL${LABEL.altura}`,
    '^LH0,0',
    rowGfa(spec, colunas),
    `^PQ${qtd},0,1,N`, // quantidade (linhas do rolo)
    '^XZ',
  ].join('\n')
}

export const escuridaoDe = (p?: { escuridao?: number }) => Math.min(30, Math.max(0, Math.round(p?.escuridao ?? PRINT.escuridao)))

/** ZPL de uma etiqueta qualquer: `qtd` etiquetas, 2 por linha do rolo. */
function buildZpl(spec: Spec, qtd: number): string {
  // escuridão 20; alguns projetos pedem outra (Cidade em Movimento: 21). Vai em todo trabalho, então os outros voltam para 20.
  const parts = [`~SD${escuridaoDe('project' in spec ? spec.project : undefined)}`]
  const colunas = medidas(spec).colunas
  const pares = Math.floor(qtd / colunas)
  const resto = qtd % colunas
  if (pares > 0) parts.push(jobZpl(colunas, spec, pares))
  if (resto > 0) parts.push(jobZpl(resto, spec, 1))
  return parts.join('\n')
}
export const buildEncontroZpl = (project: LabelProject, encontro: string, qtd: number) => buildZpl({ kind: 'encontro', project, encontro }, qtd)
export const buildGessoZpl = (qtd: number) => buildZpl({ kind: 'gesso' }, qtd)
export const buildClassZpl = (project: LabelProject, caixa: string, item: string, qtd: number) => buildZpl({ kind: 'class', project, caixa, item }, qtd)

/* ---------------- Etiquetas fixas de 100 x 70 mm ----------------
 * O texto não muda, só a quantidade. O papel começa na borda esquerda do cabeçote, como no QR da caixa de 10 cm;
 * o ajuste de posição fica guardado neste computador e vale para as duas (é o mesmo tamanho de rolo). */
export const FIXA = { w: 800, h: 560, escuridao: 25, esquerdaPadrao: 0, esquerdaMax: 40 }
/** Nome na etiqueta: sempre "Colégio ...", sem repetir se já foi digitado. */
export const nomeColegio = (escola: string) => {
  const e = escola.trim().replace(/^col[eé]gio\s+/i, '')
  return e ? `Colégio ${e}` : 'Colégio'
}
/** Folha em branco de 100 x 70 mm. `fundo`: cor do papel, só na prévia (a impressora imprime só o preto). */
function folhaFixa(k: number, fundo = '#fff') {
  const cv = document.createElement('canvas')
  cv.width = FIXA.w * k
  cv.height = FIXA.h * k
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.scale(k, k)
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, FIXA.w, FIXA.h)
  ctx.fillStyle = '#000'
  ctx.strokeStyle = '#000'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const fit = (t: string, y: number, size: number, maxW: number, fonte: string) => {
    ctx.font = fonte.replace('$', String(size))
    const lw = ctx.measureText(t).width
    if (lw > maxW) ctx.font = fonte.replace('$', String(Math.max(18, Math.floor((size * maxW) / lw))))
    ctx.fillText(t, FIXA.w / 2, y)
  }
  /** Logo com o centro no meio da etiqueta e o topo em `y`. */
  const logo = (y: number, lw: number) => {
    const hd = logoHd?.complete && logoHd.naturalWidth > 0
    const src = hd ? logoHd! : logoCanvas()
    const [sw, sh] = hd ? [logoHd!.naturalWidth, logoHd!.naturalHeight] : [(src as HTMLCanvasElement).width, (src as HTMLCanvasElement).height]
    ctx.drawImage(src, (FIXA.w - lw) / 2, y, lw, (lw * sh) / sw)
  }
  return { cv, ctx, fit, logo }
}

/** Suporte de cola quente: etiqueta criada no app (não havia molde). Moldura, nome, uma linha e o logo. */
export function drawSuporte(k = 1): HTMLCanvasElement {
  const { w, h } = FIXA
  const { cv, ctx, fit, logo } = folhaFixa(k)
  const F = 'bold $px "Arial", "Helvetica", sans-serif'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.roundRect(14, 14, w - 28, h - 28, 48)
  ctx.stroke()
  fit('Suporte de', 150, 104, w - 140, F)
  fit('cola quente', 262, 104, w - 140, F)
  ctx.fillRect(70, 306, w - 140, 7) // traço embaixo do nome
  logo(381, 320)
  return cv
}

/** Papel da caixa pesada: rolo vermelho. */
export const VERMELHO_PESADO = '#ee3a2f'
/** Caixa pesada: medidas do molde "cx-pesado-10x7", abertas no ZebraDesigner (8 pontos por mm).
 *  A imagem de cima do molde perdeu o arquivo; o espaço dela é o do logo do app (368 x 137 pontos). */
export function drawPesado(k = 1, fundo?: string): HTMLCanvasElement {
  const { cv, ctx, fit, logo } = folhaFixa(k, fundo)
  const F = '900 $px "Arial Black", "Arial", sans-serif'
  logo(34, 368)
  ctx.fillRect(30, 203, 740, 8)
  fit('PESADO', 357, 156, 740, F)
  ctx.fillRect(30, 385, 740, 8)
  fit('ATENÇÃO', 477, 70, 740, F)
  fit('NÃO COLOCAR ESTA CAIXA EM CIMA DAS DEMAIS', 519, 28, 740, F)
  return cv
}

/* ---------------- Romaneio: caixa coletiva, 150 x 100 mm ---------------- */
export const ROMANEIO = { w: 1200, h: 800, escuridao: 25, esquerdaMax: 32 }
export type EtiquetaRomaneio = { escola: string; volumes: number; link: string; n: number }
/** "Colégio ...", menos quando o nome já começa com "Escola". */
export const nomeRomaneio = (t: string) => (/^escola\s/i.test(t.trim()) ? t.trim() : nomeColegio(t))
const matriz = (link: string) => {
  const qr = qrcode(0, 'M')
  qr.addData(link)
  qr.make()
  return qr
}
/** Só o QR, com a margem branca de que a câmera precisa: para conferir na tela antes de imprimir. */
export function drawQr(link: string, px: number): HTMLCanvasElement {
  const qr = matriz(link)
  const c = qr.getModuleCount()
  const mod = Math.max(1, Math.floor(px / (c + 8)))
  const cv = document.createElement('canvas')
  cv.width = cv.height = Math.max(px, mod * (c + 8))
  const x0 = Math.floor((cv.width - mod * c) / 2)
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, cv.width, cv.height)
  ctx.fillStyle = '#000'
  for (let r = 0; r < c; r++) for (let k = 0; k < c; k++) if (qr.isDark(r, k)) ctx.fillRect(x0 + k * mod, x0 + r * mod, mod, mod)
  return cv
}
/** Mesmo arranjo do molde caixa_coletiva_150x100: logo em cima, escola com traço, QR à esquerda e volume à direita. Mais nada. */
export function drawRomaneio(e: EtiquetaRomaneio): HTMLCanvasElement {
  const { w, h } = ROMANEIO
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#000'
  ctx.textAlign = 'center'
  const fit = (t: string, x: number, y: number, size: number, maxW: number) => {
    ctx.font = `bold ${size}px "Arial", "Helvetica", sans-serif`
    const lw = ctx.measureText(t).width
    if (lw > maxW) ctx.font = `bold ${Math.max(20, Math.floor((size * maxW) / lw))}px "Arial", "Helvetica", sans-serif`
    ctx.fillText(t, x, y)
  }
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.roundRect(20, 20, w - 40, h - 40, 50)
  ctx.stroke()
  const hd = logoHd?.complete && logoHd.naturalWidth > 0
  const src = hd ? logoHd! : logoCanvas()
  const sw = hd ? logoHd!.naturalWidth : (src as HTMLCanvasElement).width
  const sh = hd ? logoHd!.naturalHeight : (src as HTMLCanvasElement).height
  ctx.drawImage(src, 64, 52, (110 * sw) / sh, 110)
  fit(nomeRomaneio(e.escola), w / 2, 256, 84, w - 140)
  ctx.fillRect(70, 288, w - 140, 7)
  // QR à esquerda (módulos inteiros, para sair nítido)
  const qr = matriz(e.link)
  const c = qr.getModuleCount()
  const mod = Math.floor(410 / c)
  const x0 = 100, y0 = 322 + Math.floor((410 - mod * c) / 2)
  for (let r = 0; r < c; r++) for (let k = 0; k < c; k++) if (qr.isDark(r, k)) ctx.fillRect(x0 + k * mod, y0 + r * mod, mod, mod)
  const cx = 835
  fit('VOLUME', cx, 440, 84, 560)
  fit(`${e.n}/${e.volumes}`, cx, 640, 200, 560)
  return cv
}
