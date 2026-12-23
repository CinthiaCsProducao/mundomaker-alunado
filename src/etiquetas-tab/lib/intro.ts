/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/intro.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Etiqueta "Intro Parcial", 60 x 40 mm (moldes "Etiqueta Intro Parcial (60x40)" e "Etiqueta Intro Parcial inglês (60x40)").
// As informações são as do molde: nome do projeto, quantos projetos vão na caixa, para quantos alunos é cada um e o logo.
// O desenho é do app: duas colunas, com o nome de um lado e o número grande do outro.
// Sem moldura e com o texto à esquerda de propósito: o rolo de 60 x 40 anda 1 ou 2 mm para o lado, e uma moldura mostraria isso.
import { guardada, letraReady, LETRA, poeLogo, vezes } from './zpl'
import { QR_TAMANHOS, zpl60x40 } from './qr'

export type IdiomaIntro = 'pt' | 'en'
/** `qtd`: quantos projetos vão na caixa. */
export type EtiquetaIntro = { nome: string; qtd: number; idioma: IdiomaIntro }

/** Os projetos que costumam ir assim, nos dois idiomas. Para ter outro pronto, acrescente aqui (na tela também dá para digitar). */
export const INTROS: Record<IdiomaIntro, string>[] = [
  { pt: 'Cola Quente', en: 'Hot Glue' },
  { pt: 'Circuitos Elétricos', en: 'Electric Circuits' },
]
/** Os textos que não mudam. */
export const TEXTO_INTRO: Record<IdiomaIntro, { um: string; mais: string; frase: [string, string] }> = {
  pt: { um: 'projeto', mais: 'projetos', frase: ['Cada projeto atende', '1 grupo com até 4 alunos'] },
  en: { um: 'project', mais: 'projects', frase: ['Each project serves', '1 group of up to 4 students'] },
}

/** Tamanho do papel em pontos (8 por mm). */
const { w: W, h: H } = QR_TAMANHOS['60x40']
export const RAZAO_INTRO = W / H
/** Medidas do desenho, em pontos. Duas colunas: o nome e a frase começam em `esquerda`; o número, "projetos" e o logo, em `direita`. */
const D = { esquerda: 24, direita: 312, larguraNome: 266, larguraNumero: 144, topo: 28, base: 294, nome: 76, entrelinha: 0.98, numero: 138, palavra: 40, frase: 24 }

/** Quebra o nome em até 3 linhas, do jeito que deixa a letra maior. */
function emLinhas(ctx: CanvasRenderingContext2D, nome: string) {
  const p = nome.trim().split(/\s+/)
  const junta = (a: number, b?: number) => p.slice(a, b).join(' ')
  const jeitos = [[junta(0)]]
  for (let a = 1; a < p.length; a++) {
    jeitos.push([junta(0, a), junta(a)])
    for (let b = a + 1; b < p.length; b++) jeitos.push([junta(0, a), junta(a, b), junta(b)])
  }
  letra(ctx, 800, 100, -0.02)
  let melhor = { corpo: 0, linhas: jeitos[0] }
  for (const linhas of jeitos) {
    const largura = Math.max(1, ...linhas.map((t) => tinta(ctx, t).largura)) / 100
    const corpo = Math.floor(Math.min(D.nome, D.larguraNome / largura, 170 / (0.7 + (linhas.length - 1) * D.entrelinha + 0.22)))
    // (uma linha a mais só vale se a letra cresce de verdade)
    if (corpo > melhor.corpo + 1) melhor = { corpo, linhas }
  }
  return melhor
}

/** `aperto`: o espaço entre as letras, em partes do corpo. */
function letra(ctx: CanvasRenderingContext2D, peso: number, corpo: number, aperto = 0) {
  ctx.font = `${peso} ${corpo}px ${LETRA}`
  ctx.letterSpacing = `${aperto * corpo}px`
}
/** Onde a tinta do texto começa, quanto ela ocupa e quanto sobe: as colunas se alinham pela letra, e não pela folga em volta dela. */
function tinta(ctx: CanvasRenderingContext2D, t: string) {
  const m = ctx.measureText(t)
  return { inicio: -m.actualBoundingBoxLeft, largura: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, alto: m.actualBoundingBoxAscent }
}

/** `previa`: com o logo original em vez do bitmap da impressora. */
export function drawIntro(e: EtiquetaIntro, k = 1, previa = false): HTMLCanvasElement {
  const t = TEXTO_INTRO[e.idioma]
  const cv = document.createElement('canvas')
  cv.width = W * k
  cv.height = H * k
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.scale(k, k)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#000'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const poe = (texto: string, x: number, y: number) => ctx.fillText(texto, x - tinta(ctx, texto).inicio, y)

  // o número: o maior que cabe na coluna do logo, com o topo na altura do topo do nome
  const numero = String(e.qtd), palavra = e.qtd === 1 ? t.um : t.mais
  letra(ctx, 800, 200, -0.015)
  const n = tinta(ctx, numero)
  letra(ctx, 800, Math.floor(200 * Math.min(D.numero / n.alto, D.larguraNumero / n.largura)), -0.015)
  const pe = D.topo + tinta(ctx, numero).alto
  poe(numero, D.direita, pe)
  letra(ctx, 700, D.palavra, -0.0125)
  letra(ctx, 700, Math.floor(D.palavra * Math.min(1, D.larguraNumero / tinta(ctx, palavra).largura)), -0.0125)
  poe(palavra, D.direita, pe + 38)

  if (e.nome.trim()) {
    const { corpo, linhas } = emLinhas(ctx, e.nome)
    letra(ctx, 800, corpo, -0.02)
    linhas.forEach((l, i) => poe(l, D.esquerda, D.topo + (0.7 + i * D.entrelinha) * corpo))
  }

  // embaixo, a frase e o logo
  letra(ctx, 600, D.frase)
  const maior = Math.max(...t.frase.map((l) => tinta(ctx, l).largura))
  letra(ctx, 600, Math.floor(2 * D.frase * Math.min(1, D.larguraNome / maior)) / 2)
  t.frase.forEach((l, i) => poe(l, D.esquerda, D.base - (1 - i) * 28))
  ctx.letterSpacing = '0px'
  poeLogo(ctx, D.direita, D.base - 50, previa)
  return cv
}

/** Prévia. Não fica guardada: o nome e o número mudam a cada toque, e encheriam a memória das outras. */
export const previewIntro = (e: EtiquetaIntro, px: number) => drawIntro(e, vezes(W, px), true)
/** O exemplo do cartão do início. */
export const exemploIntro = (px: number) => guardada('i', W, px, (k) => drawIntro({ nome: INTROS[0].pt, qtd: 5, idioma: 'pt' }, k, true))

/** ZPL de `vias` etiquetas iguais, uma por linha do rolo. */
export async function buildIntroZpl(e: EtiquetaIntro, vias: number): Promise<string> {
  await letraReady(e.nome)
  return zpl60x40(drawIntro(e), vias)
}
