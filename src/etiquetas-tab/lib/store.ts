/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/store.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { guarda } from './guarda'
import seed from '../data/projetos.json'

/** Ordem alfabética do português. Um comparador só, pronto: `localeCompare` monta um a cada comparação e travava as listas. */
export const alfabetica = new Intl.Collator('pt').compare
const comNumeros = new Intl.Collator('pt', { numeric: true }).compare

export type Project = {
  id: string
  pt: string // nome em português (campo PROJETO)
  en: string // nome em inglês (campo Complemento)
  encontros: string[] // "1", "2", "A1"...
  linha?: string // L1, L2, L3, Inventores...
  ano?: string // G5, 1º ... 9º
  cor?: CorEtiqueta // papel colorido (projetos Class); sem cor = branca
  etiquetas?: EtiquetaClass[] // Class: uma etiqueta por caixa (e desafio), no lugar dos encontros
  escuridao?: number // escuridão da impressora só para este projeto (padrão 20)
}

/** Etiqueta MakerLab Class: a caixa de cima e o que vai dentro ("Desafio 1"; vazio na Caixa de Pranchas). */
export type EtiquetaClass = { caixa: string; item: string }
export const ehClass = (p: { linha?: string }) => p.linha === 'Class'

/** O que dá para imprimir de um projeto: encontros (só o número) ou, no Class, as etiquetas de caixa. */
export function itensDe(p: Project): { key: string; curto: string; nome: string }[] {
  if (ehClass(p)) return (p.etiquetas ?? []).map((t, i) => ({ key: String(i), curto: [t.caixa, t.item].filter(Boolean).join(' · '), nome: [t.caixa, t.item].filter(Boolean).join(' · ') }))
  return p.encontros.map((e) => ({ key: e, curto: e, nome: `Encontro ${e}` }))
}

/** Linhas "Caixa de Insumos; Desafio 1" -> etiquetas (o desafio é opcional). */
export function parseEtiquetas(text: string): EtiquetaClass[] {
  return text.split(/\r?\n/).map((l) => l.split(';')).filter((c) => c[0]?.trim()).map((c) => ({ caixa: c[0].trim(), item: (c[1] ?? '').trim() }))
}
export const etiquetasToText = (l: EtiquetaClass[] = []) => l.map((t) => (t.item ? `${t.caixa}; ${t.item}` : t.caixa)).join('\n')

/** Cores do papel das etiquetas Class, como na ficha técnica (Etiqueta Couchê 40x25mm AMARELA...). */
export const CORES_ETIQUETA = {
  amarela: { nome: 'amarela', hex: '#fff200' },
  laranja: { nome: 'laranja', hex: '#ff7a1a' },
  vermelha: { nome: 'vermelha', hex: '#f0524a' },
} as const
export type CorEtiqueta = keyof typeof CORES_ETIQUETA


const LS_PROJECTS = 'mm-etq-projetos-v2'

/* ---------------- projetos ---------------- */
// Projetos novos da lista padrão que entram uma vez na lista já salva no navegador.
// `troca`: a versão já salva desses projetos é substituída pela nova da lista padrão.
const NOVOS_PADRAO: { chave: string; linha: string; troca: boolean; ids?: string[] }[] = [
  { chave: 'mm-etq-novos-class-v3', linha: 'Class', troca: true },
  { chave: 'mm-etq-novos-class-v4', linha: 'Class', troca: false }, // Resgate em Ação: só entra, não mexe nos outros
  { chave: 'mm-etq-novos-class-v5', linha: 'Class', troca: true, ids: ['class-resgate-em-acao'] }, // só o Resgate em Ação: papel laranja
]
export function loadProjects(): Project[] {
  try {
    const raw = guarda.getItem(LS_PROJECTS)
    if (raw) {
      const list = JSON.parse(raw)
      if (Array.isArray(list)) {
        let mudou = false
        for (const n of NOVOS_PADRAO) {
          if (guarda.getItem(n.chave)) continue
          for (const p of seed as Project[]) {
            if (p.linha !== n.linha || (n.ids && !n.ids.includes(p.id))) continue
            const i = list.findIndex((x: Project) => x.id === p.id)
            const novo = { ...p, encontros: [...p.encontros], etiquetas: p.etiquetas?.map((t) => ({ ...t })) }
            if (i < 0) list.push(novo)
            else if (n.troca) list[i] = novo
            else continue
            mudou = true
          }
          guarda.setItem(n.chave, '1')
        }
        // cor que o app não conhece mais (ex.: veio de uma planilha): vira etiqueta branca em vez de quebrar a tela
        for (const p of list as Project[]) if (p.cor && !(p.cor in CORES_ETIQUETA)) { delete p.cor; mudou = true }
        if (mudou) saveProjects(list)
        return list
      }
    }
  } catch {
    /* usa a lista padrão */
  }
  // Lista nova: já vem com os projetos de agora, então as migrações acima não devem rodar depois.
  for (const n of NOVOS_PADRAO) guarda.setItem(n.chave, '1')
  return seedProjects()
}
export function saveProjects(list: Project[]) {
  guarda.setItem(LS_PROJECTS, JSON.stringify(list))
}
export function seedProjects(): Project[] {
  return (seed as Project[]).map((p) => ({ ...p, encontros: [...p.encontros], etiquetas: p.etiquetas?.map((t) => ({ ...t })) }))
}

