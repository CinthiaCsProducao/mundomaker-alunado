/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/qr.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Etiqueta de QR code da caixa do projeto (moldes "QR-code-60x40-Generica" e "QR-code-100x70(Caixa 10cm)").
// Nome do projeto, complemento (Complementar / Professor), "Caixa 1/3" e o QR code embaixo.
// Tudo vira uma imagem (^GFA), então a prévia na tela é o mesmo desenho que a impressora recebe.
import { guarda } from './guarda'
import qrcode from 'qrcode-generator'
import seed from '../data/qrcodes.json'
import { guardada } from './zpl'

export type QrTipo = 'base' | 'complementar' | 'professor'
export type QrTamanho = '60x40' | '100x70'
export type QrEtiqueta = {
  id: string
  nome: string // nome do projeto, como vai na etiqueta
  tipo: QrTipo
  idioma: 'pt' | 'en'
  tamanho: QrTamanho
  url: string // URL do QR code (ficha do Prático, "Adesivo QR CODE")
  caixas: number // quantas caixas o projeto tem: "Caixa 1/3", "Caixa 2/3"...
  prj?: string // código no Prático (PRJ420), só para conferência
  linha?: QrLinha // aba da tela de escolha
  ano?: string // chave do ano escolar (YEARS), para a cor do cartão
}
export type QrLinha = 'Intro' | 'L1' | 'L2' | 'L3' | 'Inventores'

/** Um projeto na tela de escolha: junta a base, a complementar e a do professor com o mesmo nome. */
export type QrProjeto = { chave: string; nome: string; idioma: 'pt' | 'en'; linha?: QrLinha; ano?: string; etiquetas: QrEtiqueta[] }
const ORDEM_TIPO: Record<QrTipo, number> = { base: 0, complementar: 1, professor: 2 }
export const chaveProjeto = (q: QrEtiqueta) => `${q.linha ?? ''}|${q.idioma}|${q.nome.trim().toLowerCase()}`
export function projetosQr(lista: QrEtiqueta[]): QrProjeto[] {
  const m = new Map<string, QrProjeto>()
  for (const q of lista) {
    const k = chaveProjeto(q)
    const p = m.get(k) ?? { chave: k, nome: q.nome.trim(), idioma: q.idioma, linha: q.linha, ano: q.ano, etiquetas: [] }
    p.etiquetas.push(q)
    if (!p.ano && q.ano) p.ano = q.ano
    m.set(k, p)
  }
  for (const p of m.values()) p.etiquetas.sort((a, b) => ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo])
  return [...m.values()]
}

/** Tamanho do papel em pontos (203 dpi = 8 por mm). */
export const QR_TAMANHOS: Record<QrTamanho, { w: number; h: number; nome: string }> = {
  '60x40': { w: 480, h: 320, nome: '60 × 40 mm' },
  '100x70': { w: 800, h: 560, nome: '100 × 70 mm' },
}
/** Medidas do molde 60x40, em pontos, tiradas do ZebraDesigner. A 100x70 usa o mesmo desenho, ampliado. */
export const QR_MOLDE = { tamanho: 26, linhas3: [45, 73, 102], linhas2: [55, 95], linhas1: [80], qrTopo: 118, qrLado: 176, margem: 12 }
export const QR_ESCURIDAO = 20
/** 60x40: o papel é mais estreito que o cabeçote (831 pontos), então a etiqueta é deslocada para a direita (`esquerda`, em pontos; 8 pontos = 1 mm).
 *  Com 0 saía torta para a esquerda; com 64 (valor tirado do .prn do molde) saiu torta para a direita. O padrão 32 fica no meio e a tela do QR
 *  tem botões de 1 mm para acertar; o ajuste fica guardado neste computador. A escuridão do molde é 25 (com 20 sai falhada). A 100x70 não muda. */
