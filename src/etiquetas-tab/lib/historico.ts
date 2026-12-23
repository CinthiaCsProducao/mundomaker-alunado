/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/historico.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Histórico: um evento por trabalho de impressão (docs/historico-evento.md).
// As telas imprimem por aqui (`imprimir`), e não direto por `sendZpl`: o evento sai depois da resposta da ponte.
import { sendZpl, type Device } from './printer'

export type TipoEvento = 'projeto' | 'intro_parcial' | 'etiqueta_fixa' | 'qrcode' | 'romaneio' | 'gesso'
export type EventoEtiqueta = {
  tipo: TipoEvento
  descricao: string // texto legível, ex.: "Casinha de Ferramentas · Encontros 1, 2, 3"
  projeto?: string // nome em português
  linha?: string // L1, L2, L3, Class, Inventores...
  escola?: string // quando a etiqueta é de uma escola (romaneio)
  itens: { nome: string; quantidade: number }[] // o que foi pedido, por item (ex.: por encontro)
  quantidade_total: number // total de etiquetas que saíram (0 se a impressora não recebeu)
  copias?: number // quantas vezes cada item, quando é igual para todos
  impressora?: string
  resultado: 'ok' | 'erro'
  erro?: string
  reimpressao?: boolean // a mesma impressão repetida pela pessoa nesta sessão
  usuario_email: string
  usuario_nome?: string
  criado_em: string // ISO 8601
}
export type Registrar = (evento: EventoEtiqueta) => void | Promise<void>
export type Pessoa = { email: string; nome?: string }

/** O que a tela sabe do trabalho. `teste`: veio do botão de testar (a descrição começa com "Teste: "). */
export type Trabalho = Pick<EventoEtiqueta, 'tipo' | 'descricao' | 'projeto' | 'linha' | 'escola' | 'itens'> & { teste?: boolean }
/** Um pedaço do trabalho: vai para a impressora de uma vez. */
export type Parte = { quantidade: number; zpl: () => string }

let pessoa: Pessoa = { email: '' }
let registrar: Registrar | null = null
/** Quem está operando e para onde vão os eventos. Devolve como desligar. */
export function ligaHistorico(quem: Pessoa, destino: Registrar | null): () => void {
  pessoa = quem
  registrar = destino
  return () => { if (registrar === destino) registrar = null }
}

/* ---------------- o que a tela mostra ---------------- */
type Falha = { evento: EventoEtiqueta; destino: Registrar }
type Estado = { ultimos: EventoEtiqueta[]; falhas: Falha[]; tentando: boolean }
const GUARDA = 20
let estado: Estado = { ultimos: [], falhas: [], tentando: false }
const ouvintes = new Set<() => void>()
const muda = (n: Partial<Estado>) => { estado = { ...estado, ...n }; ouvintes.forEach((f) => f()) }
export const estadoHistorico = () => estado
export const assinaHistorico = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }
export const dispensaFalhas = () => muda({ falhas: [] })

async function entrega(f: Falha): Promise<boolean> {
  try {
    await f.destino(f.evento)
    return true
  } catch {
    return false
  }
}
/** Tenta salvar de novo só o que falhou. Nada é impresso. */
export async function tentaDeNovo() {
  if (estado.tentando) return
  const agora = estado.falhas
  muda({ tentando: true })
  const certos = new Set<Falha>()
  for (const f of agora) if (await entrega(f)) certos.add(f)
  muda({ tentando: false, falhas: estado.falhas.filter((f) => !certos.has(f)) })
}

/* ---------------- imprimir e registrar ---------------- */
const andando = new Map<string, Promise<void>>()
/** Impressões que já saíram nesta sessão, por pessoa: repetir uma delas é reimpressão. */
const feitas = new Set<string>()

function registra(quem: Pessoa, destino: Registrar | null, t: Trabalho, device: Device, saiu: number, erro?: string) {
  const { teste, ...dados } = t
  const n = t.itens[0]?.quantidade
  const descricao = (teste ? 'Teste: ' : '') + t.descricao
  const igual = JSON.stringify([quem.email, t.tipo, descricao, t.projeto, t.escola, t.itens])
  const evento: EventoEtiqueta = {
    ...dados,
    descricao,
    quantidade_total: saiu,
    ...(t.itens.every((i) => i.quantidade === n) ? { copias: n } : {}),
    impressora: device.name,
    resultado: erro === undefined ? 'ok' : 'erro',
    ...(erro === undefined ? {} : { erro }),
    ...(feitas.has(igual) ? { reimpressao: true } : {}),
    usuario_email: quem.email,
    ...(quem.nome ? { usuario_nome: quem.nome } : {}),
    criado_em: new Date().toISOString(),
  }
  if (erro === undefined) feitas.add(igual)
  muda({ ultimos: [evento, ...estado.ultimos].slice(0, GUARDA) })
  if (!destino) return
  // sem esperar: a impressão já terminou, e o registro não pode segurar a tela nem virar erro de impressão
  const falha: Falha = { evento, destino }
  void entrega(falha).then((ok) => { if (!ok) muda({ falhas: [...estado.falhas, falha] }) })
}

/**
 * Imprime e registra um evento só. Clique duplo: o mesmo trabalho que ainda está indo não vai de novo nem conta de novo
 * (a mesma proteção de `sendZpl`, para o trabalho inteiro). O erro da impressora volta para a tela, como antes.
 */
export function imprimir(device: Device, trabalho: Trabalho, partes: Parte[]): Promise<void> {
  const primeira = partes[0].zpl()
  const chave = `${JSON.stringify(trabalho)}\n${primeira}`
  const igual = andando.get(chave)
  if (igual) return igual
  // quem mandou imprimir, e para onde registrar: a tela pode sair antes de a impressora responder
  const quem = pessoa, destino = registrar
  const vai = async () => {
    let saiu = 0
    try {
      for (const [i, p] of partes.entries()) {
        await sendZpl(device, i ? p.zpl() : primeira)
        saiu += p.quantidade
      }
    } catch (e) {
      const motivo = e instanceof Error && e.message ? e.message : 'sem resposta'
      registra(quem, destino, trabalho, device, saiu, `A impressora não recebeu${saiu ? ` tudo: saíram ${saiu} de ${partes.reduce((s, p) => s + p.quantidade, 0)}` : ''} (${motivo}).`)
      throw e
    }
    registra(quem, destino, trabalho, device, saiu)
  }
  const p = vai().finally(() => andando.delete(chave))
  andando.set(chave, p)
  return p
}
/** O caso comum: tudo num envio só. */
export const imprimirZpl = (device: Device, trabalho: Trabalho, zpl: string) =>
  imprimir(device, trabalho, [{ quantidade: trabalho.itens.reduce((s, i) => s + i.quantidade, 0), zpl: () => zpl }])
