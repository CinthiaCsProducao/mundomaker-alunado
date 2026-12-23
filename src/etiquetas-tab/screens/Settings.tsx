/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Settings.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassTabs } from '../components/liquid-glass/glass-tabs'
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogTitle, GlassDialogClose } from '../components/liquid-glass/glass-dialog'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '../components/liquid-glass/glass-dropdown-menu'
import { GlassInput } from '../components/liquid-glass/glass-input'
import { GlassSelect } from '../components/liquid-glass/glass-select'
import { alfabetica, CORES_ETIQUETA, etiquetasToText, parseEtiquetas, mergeCsv, norm, parseEncontros, projectsToCsv, seedProjects, type CorEtiqueta, type Project } from '../lib/store'
import { YEARS, yearOf } from '../lib/years'
import { nomeTipo, previewQr, qrPadrao, QR_VERSAO, QR_TAMANHOS, VERDE_PROFESSOR, type QrEtiqueta, type QrLista, type QrTamanho, type QrTipo } from '../lib/qr'
import { Icon, InstaladorLink, Previa, useAosPoucos, type PrinterState } from '../ui'

type Aba = 'projetos' | 'qr' | 'impressora' | 'acesso'
/** Altura de uma linha das listas, em px (a mesma de `.linha`, em index.css). */
const LINHA = 65
const LINHAS = ['Intro', 'L1', 'L2', 'L3', 'Class', 'Outra'].map((l) => ({ value: l, label: /^L\d$/.test(l) ? l.replace('L', 'Linha ') : l }))
const CORES = [{ value: 'branca', label: 'Branca' }, ...Object.entries(CORES_ETIQUETA).map(([k, c]) => ({ value: k, label: c.nome[0].toUpperCase() + c.nome.slice(1) }))]

export function Input({ label, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <Field className="flex flex-col gap-1.5">
      <FieldLabel className="px-1 text-sm font-semibold text-ink/75">{label}</FieldLabel>
      <GlassInput material="tinted" className="w-full bg-white" type={type} value={value} onValueChange={(v: string) => onChange(v)} placeholder={placeholder} clearLabel="Limpar" clearable={type === 'text'} />
    </Field>
  )
}

/* ---------------- editor de um projeto ---------------- */
function Editor({ start, onSave, onDelete, onCancel }: { start: Project; onSave: (p: Project) => void; onDelete?: () => void; onCancel: () => void }) {
  const [pt, setPt] = useState(start.pt)
  const [en, setEn] = useState(start.en)
  const [enc, setEnc] = useState(start.encontros.join(', '))
  const [ano, setAno] = useState<string | null>(start.ano ?? null)
  const [linha, setLinha] = useState<string | null>(start.linha ?? null)
  const [cor, setCor] = useState<string | null>(start.cor ?? 'branca')
  const classe = linha === 'Class'
  const [etq, setEtq] = useState(etiquetasToText(start.etiquetas))
  const [err, setErr] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)

  function save() {
    const corOk = cor && cor !== 'branca' ? (cor as CorEtiqueta) : undefined
    if (classe) {
      if (!pt.trim()) return setErr('Preencha o nome do projeto.')
      return onSave({ ...start, pt: pt.trim(), en: en.trim(), encontros: [], etiquetas: parseEtiquetas(etq), ano: ano ?? undefined, linha: 'Class', cor: corOk })
    }
    const list = enc.trim() ? parseEncontros(enc) : []
    if (!pt.trim() || !en.trim()) return setErr('Preencha o nome em português e em inglês.')
    if (!list) return setErr('Encontros inválidos. Use, por exemplo: 1, 2, 3, 5 ou 1-8 ou A1, A2.')
    onSave({ ...start, pt: pt.trim(), en: en.trim(), encontros: list, etiquetas: undefined, ano: ano ?? undefined, linha: linha ?? undefined, cor: corOk })
  }

  return (
    <div className="enter flex flex-col gap-5">
      <button type="button" onClick={onCancel} className="flex items-center gap-1 self-start text-sm font-semibold text-ink/60 hover:text-ink">
        {Icon.back} Voltar à lista
      </button>
      <Input label={classe ? 'Nome do projeto (a etiqueta mostra "6º ano - Nome")' : 'Nome em português (linha de cima)'} value={pt} onChange={setPt} />
      {classe ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ink/70">Etiquetas de caixa: uma por linha, a caixa e o que vai dentro</span>
          <textarea
            value={etq}
            onChange={(e) => setEtq(e.target.value)}
            rows={6}
            placeholder={'Caixa de Insumos; Desafio 1\nCanaleta; Desafio 1\nCaixa de Pranchas'}
            className="rounded-2xl bg-white px-4 py-3 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_rgb(15_26_18/0.12)] outline-none focus-visible:ring-2 focus-visible:ring-maker"
          />
          <span className="text-[13px] text-ink/55">Escreva o texto como vai sair: "Desafio 1". Sem o ponto e vírgula, a etiqueta sai só com a caixa.</span>
        </label>
      ) : (
        <>
          <Input label="Nome em inglês" value={en} onChange={setEn} />
          <Input label="Encontros" value={enc} onChange={setEnc} placeholder="1, 2, 3, 5 ou 1-8 ou A1, A2" />
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <GlassSelect className="w-full" label="Ano" options={YEARS.map((y) => ({ value: y.key, label: y.label }))} value={ano} onValueChange={setAno} placeholder="Escolha o ano" />
        <GlassSelect className="w-full" label="Linha" options={LINHAS} value={linha} onValueChange={setLinha} placeholder="Escolha a linha" />
        <GlassSelect className="w-full" label="Cor da etiqueta" options={CORES} value={cor} onValueChange={setCor} placeholder="Escolha a cor" />
      </div>
      {err && <p role="alert" className="text-sm font-semibold text-alert">{err}</p>}
      <div className="flex flex-wrap gap-3 pt-1">
        <GlassButton material="tinted" className="bg-maker text-ink" onClick={save}>Salvar projeto</GlassButton>
        {onDelete &&
          (confirmDel ? (
            <GlassButton material="tinted" className="bg-alert text-white" onClick={onDelete}>Confirmar exclusão</GlassButton>
          ) : (
            <GlassButton className="text-alert!" onClick={() => setConfirmDel(true)}>Excluir</GlassButton>
          ))}
      </div>
    </div>
  )
}

