/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/romaneio.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Romaneio: lê o Excel do Gerador de Romaneio, monta a etiqueta 150 x 100 mm e guarda o PDF no servidor.
import { guarda } from './guarda'
import { drawRomaneio, ROMANEIO, type EtiquetaRomaneio } from './zpl'

/* ---------------- ler o Excel (um .xlsx é um zip de XML) ---------------- */
async function lerZip(buf: ArrayBuffer): Promise<(nome: string) => Promise<string | null>> {
  const v = new DataView(buf)
  let fim = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break }
  if (fim < 0) throw new Error('Este arquivo não é um Excel (.xlsx).')
  const itens = new Map<string, { metodo: number; tam: number; pos: number }>()
  let p = v.getUint32(fim + 16, true)
  for (let n = v.getUint16(fim + 10, true); n > 0; n--) {
    const ln = v.getUint16(p + 28, true)
    const nome = new TextDecoder().decode(new Uint8Array(buf, p + 46, ln))
    itens.set(nome, { metodo: v.getUint16(p + 10, true), tam: v.getUint32(p + 20, true), pos: v.getUint32(p + 42, true) })
    p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return async (nome) => {
    const e = itens.get(nome)
    if (!e) return null
    const ini = e.pos + 30 + v.getUint16(e.pos + 26, true) + v.getUint16(e.pos + 28, true)
    const dados = new Blob([new Uint8Array(buf, ini, e.tam)])
    if (e.metodo === 0) return dados.text()
    return new Response(dados.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
  }
}

export type LidoDoExcel = { escola: string; volumes: number; conferir: boolean }

/** `conferir`: a numeração dos volumes tem buraco, repetição ou não bate com o "Qnt. Volume" da planilha.
 *  Da planilha saem só a escola e o total de volumes. */
export async function lerRomaneio(arq: Blob): Promise<LidoDoExcel> {
  const ler = await lerZip(await arq.arrayBuffer())
  const xml = (t: string) => new DOMParser().parseFromString(t, 'application/xml')
  const folha = await ler('xl/worksheets/sheet1.xml')
  if (!folha) throw new Error('Não achei a planilha dentro do Excel.')
  const textos = await ler('xl/sharedStrings.xml')
  const texto = (el: Element) => [...el.getElementsByTagNameNS('*', 't')].map((t) => t.textContent ?? '').join('')
  const ss = textos ? [...xml(textos).getElementsByTagNameNS('*', 'si')].map(texto) : []
  const linhas: Record<string, string>[] = []
  for (const r of xml(folha).getElementsByTagNameNS('*', 'row')) {
    const l: Record<string, string> = {}
    for (const c of r.getElementsByTagNameNS('*', 'c')) {
      const val = c.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? ''
      const t = c.getAttribute('t') === 's' ? (ss[Number(val)] ?? '') : c.getAttribute('t') === 'inlineStr' ? texto(c) : val
      if (t.trim()) l[(c.getAttribute('r') ?? '').replace(/\d/g, '')] = t.trim()
    }
    linhas.push(l)
  }
  // a escola é a linha logo depois de "MundoMaker Educação LTDA"
  const i = linhas.findIndex((l) => Object.values(l).some((t) => /mundo\s*maker.*ltda/i.test(t)))
  const escola = i >= 0 ? (Object.values(linhas.slice(i + 1).find((l) => Object.keys(l).length) ?? {})[0] ?? '') : ''
  let colVol = '', qnt = 0
  const nums: number[] = []
  for (const l of linhas) {
    const todos = Object.entries(l)
    if (todos.some(([, t]) => /^assinaturas/i.test(t))) break
    const q = todos.findIndex(([, t]) => /^qnt\.?\s*volume/i.test(t))
    if (q >= 0) qnt = Math.round(Number(todos[q + 1]?.[1])) || 0
    const cab = todos.find(([, t]) => /^volumes?$/i.test(t))
    if (cab) { colVol = cab[0]; continue }
    if (!colVol) continue
    if (/^\d+$/.test(l[colVol] ?? '')) nums.push(parseInt(l[colVol], 10))
  }
  const maior = nums.reduce((a, b) => Math.max(a, b), 0)
  const volumes = maior || qnt
  const conferir = !maior || new Set(nums).size !== nums.length || nums.length !== maior || (qnt > 0 && qnt !== maior)
  return { escola, volumes, conferir }
}

/* ---------------- ler o PDF ---------------- */
/** Escola pelo nome do arquivo: "Romaneio_Maple_Bear_Morumbi_06_05_2026 (1).pdf" vira "Maple Bear Morumbi". */
export const escolaDoNome = (nome: string) =>
  nome.replace(/\.[^.]+$/, '').replace(/\(\d+\)\s*$/, '').replace(/_/g, ' ').replace(/\d{1,2}[ -]\d{1,2}[ -]\d{4}/, '').replace(/^\s*romaneio\b/i, '')
    .replace(/\bfinalizado\b/i, '').replace(/-\s*romaneio\s*$/i, '').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '')

