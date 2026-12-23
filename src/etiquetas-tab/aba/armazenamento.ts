/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/aba/armazenamento.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// O que a aba lembra: três documentos, no `armazenamento` do outro sistema ou no localStorage com o prefixo "etiquetas:".
// O app lê e grava na hora (como no localStorage); aqui fica a cópia em memória, e cada mudança segue para o outro sistema.
import { usaGuarda, type Guarda } from '../lib/guarda'

export type Armazenamento = { ler(chave: string): Promise<unknown>; gravar(chave: string, valor: unknown): Promise<void> }
export type Documento = 'projetos' | 'qr' | 'ajustes'
type Conteudo = Record<string, unknown>

const DOCUMENTOS: Documento[] = ['projetos', 'qr', 'ajustes']
const PREFIXO = 'etiquetas:'
/** Em que documento mora cada chave do app. */
const documentoDe = (k: string): Documento => (/^mm-etq-(projetos|novos)/.test(k) ? 'projetos' : /^mm-etq-qr-/.test(k) ? 'qr' : 'ajustes')

const local: Armazenamento = {
  ler: async (k) => JSON.parse(localStorage.getItem(PREFIXO + k) ?? 'null'),
  gravar: async (k, v) => localStorage.setItem(PREFIXO + k, JSON.stringify(v)),
}
const ehConteudo = (v: unknown): v is Conteudo => !!v && typeof v === 'object' && !Array.isArray(v)

let onde: Armazenamento = local
let memoria: Record<Documento, Conteudo> = { projetos: {}, qr: {}, ajustes: {} }
const mudou = new Set<Documento>()
let fila: Promise<void> | null = null

/* ---------------- o que não pôde ser salvo ---------------- */
let naoSalvos: Documento[] = []
const ouvintes = new Set<() => void>()
const avisa = (l: Documento[]) => { naoSalvos = l; ouvintes.forEach((f) => f()) }
export const naoSalvo = () => naoSalvos
export const assinaNaoSalvo = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }

/** Grava o que mudou, um documento por vez. Mudança que chega durante a gravação vai na volta seguinte. */
async function salva() {
  await null // (as três partes da lista de QR são gravadas em seguida: vão juntas)
  const ruins = new Set<Documento>()
  while (mudou.size) {
    const [d] = mudou
    mudou.delete(d)
    try { await onde.gravar(d, memoria[d]) } catch { ruins.add(d) }
  }
  fila = null
  avisa([...ruins])
}
const marca = (d: Documento) => { mudou.add(d); fila ??= salva() }
export const salvaDeNovo = () => { for (const d of naoSalvos) marca(d) }

const guarda: Guarda = {
  getItem(k) {
    const v = memoria[documentoDe(k)][k]
    return v === undefined || v === null ? null : JSON.stringify(v)
  },
  setItem(k, texto) {
    const d = documentoDe(k)
    if (guarda.getItem(k) === texto) return
    memoria[d] = { ...memoria[d], [k]: JSON.parse(texto) }
    marca(d)
  },
  removeItem(k) {
    const d = documentoDe(k)
    if (!(k in memoria[d])) return
    const { [k]: _, ...resto } = memoria[d]
    memoria[d] = resto
    marca(d)
  },
}

/** Lê tudo antes de o app abrir. Se a leitura falhar, joga o erro: abrir com a lista padrão apagaria a de verdade na primeira mudança. */
export async function abreArmazenamento(a: Armazenamento | undefined) {
  while (fila) await fila // o que ainda estava indo da última vez
  const de = a ?? local
  const lidos = await Promise.all(DOCUMENTOS.map((d) => de.ler(d)))
  onde = de
  const [projetos, qr, ajustes] = lidos.map((v) => (ehConteudo(v) ? v : {}))
  // (o que não chegou a ser salvo antes vale mais do que o que está guardado)
  const nova = { projetos, qr, ajustes }
  for (const d of naoSalvos) nova[d] = memoria[d]
  memoria = nova
  usaGuarda(guarda)
}