/** "1,2,3,5" ou "1-8" ou "A1,A2" -> lista ordenada sem repetição */
export function parseEncontros(text: string): string[] | null {
  const out: string[] = []
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)-(\d+)$/)
    if (m) {
      const a = +m[1]
      const b = +m[2]
      if (b < a || b - a > 99) return null
      for (let i = a; i <= b; i++) out.push(String(i))
    } else if (/^[A-Za-z]?\d+[A-Za-z]?$/.test(part)) {
      out.push(part.toUpperCase())
    } else return null
  }
  const uniq = [...new Set(out)]
  uniq.sort(sortEncontro)
  return uniq.length ? uniq : null
}
export function sortEncontro(a: string, b: string) {
  const ka = /^\d/.test(a) ? 0 : 1
  const kb = /^\d/.test(b) ? 0 : 1
  if (ka !== kb) return ka - kb
  return comNumeros(a, b)
}

export function norm(t: string) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/* ---------------- CSV ---------------- */
// Colunas: nome; inglês; encontros; linha; ano; cor; etiquetas Class ("Caixa / Desafio 1 | Caixa de Pranchas").
// Planilhas antigas, só com as 3 primeiras colunas, continuam funcionando.
const etqCsv = (l: EtiquetaClass[] = []) => l.map((t) => (t.item ? `${t.caixa} / ${t.item}` : t.caixa)).join(' | ')
const csvEtq = (s: string): EtiquetaClass[] =>
  s.split('|').map((x) => x.split('/')).filter((c) => c[0]?.trim()).map((c) => ({ caixa: c[0].trim(), item: c.slice(1).join('/').trim() }))
export function projectsToCsv(list: Project[]) {
  return '﻿' + list.map((p) => [p.pt, p.en, p.encontros.join(','), p.linha ?? '', p.ano ?? '', p.cor ?? '', ehClass(p) ? etqCsv(p.etiquetas) : ''].join(';')).join('\r\n') + '\r\n'
}
export function mergeCsv(list: Project[], text: string): { list: Project[]; added: number; skipped: number } {
  const next = list.map((p) => ({ ...p }))
  let added = 0
  let skipped = 0
  text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((line, idx) => {
      if (!line.trim()) return
      const cols = line.split(';').map((c) => c.trim())
      const linha = cols[3] || undefined
      const classe = linha === 'Class'
      const etiquetas = classe ? csvEtq(cols[6] ?? '') : undefined
      const enc = classe ? [] : cols.length >= 3 ? parseEncontros(cols[2]) : null
      // Class não precisa de nome em inglês nem de encontros, mas precisa de etiquetas.
      if (!enc || !cols[0] || (!classe && !cols[1]) || (classe && !etiquetas?.length)) {
        skipped++
        return
      }
      const pt = cols[0]
      const en = cols[1] ?? ''
      const extra: Partial<Project> =
        cols.length > 3
          ? { linha, ano: cols[4] || undefined, cor: (cols[5] in CORES_ETIQUETA ? cols[5] : undefined) as CorEtiqueta | undefined, etiquetas }
          : {}
      const i = next.findIndex((p) => norm(p.pt) === norm(pt))
      if (i >= 0) next[i] = { ...next[i], pt, en, encontros: enc, ...extra }
      else next.push({ id: `csv-${Date.now().toString(36)}-${idx}`, pt, en, encontros: enc, ...extra })
      added++
    })
  return { list: next, added, skipped }
}

/** O nome em português de um projeto, a partir do nome em inglês (o histórico guarda em português). Sem par na lista: o próprio nome. */
export const nomeEmPortugues = (en: string) => loadProjects().find((p) => p.en && norm(p.en.trim()) === norm(en.trim()))?.pt ?? en