export const QR_PEQUENA = { larguraCabecote: 544, esquerdaPadrao: 32, esquerdaMax: 80, escuridao: 25 }
const LS_ESQ = 'mm-etq-qr60-esquerda'
export const lerEsquerdaQr = () => {
  const n = parseInt(guarda.getItem(LS_ESQ) ?? '', 10)
  return Number.isFinite(n) ? Math.max(0, Math.min(QR_PEQUENA.esquerdaMax, n)) : QR_PEQUENA.esquerdaPadrao
}
export const salvarEsquerdaQr = (n: number) => guarda.setItem(LS_ESQ, String(Math.max(0, Math.min(QR_PEQUENA.esquerdaMax, Math.round(n)))))
export const escuridaoQr = (q: QrEtiqueta) => (q.tamanho === '60x40' ? QR_PEQUENA.escuridao : QR_ESCURIDAO)
/** Papel verde da caixa do professor (Etiqueta Couchê Chapada Verde): só na prévia, a impressora imprime o preto. */
export const VERDE_PROFESSOR = '#43c463'
const FONTE = '"Arial Black", "Arial", sans-serif'

export const nomeTipo = (t: QrTipo) => ({ base: 'Base', complementar: 'Complementar', professor: 'Professor' })[t]
export const papelDe = (q: QrEtiqueta) => (q.tipo === 'professor' ? 'verde' : 'branco')

/** Série escrita conforme o idioma: "5º ano" / "5th grade"; infantil "Ed. Infantil" / "Early Years"; ensino médio "Ensino médio" / "High school". Sem série: "". */
export function anoQr(ano: string | undefined, idioma: 'pt' | 'en'): string {
  if (!ano || ano === 'X') return ''
  if (ano === 'G5') return idioma === 'en' ? 'Early Years' : 'Ed. Infantil'
  if (ano === 'EM') return idioma === 'en' ? 'High school' : 'Ensino médio'
  const n = parseInt(ano, 10)
  if (!(n >= 1 && n <= 9)) return ''
  if (idioma === 'pt') return `${n}º ano`
  const suf = n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'
  return `${n}${suf} grade`
}

/** Textos da etiqueta, de cima para baixo. A série vai junto do nome ("5º ano - Cinema"). A base não tem complemento. */
export function linhasQr(q: QrEtiqueta, caixa: number): string[] {
  const en = q.idioma === 'en'
  // Introdutórios: sempre "Intro - Nome do projeto", sem série.
  const intro = q.linha === 'Intro'
  const serie = intro ? '' : anoQr(q.ano, q.idioma)
  const nome = intro && !/^intro\s*-/i.test(q.nome.trim()) ? `Intro - ${q.nome.trim()}` : q.nome.trim()
  const comp = q.tipo === 'complementar' ? (en ? 'Supplementary' : 'Complementar') : q.tipo === 'professor' ? (en ? 'Teacher' : 'Professor') : ''
  return [serie ? `${serie} - ${nome}` : nome, comp, q.caixas > 1 ? `${en ? 'Box' : 'Caixa'} ${caixa}/${q.caixas}` : ''].filter(Boolean)
}

function desenhar(q: QrEtiqueta, caixa: number, k = 1, fundo = '#fff'): HTMLCanvasElement {
  const { w, h } = QR_TAMANHOS[q.tamanho]
  const s = Math.min(w / 480, h / 320)
  const oy = (h - 320 * s) / 2
  const cv = document.createElement('canvas')
  cv.width = w * k
  cv.height = h * k
  // Desenho na memória (não na placa de vídeo): virar imagem não espera o vidro compilar.
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.scale(k, k)
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#000'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  const linhas = linhasQr(q, caixa)
  const bases = linhas.length === 3 ? QR_MOLDE.linhas3 : linhas.length === 2 ? QR_MOLDE.linhas2 : QR_MOLDE.linhas1
  const maxW = w - 2 * QR_MOLDE.margem * s
  linhas.forEach((t, i) => {
    let size = QR_MOLDE.tamanho * s
    ctx.font = `900 ${size}px ${FONTE}`
    const lw = ctx.measureText(t).width
    if (lw > maxW) { size = Math.floor((size * maxW) / lw); ctx.font = `900 ${size}px ${FONTE}` }
    ctx.fillText(t, w / 2, oy + bases[i] * s)
  })

  // QR: cada módulo com um número inteiro de pontos, para sair nítido na impressora
  const qr = qrcode(0, 'M')
  qr.addData(q.url.trim())
  qr.make()
  const n = qr.getModuleCount()
  const lado = QR_MOLDE.qrLado * s
  const mod = Math.max(1, Math.floor(lado / n))
  const x0 = Math.round((w - mod * n) / 2)
  const y0 = Math.round(oy + QR_MOLDE.qrTopo * s + (lado - mod * n) / 2)
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x0 + c * mod, y0 + r * mod, mod, mod)
  return cv
}