/* ---------------- impressão ---------------- */
const LS = 'mm-etq-romaneio-esquerda'
const limitar = (n: number) => Math.max(0, Math.min(ROMANEIO.esquerdaMax, Math.round(n)))
export const lerEsquerdaRomaneio = () => limitar(parseInt(guarda.getItem(LS) ?? '0', 10) || 0)
export const salvarEsquerdaRomaneio = (n: number) => guarda.setItem(LS, String(limitar(n)))

/** Hexadecimal compactado do ZPL: G-Y repete 1-19 vezes, g-z repete 20-400; "," completa com zeros e ":" repete a linha. */
export function compactar(linhas: string[]): string {
  let ant = ''
  return linhas.map((l) => {
    if (l === ant) return ':'
    ant = l
    const curta = l.replace(/0+$/, '')
    const out = curta.replace(/(.)\1{2,}/g, (m, c: string) => {
      let n = m.length, r = ''
      while (n >= 400) { r += 'z'; n -= 400 }
      if (n >= 20) { r += String.fromCharCode(102 + Math.floor(n / 20)); n %= 20 }
      if (n) r += String.fromCharCode(70 + n)
      return r + c
    })
    return curta.length < l.length ? out + ',' : out
  }).join('')
}

/** O papel tem 100 mm de largura e a etiqueta 150: o desenho sai deitado (girado 90 graus). */
function deitar(cv: HTMLCanvasElement): HTMLCanvasElement {
  const g = document.createElement('canvas')
  g.width = cv.height
  g.height = cv.width
  const ctx = g.getContext('2d', { willReadFrequently: true })!
  ctx.translate(g.width, 0)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(cv, 0, 0)
  return g
}

export function buildRomaneioZpl(e: Omit<EtiquetaRomaneio, 'n'>, n: number, esquerda: number): string {
  const g = deitar(drawRomaneio({ ...e, n }))
  const d = g.getContext('2d')!.getImageData(0, 0, g.width, g.height).data
  const bpr = g.width / 8
  const linhas: string[] = []
  for (let y = 0; y < g.height; y++) {
    let l = ''
    for (let x = 0; x < g.width; x += 4) {
      let b = 0
      for (let i = 0; i < 4; i++) if (d[(y * g.width + x + i) * 4] < 140) b |= 8 >> i
      l += b.toString(16).toUpperCase()
    }
    linhas.push(l)
  }
  const total = bpr * g.height
  return [`~SD${ROMANEIO.escuridao}`, '^XA', '^MTT', '^PR2,2,2', '^MNW', `^PW${esquerda + g.width}`, `^LL${g.height}`, '^LH0,0',
    `^FO${esquerda},0^GFA,${total},${total},${bpr},${compactar(linhas)}^FS`, '^PQ1,0,1,N', '^XZ'].join('\n')
}

/* ---------------- guardados ---------------- */
/** Um romaneio guardado. `link`: o endereço que vai no QR. */
export type Registro = { codigo: string; escola: string; volumes: number; criado: number; expira: number; por: string; link: string }
/** Quem guarda o PDF e dá o link do QR: o servidor do app (romaneio-servidor.ts) ou o sistema que recebe a aba. */
export type FonteRomaneio = {
  /** O endereço do QR da prévia, antes de haver um PDF. */
  exemplo: string
  guardar(pdf: File, d: { escola: string; volumes: number }): Promise<Registro>
  /** Sem estes dois, a tela não mostra o controle dos guardados. */
  listar?(): Promise<Registro[]>
  apagar?(codigo: string): Promise<unknown>
}
/** Lista de controle para o Excel: escola e data. */
export function controleCsv(l: Registro[]): string {
  const cel = (t: string) => `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
  return '\uFEFF' + ['Escola;Data', ...l.map((r) => `${cel(r.escola)};${new Date(r.criado * 1000).toLocaleDateString('pt-BR')}`)].join('\r\n')
}