/* ---------------- aba Projetos ---------------- */
function Projetos({ projects, onProjects }: { projects: Project[]; onProjects: (l: Project[]) => void }) {
  const [editing, setEditing] = useState<Project | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [filter, setFilter] = useState('')
  const [note, setNote] = useState('')
  const [restaurar, setRestaurar] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const list = useMemo(() => {
    const q = norm(filter.trim())
    return [...projects].filter((p) => !q || norm(p.pt).includes(q) || norm(p.en).includes(q)).sort((a, b) => alfabetica(a.pt, b.pt))
  }, [projects, filter])
  const [vistos, faltam] = useAosPoucos(list)

  if (editing)
    return (
      <Editor
        key={editing.id}
        start={editing}
        onCancel={() => setEditing(null)}
        onDelete={isNew ? undefined : () => { onProjects(projects.filter((p) => p.id !== editing.id)); setNote(`“${editing.pt}” foi excluído.`); setEditing(null) }}
        onSave={(p) => {
          onProjects(isNew ? [...projects, p] : projects.map((x) => (x.id === p.id ? p : x)))
          setNote(`“${p.pt}” foi salvo.`)
          setEditing(null)
        }}
      />
    )

  function exportCsv() {
    const blob = new Blob([projectsToCsv(projects)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'projetos-etiquetas.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[180px] flex-1">
          <GlassInput material="tinted" className="w-full bg-white" value={filter} onValueChange={(v: string) => setFilter(v)} placeholder="Filtrar projetos" aria-label="Filtrar projetos" start={Icon.search} clearLabel="Limpar" />
        </div>
        <GlassButton
          material="tinted"
          className="bg-maker text-ink"
          icon={Icon.plus}
          onClick={() => { setIsNew(true); setEditing({ id: `p-${Date.now().toString(36)}`, pt: '', en: '', encontros: [] }) }}
        >
          Novo projeto
        </GlassButton>
        <GlassDropdownMenu>
          <GlassDropdownMenuTrigger aria-label="Mais opções" className="w-10 px-0">{Icon.menu}</GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent align="end">
            <GlassDropdownMenuItem onClick={() => fileRef.current?.click()}>Importar planilha CSV</GlassDropdownMenuItem>
            <GlassDropdownMenuItem onClick={exportCsv}>Exportar planilha CSV</GlassDropdownMenuItem>
            <GlassDropdownMenuSeparator />
            <GlassDropdownMenuItem destructive onClick={() => setRestaurar(true)}>
              Restaurar lista padrão
            </GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const r = mergeCsv(projects, await f.text())
            onProjects(r.list)
            setNote(`${r.added} projetos importados${r.skipped ? `, ${r.skipped} linhas ignoradas` : ''}. Formato: PT;EN;1,2,3`)
          }}
        />
      </div>
      {restaurar && (
        <div role="alert" className="cresce flex flex-wrap items-center gap-3 rounded-2xl bg-alert/8 px-4 py-3 text-[15px]">
          <span className="min-w-[200px] flex-1">Restaurar a lista padrão apaga os projetos novos e as mudanças feitas aqui, em todos os computadores.</span>
          <GlassButton size="sm" onClick={() => setRestaurar(false)}>Cancelar</GlassButton>
          <GlassButton size="sm" material="tinted" className="bg-alert text-white" onClick={() => { onProjects(seedProjects()); setNote('A lista padrão de projetos foi restaurada.'); setRestaurar(false) }}>Restaurar</GlassButton>
        </div>
      )}
      {note && <p role="status" className="text-sm font-semibold text-maker-deep">{note}</p>}
      <ul className="scroll-thin -mx-2 max-h-[max(240px,48dvh)] divide-y divide-ink/8 overflow-y-auto px-2">
        {vistos.map((p) => (
          <li key={p.id} className="linha">
            <button
              type="button"
              onClick={() => { setIsNew(false); setEditing(p) }}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-mint/70 focus-visible:bg-current/8 focus-visible:outline-none"
            >
              <span className="size-3 shrink-0 rounded-full" style={{ background: yearOf(p.ano).color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.pt}</span>
                <span className="block truncate text-sm text-ink/55">{p.en}</span>
              </span>
              <span className="shrink-0 text-sm text-ink/55">{p.linha === 'Class' ? `${p.etiquetas?.length ?? 0} etiquetas` : p.encontros.length === 0 ? 'sem encontros' : p.encontros.length > 8 ? `${p.encontros.length} encontros` : p.encontros.join(' ')}</span>
            </button>
          </li>
        ))}
        {faltam > 0 && <li aria-hidden style={{ height: faltam * LINHA }} />}
        {list.length === 0 && <li className="px-3 py-6 text-center text-ink/60">Nenhum projeto com esse nome.</li>}
      </ul>
    </div>
  )
}

/* ---------------- aba QR Code ---------------- */
const TIPOS_QR = [{ value: 'base', label: 'Base' }, { value: 'complementar', label: 'Complementar' }, { value: 'professor', label: 'Professor (papel verde)' }]
const IDIOMAS = [{ value: 'pt', label: 'Português' }, { value: 'en', label: 'Inglês' }]
const TAMANHOS = [{ value: '60x40', label: '60 × 40 mm' }, { value: '100x70', label: '100 × 70 mm' }]

const LINHAS_QR = [
  { value: 'Intro', label: 'Introdutórios' },
  { value: 'L1', label: 'Linha 1' },
  { value: 'L2', label: 'Linha 2' },
  { value: 'L3', label: 'Linha 3' },
  { value: 'Inventores', label: 'Inventores do Futuro' },
]
const ANOS_QR = YEARS.map((y) => ({ value: y.key as string, label: y.label }))

function EditorQr({ start, onSave, onDelete, onCancel }: { start: QrEtiqueta; onSave: (q: QrEtiqueta) => void; onDelete?: () => void; onCancel: () => void }) {
  const [nome, setNome] = useState(start.nome)
  const [tipo, setTipo] = useState<string | null>(start.tipo)
  const [idioma, setIdioma] = useState<string | null>(start.idioma)
  const [tamanho, setTamanho] = useState<string | null>(start.tamanho)
  const [url, setUrl] = useState(start.url)
  const [caixas, setCaixas] = useState(String(start.caixas))
  const [prj, setPrj] = useState(start.prj ?? '')
  const [linha, setLinha] = useState<string | null>(start.linha ?? null)
  const [ano, setAno] = useState<string | null>(start.ano ?? null)
  const [err, setErr] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const atual: QrEtiqueta = { ...start, nome, tipo: (tipo ?? 'base') as QrTipo, idioma: (idioma ?? 'pt') as 'pt' | 'en', tamanho: (tamanho ?? '60x40') as QrTamanho, url: url.trim(), caixas: Math.max(1, Math.min(20, parseInt(caixas, 10) || 1)), prj: prj.trim() || undefined, linha: (linha ?? undefined) as QrEtiqueta['linha'], ano: ano ?? undefined }
  const igual = JSON.stringify(atual)
  const desenha = useCallback((px: number) => { const q: QrEtiqueta = JSON.parse(igual); return previewQr({ ...q, nome: q.nome.trim() }, 1, px) }, [igual])
  function save() {
    if (!nome.trim()) return setErr('Preencha o nome do projeto.')
    if (url.trim() && !/^https?:\/\/\S+$/.test(url.trim())) return setErr('A URL do QR code precisa começar com https:// (copie do Prático).')
    const n = parseInt(caixas, 10)
    if (!(n >= 1 && n <= 20)) return setErr('Caixas: um número de 1 a 20.')
    onSave({ ...atual, nome: nome.trim() })
  }
  return (
    <div className="enter flex flex-col gap-5">
      <button type="button" onClick={onCancel} className="flex items-center gap-1 self-start text-sm font-semibold text-ink/60 hover:text-ink">
        {Icon.back} Voltar à lista
      </button>
      <Input label='Nome na etiqueta (introdutórios: "Intro - Nome")' value={nome} onChange={setNome} />
      <Input label="URL do QR code (ficha do Prático)" value={url} onChange={setUrl} placeholder="https://freshqr.io/code/..." />
      <div className="grid gap-4 sm:grid-cols-2">
        <GlassSelect className="w-full" label="Tipo" options={TIPOS_QR} value={tipo} onValueChange={setTipo} />
        <GlassSelect className="w-full" label="Idioma" options={IDIOMAS} value={idioma} onValueChange={setIdioma} />
        <GlassSelect className="w-full" label="Tamanho" options={TAMANHOS} value={tamanho} onValueChange={setTamanho} />
        <Input label="Quantas caixas" value={caixas} onChange={(v) => setCaixas(v.replace(/\D/g, ''))} />
        <Input label="Código no Prático (opcional)" value={prj} onChange={setPrj} placeholder="PRJ420" />
        <GlassSelect className="w-full" label="Linha (aba da lista)" options={LINHAS_QR} value={linha} onValueChange={setLinha} placeholder="Escolha a linha" />
        <GlassSelect className="w-full" label="Série (sai na etiqueta)" options={ANOS_QR} value={ano} onValueChange={setAno} placeholder="Escolha a série" />
      </div>
      <p className="text-sm text-ink/60">Etiquetas com o mesmo nome, idioma e linha aparecem juntas no mesmo cartão. Sem URL, a etiqueta aparece na lista mas não imprime.</p>
      {nome.trim() && /^https?:\/\/\S+$/.test(url.trim()) && (
        <Previa desenha={desenha} largura={280} razao={QR_TAMANHOS[tamanho as QrTamanho].w / QR_TAMANHOS[tamanho as QrTamanho].h} alt="Prévia da etiqueta" className="w-full max-w-[280px] rounded-xl ring-1 ring-ink/10" />
      )}
      {err && <p role="alert" className="text-sm font-semibold text-alert">{err}</p>}
      <div className="flex flex-wrap gap-3 pt-1">
        <GlassButton material="tinted" className="bg-maker text-ink" onClick={save}>Salvar etiqueta</GlassButton>
        {onDelete &&
          (confirmDel ? (
            <GlassButton material="tinted" className="bg-alert text-white" onClick={onDelete}>Confirmar exclusão</GlassButton>
          ) : (
            <GlassButton className="text-alert!" onClick={() => setConfirmDel(true)}>Excluir</GlassButton>
          ))}
      </div>
    </div>
  )
}

function QrCodes({ qrs, onQrs }: { qrs: QrLista; onQrs: (l: QrLista) => void }) {
  const [editing, setEditing] = useState<QrEtiqueta | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [filter, setFilter] = useState('')
  const [note, setNote] = useState('')
  const [restaurar, setRestaurar] = useState(false)
  const list = useMemo(() => {
    const q = norm(filter.trim())
    return qrs.itens.filter((x) => !q || norm(`${x.nome} ${nomeTipo(x.tipo)} ${x.prj ?? ''}`).includes(q)).sort((a, b) => alfabetica(a.nome, b.nome) || alfabetica(a.tipo, b.tipo))
  }, [qrs, filter])
  const [vistos, faltam] = useAosPoucos(list)
  if (editing)
    return (
      <EditorQr
        key={editing.id}
        start={editing}
        onCancel={() => setEditing(null)}
        onDelete={isNew ? undefined : () => {
          onQrs({ ...qrs, itens: qrs.itens.filter((x) => x.id !== editing.id), removidos: [...new Set([...qrs.removidos, editing.id])] })
          setNote(`“${editing.nome}, ${nomeTipo(editing.tipo)}” foi excluída.`)
          setEditing(null)
        }}
        onSave={(q) => {
          onQrs({ ...qrs, itens: isNew ? [...qrs.itens, q] : qrs.itens.map((x) => (x.id === q.id ? q : x)) })
          setNote(`“${q.nome}, ${nomeTipo(q.tipo)}” foi salva.`)
          setEditing(null)
        }}
      />
    )
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[180px] flex-1">
          <GlassInput material="tinted" className="w-full bg-white" value={filter} onValueChange={(v: string) => setFilter(v)} placeholder="Filtrar etiquetas" aria-label="Filtrar etiquetas de QR code" start={Icon.search} clearLabel="Limpar" />
        </div>
        <GlassButton
          material="tinted"
          className="bg-maker text-ink"
          icon={Icon.plus}
          onClick={() => { setIsNew(true); setEditing({ id: `qr-${Date.now().toString(36)}`, nome: '', tipo: 'base', idioma: 'pt', tamanho: '100x70', url: '', caixas: 1 }) }}
        >
          Nova etiqueta
        </GlassButton>
        <GlassDropdownMenu>
          <GlassDropdownMenuTrigger aria-label="Mais opções de QR code" className="w-10 px-0">{Icon.menu}</GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent align="end">
            <GlassDropdownMenuItem destructive onClick={() => setRestaurar(true)}>
              Restaurar lista padrão
            </GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </div>
      {restaurar && (
        <div role="alert" className="cresce flex flex-wrap items-center gap-3 rounded-2xl bg-alert/8 px-4 py-3 text-[15px]">
          <span className="min-w-[200px] flex-1">Restaurar a lista padrão apaga as etiquetas novas e as mudanças feitas aqui, em todos os computadores.</span>
          <GlassButton size="sm" onClick={() => setRestaurar(false)}>Cancelar</GlassButton>
          <GlassButton size="sm" material="tinted" className="bg-alert text-white" onClick={() => { onQrs({ itens: qrPadrao(), removidos: [], versao: QR_VERSAO }); setNote('A lista padrão de QR code foi restaurada.'); setRestaurar(false) }}>Restaurar</GlassButton>
        </div>
      )}
      {note && <p role="status" className="text-sm font-semibold text-maker-deep">{note}</p>}
      <ul className="scroll-thin -mx-2 max-h-[max(240px,48dvh)] divide-y divide-ink/8 overflow-y-auto px-2">
        {vistos.map((x) => (
          <li key={x.id} className="linha">
            <button type="button" onClick={() => { setIsNew(false); setEditing(x) }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-mint/70 focus-visible:bg-current/8 focus-visible:outline-none">
              <span className="size-3.5 shrink-0 rounded-[4px] ring-1 ring-ink/20" style={{ background: x.tipo === 'professor' ? VERDE_PROFESSOR : '#fff' }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{x.nome}</span>
                <span className="block truncate text-sm text-ink/55">{nomeTipo(x.tipo)}, {x.idioma === 'en' ? 'inglês' : 'português'}{x.prj ? `, ${x.prj}` : ''}</span>
              </span>
              <span className="shrink-0 text-sm text-ink/55">{QR_TAMANHOS[x.tamanho].nome}{x.caixas > 1 ? `, ${x.caixas} caixas` : ''}</span>
            </button>
          </li>
        ))}
        {faltam > 0 && <li aria-hidden style={{ height: faltam * LINHA }} />}
        {list.length === 0 && <li className="px-3 py-6 text-center text-ink/60">Nenhuma etiqueta com esse nome.</li>}
      </ul>
    </div>
  )
}

export function Settings({
  open, inicial, onOpenChange, projects, onProjects, qrs, onQrs, sync, printer, onRefresh, acesso,
}: {
  open: boolean; inicial?: 'acesso' | 'qr'; onOpenChange: (o: boolean) => void; projects: Project[]; onProjects: (l: Project[]) => void
  qrs: QrLista; onQrs: (l: QrLista) => void; sync: 'local' | 'ok' | 'erro'
  printer: PrinterState; onRefresh: () => void
  /** A seção Acesso (senha e pedidos). Sem ela, a janela não tem essa seção: é assim na aba de outro sistema. */
  acesso?: ReactNode
}) {
  const [aba, setAba] = useState<Aba>('projetos')
  useEffect(() => { if (open && inicial) setAba(inicial) }, [open, inicial])
  const abasRef = useRef<HTMLDivElement>(null)
  // celular: traz a aba escolhida para dentro da tela
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      const el = abasRef.current
      const on = el?.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!el || !on) return
      const a = el.getBoundingClientRect(), b = on.getBoundingClientRect()
      el.scrollBy({ left: b.left + b.width / 2 - (a.left + a.width / 2), behavior: 'smooth' })
    }, 60)
    return () => clearTimeout(t)
  }, [open, aba])
  const status =
    printer.status === 'ready' ? `Pronta: ${printer.device?.name ?? 'ZT231'}`
      : printer.status === 'checking' ? 'Procurando…'
        : printer.status === 'disconnected' ? 'A ZT231 está desligada ou sem o cabo USB.'
        : printer.status === 'missing' ? 'A ponte de impressão respondeu, mas a ZT231 não está cadastrada neste computador. Ligue a ZT231 na tomada e no USB, espere uns 30 segundos e rode o Instalar.cmd de novo (clique em Sim se o Windows pedir permissão). Não precisa baixar driver da Zebra.'
          : 'A ponte de impressão não respondeu. Se este computador ainda não tem a ponte, baixe o instalador, extraia e dê dois cliques em Instalar.cmd.'
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="w-[calc(100%-2rem)]! max-w-3xl! gap-5! bg-white/95">
        <div className="flex items-start justify-between gap-4">
          <div>
            <GlassDialogTitle className="mb-1 text-2xl! leading-tight! font-bold!">Configurações</GlassDialogTitle>
            <GlassDialogDescription className="mt-1!">
              {sync === 'ok' ? 'As listas de projetos e de QR code valem para todos os computadores.' : sync === 'erro' ? 'Sem conexão com o servidor: as mudanças ficam só neste computador por enquanto.' : acesso ? 'Projetos, impressora e acesso deste computador.' : 'Projetos, QR code e impressora.'}
            </GlassDialogDescription>
          </div>
          <GlassDialogClose aria-label="Fechar" className="size-10! shrink-0! px-0!">✕</GlassDialogClose>
        </div>
        {/* no celular as abas deslizam para o lado */}
        <div ref={abasRef} className="desliza -mx-[22px] shrink-0 px-[22px]">
        <GlassTabs
          aria-label="Seção"
          size="lg"
          options={[
            { value: 'projetos', label: 'Projetos' },
            { value: 'qr', label: 'QR Code' },
            { value: 'impressora', label: 'Impressora' },
            ...(acesso ? [{ value: 'acesso' as const, label: 'Acesso' }] : []),
          ]}
          value={aba}
          onValueChange={setAba}
          highlightClassName="bg-maker" className="tabs-green"
        />
        </div>
        {/* o que não cabe rola aqui dentro; a margem negativa dá espaço para a sombra dos campos */}
        <div key={aba} className="enter scroll-thin -mx-[22px] -mt-3 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-[22px] pt-3 pb-6">
          {aba === 'projetos' && <Projetos projects={projects} onProjects={onProjects} />}
          {aba === 'qr' && <QrCodes qrs={qrs} onQrs={onQrs} />}
          {aba === 'impressora' && (
            <div className="flex flex-col gap-4 text-[15px]">
              <p className="flex items-center gap-2 font-semibold">
                <span className={`size-2.5 shrink-0 rounded-full ${printer.status === 'ready' ? 'bg-maker' : printer.status === 'checking' ? 'bg-amber-400' : 'bg-alert'}`} />
                {status}
              </p>
              <p className="text-ink/70">
                Toda impressão vai com transferência térmica e velocidade mínima. Encontro, Class e Pó de Gesso saem duas por linha; as outras, uma por linha. A escuridão é 20, ou a do projeto; o rolo de 60 × 40 (QR code e Intro Parcial) e o suporte de cola quente saem com 25.
                Cada computador precisa da ponte de impressão instalada uma vez (ela liga sozinha com o Windows) e da ZT231 no USB.
              </p>
              <InstaladorLink />
              <GlassButton className="self-start" onClick={onRefresh}>Procurar de novo</GlassButton>
            </div>
          )}
          {aba === 'acesso' && acesso}
        </div>
      </GlassDialogContent>
    </GlassDialog>
  )
}