/** Prévia no papel da etiqueta (verde no professor), com `px` pixels de largura. */
export function previewQr(q: QrEtiqueta, caixa: number, px: number, fundo = q.tipo === 'professor' ? VERDE_PROFESSOR : '#fff'): HTMLCanvasElement {
  return guardada(JSON.stringify(['qr', q.nome, q.linha, q.ano, q.tipo, q.idioma, q.tamanho, q.url, q.caixas, caixa, fundo]), QR_TAMANHOS[q.tamanho].w, px, (k) => desenhar(q, caixa, k, fundo))
}

export function gfa(cv: HTMLCanvasElement, dx = 0): string {
  const { width, height } = cv
  const d = cv.getContext('2d')!.getImageData(0, 0, width, height).data
  const bpr = width / 8
  const parts: string[] = []
  for (let y = 0; y < height; y++) {
    for (let bx = 0; bx < bpr; bx++) {
      let b = 0
      for (let i = 0; i < 8; i++) {
        const o = (y * width + bx * 8 + i) * 4
        if (d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114 < 140) b |= 1 << (7 - i)
      }
      parts.push((b < 16 ? '0' : '') + b.toString(16))
    }
  }
  const total = bpr * height
  return `^FO${dx},0^GFA,${total},${total},${bpr},${parts.join('').toUpperCase()}^FS`
}

/** Trabalho de impressão do rolo de 60 x 40 mm, uma etiqueta por linha (QR code e Intro Parcial): mesma posição e mesma
 *  escuridão para as duas. `folha`: o desenho em tamanho real, 1 ponto por pixel. */
export function zpl60x40(folha: HTMLCanvasElement, qtd: number): string {
  const esq = lerEsquerdaQr()
  return [
    `~SD${QR_PEQUENA.escuridao}`,
    '^XA',
    '^MTT', // transferência térmica
    '^PR2,2,2', // velocidade mínima
    '^MNW', // etiqueta com gap, como no molde
    `^PW${esq + folha.width}`,
    `^LL${folha.height}`,
    '^LH0,0',
    gfa(folha, esq),
    `^PQ${qtd},0,1,N`,
    '^XZ',
  ].join('\n')
}

/** ZPL de `qtd` etiquetas de uma caixa. Uma etiqueta por linha do rolo. */
export function buildQrZpl(q: QrEtiqueta, caixa: number, qtd: number): string {
  if (q.tamanho === '60x40') return zpl60x40(desenhar(q, caixa), qtd)
  const { w, h } = QR_TAMANHOS[q.tamanho]
  return [
    `~SD${escuridaoQr(q)}`,
    '^XA',
    '^MTT', // transferência térmica
    '^PR2,2,2', // velocidade mínima
    '^MNY', // etiqueta com gap
    `^PW${w}`,
    `^LL${h}`,
    '^LH0,0',
    gfa(desenhar(q, caixa)),
    `^PQ${qtd},0,1,N`,
    '^XZ',
  ].join('\n')
}

/* ---------------- lista salva no navegador (e no servidor, pelo App) ---------------- */
// `removidos`: etiquetas da lista padrão que alguém excluiu; assim elas não voltam sozinhas.
export type QrLista = { itens: QrEtiqueta[]; removidos: string[]; versao?: number }
const LS = 'mm-etq-qr-v1'
const LS_REM = 'mm-etq-qr-removidos'
/** Sobe quando a lista padrão é refeita a partir do Prático: as listas salvas antigas são trocadas pela nova. */
export const QR_VERSAO = 8
/** Etiquetas que deixaram de existir: saem das listas salvas na subida para a versão 3. */
const APAGADAS_V3 = ['prj230', 'prj294', 'prj69'] // prj69: repetia "Intro - Minhas Primeiras Ferramentas" (mesma URL)
/** Tamanho corrigido na versão 6 (Através da lente, professor: mesma etiqueta pequena do Cola quente). */
const TAMANHO_V6: Record<string, QrTamanho> = { prj187: '60x40' }
/** Nome corrigido na versão 7: sem o "2026". Só muda se o nome salvo ainda for o antigo (nome editado à mão fica). */
const NOME_V7: Record<string, { de: string; para: string }> = { prj376: { de: 'Assumindo o Controle 2026', para: 'Assumindo o Controle' }, prj383: { de: 'Assumindo o Controle 2026', para: 'Assumindo o Controle' } }
// ids da primeira lista (20 etiquetas, versão 1), que a lista tirada do Prático substitui
const IDS_V1 = new Set(['qr-mpf-base', 'qr-mpf-professor', 'qr-cola-quente-base', 'qr-cola-quente-professor', 'qr-hot-glue-base', 'qr-hot-glue-professor', 'qr-circuitos-base', 'qr-circuitos-professor', 'qr-electric-base', 'qr-electric-professor', 'qr-bichinhos-base', 'qr-bichinhos-professor', 'qr-backyard-base', 'qr-backyard-professor', 'qr-atraves-da-lente-base', 'qr-atraves-da-lente-complementar', 'qr-atraves-da-lente-professor', 'qr-light-base', 'qr-light-supplementary', 'qr-light-professor'])
export const qrPadrao = () => (seed as QrEtiqueta[]).map((q) => ({ ...q }))
/** Lista salva de uma versão antiga: fica a lista nova do Prático mais as etiquetas que alguém criou à mão. */
export function atualizarQr(l: QrLista): QrLista {
  // Da versão 2 para a 3 a lista não é refeita: nada que alguém editou se perde. Só entram as URLs
  // que faltavam (as da lista padrão, só onde o campo está vazio) e saem as etiquetas apagadas.
  if (l.versao === 2 || l.versao === 3 || l.versao === 4 || l.versao === 5 || l.versao === 6 || l.versao === 7) {
    const padrao = new Map(qrPadrao().map((q) => [q.id, q.url]))
    const itens = l.itens.filter((q) => !APAGADAS_V3.includes(q.id)).map((q) => (!q.url && padrao.get(q.id) ? { ...q, url: padrao.get(q.id)! } : q))
      .map((q) => (l.versao! < 6 && TAMANHO_V6[q.id] ? { ...q, tamanho: TAMANHO_V6[q.id] } : q))
      .map((q) => (NOME_V7[q.id] && q.nome === NOME_V7[q.id].de ? { ...q, nome: NOME_V7[q.id].para } : q))
    const removidos = [...new Set([...l.removidos, ...APAGADAS_V3])]
    return { itens: mesclarQr(itens, removidos), removidos, versao: QR_VERSAO }
  }
  if (l.versao === QR_VERSAO) return { ...l, itens: mesclarQr(l.itens, l.removidos) }
  const feitasAMao = l.itens.filter((q) => !IDS_V1.has(q.id) && !q.id.startsWith('prj'))
  return { itens: [...qrPadrao(), ...feitasAMao], removidos: [], versao: QR_VERSAO }
}
/** Junta as etiquetas novas da lista padrão (as que ninguém excluiu) a uma lista salva. */
export function mesclarQr(itens: QrEtiqueta[], removidos: string[] = []): QrEtiqueta[] {
  const ids = new Set(itens.map((q) => q.id))
  const novas = qrPadrao().filter((q) => !ids.has(q.id) && !removidos.includes(q.id))
  return novas.length ? [...itens, ...novas] : itens
}
export function loadQr(): QrLista {
  let removidos: string[] = []
  try { removidos = JSON.parse(guarda.getItem(LS_REM) ?? '[]') } catch { /* nenhum */ }
  try {
    const raw = guarda.getItem(LS)
    const list = raw ? JSON.parse(raw) : null
    if (Array.isArray(list)) return atualizarQr({ itens: list, removidos, versao: Number(guarda.getItem(LS + '-versao')) || 1 })
  } catch {
    /* usa a lista padrão */
  }
  return { itens: qrPadrao(), removidos: [], versao: QR_VERSAO }
}
export function saveQr(l: QrLista) {
  guarda.setItem(LS, JSON.stringify(l.itens))
  guarda.setItem(LS_REM, JSON.stringify(l.removidos))
  guarda.setItem(LS + '-versao', String(l.versao ?? QR_VERSAO))
}
