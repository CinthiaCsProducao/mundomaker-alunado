/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/QrCode.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { RangeSlider } from '../components/liquid-glass/controls/RangeSlider'
import { useCallback, useDeferredValue, useMemo, useState, type CSSProperties } from 'react'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassCard } from '../components/liquid-glass/glass-card'
import { GlassSlideToConfirm } from '../components/liquid-glass/glass-slide-to-confirm'
import { GlassTabs } from '../components/liquid-glass/glass-tabs'
import { GlassSearch, type GlassSearchLayer } from '../components/liquid-glass/glass-search'
import { imprimirZpl } from '../lib/historico'
import { anoQr, buildQrZpl, nomeTipo, papelDe, previewQr, projetosQr, escuridaoQr, QR_TAMANHOS, VERDE_PROFESSOR, type QrEtiqueta, type QrLinha, type QrProjeto } from '../lib/qr'
import { nomeEmPortugues, alfabetica, norm } from '../lib/store'
import { primeiros, YEARS, yearOf } from '../lib/years'
import { depoisDoQuadro, Flutua, Icon, Posicao60x40, Previa, QtyNumber, SOMBRA_LISTA, useLevas, type PrinterState, avisoImpressora } from '../ui'
import { useCelular } from '../lib/celular'

const MAX = 100
type Aba = 'todas' | QrLinha
const LINHAS: { value: Aba; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'Intro', label: 'Intro' },
  { value: 'L1', label: 'Linha 1' },
  { value: 'L2', label: 'Linha 2' },
  { value: 'L3', label: 'Linha 3' },
  { value: 'Inventores', label: 'Inventores' },
]
const NOME_LINHA: Record<QrLinha, string> = { Intro: 'Introdutórios', L1: 'Linha 1', L2: 'Linha 2', L3: 'Linha 3', Inventores: 'Inventores do Futuro' }
const idiomaDe = (p: { idioma: 'pt' | 'en' }) => (p.idioma === 'en' ? 'Inglês' : 'Português')

function Dot({ color }: { color: string }) {
  return <span className="size-3 shrink-0 rounded-full" style={{ background: color }} />
}

/** Bolinha de cada etiqueta do projeto, como os números dos encontros. A do professor é verde, como o rolo. */
function Pilula({ q }: { q: QrEtiqueta }) {
  const prof = q.tipo === 'professor'
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${q.url ? (prof ? 'text-ink' : 'bg-paper text-ink/75') : 'bg-alert/10 text-alert'}`}
      style={q.url && prof ? { background: VERDE_PROFESSOR } : undefined}
      title={q.url ? undefined : 'Falta a URL do QR code'}
    >
      {nomeTipo(q.tipo)}{q.url ? '' : ': falta a URL'}
    </span>
  )
}

// Tela de escolha, igual à dos encontros: busca, abas por linha e cartões por ano.
export function QrCode({ lista, onOpen }: { lista: QrEtiqueta[]; onOpen: (chave: string) => void }) {
  const projetos = useMemo(() => projetosQr(lista), [lista])
  const [query, setQuery] = useState('')
  const [linha, setLinha] = useState<Aba>('todas')

  const layers = useMemo<GlassSearchLayer[]>(
    () => [
      {
        value: 'projetos',
        label: 'Projetos',
        icon: Icon.grid,
        items: projetos.map((p) => ({
          value: p.chave,
          label: p.nome,
          description: `${idiomaDe(p)}, ${p.etiquetas.map((q) => nomeTipo(q.tipo)).join(', ')}`,
          keywords: [yearOf(p.ano).label, ...p.etiquetas.map((q) => q.prj ?? '')],
          icon: <Dot color={yearOf(p.ano).color} />,
        })),
      },
    ],
    [projetos],
  )

  const fQuery = useDeferredValue(query)
  const fLinha = useDeferredValue(linha)
  const groups = useMemo(() => {
    const q = norm(fQuery.trim())
    const list = projetos.filter(
      (p) => (fLinha === 'todas' || p.linha === fLinha) && (!q || norm(`${p.nome} ${p.etiquetas.map((e) => e.prj ?? '').join(' ')}`).includes(q)),
    )
    return YEARS.map((y) => ({
      year: y,
      items: list
        .filter((p) => yearOf(p.ano).key === y.key)
        .sort((a, b) => alfabetica(b.idioma, a.idioma) || alfabetica(a.nome, b.nome)),
    })).filter((g) => g.items.length)
  }, [projetos, fQuery, fLinha])
  const cabem = useLevas(projetos.length)
  const mostra = useMemo(() => primeiros(groups, cabem), [groups, cabem])

  return (
    <section className="relative isolate min-h-screen w-full pb-20">
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div data-pecas="" className="relative flex flex-col gap-5 pt-6 pb-8 text-ink md:flex-row md:items-end md:justify-between">
          {/* faixa verde atrás do título e da busca, com o quadriculado do QR */}
          <div aria-hidden className="qr-quadros-verde absolute top-0 bottom-0 left-1/2 -z-10 w-screen -translate-x-1/2">
            <div className="year-stripes absolute inset-x-0 bottom-0 h-2" />
          </div>
          <div>
            <h1 className="text-[clamp(1.9rem,4vw,2.75rem)] leading-tight font-bold tracking-tight">QR Code</h1>
            <p className="mt-1 text-[15px] text-ink/75">Toque no projeto para escolher a etiqueta da caixa.</p>
          </div>
          <GlassSearch
            label="Buscar projeto"
            placeholder="Buscar projeto ou PRJ"
            layers={layers}
            limit={6}
            className="w-full text-ink md:w-[380px]"
            onQueryChange={setQuery}
            onAction={(item) => onOpen(item.value)}
            empty="Nenhum projeto com esse nome."
          />
        </div>

        <div className="mt-6"><div className="desliza -mx-5 px-5 md:mx-0 md:px-0">
          <GlassTabs aria-label="Linha" options={LINHAS} value={linha} onValueChange={setLinha} size="lg" highlightClassName="bg-maker" className="tabs-green" />
        </div></div>

        {groups.length === 0 && (
          <p className="mt-16 text-center text-lg text-ink/60">Nenhum projeto encontrado. Confira a busca ou escolha outra linha.</p>
        )}

        <div data-pecas="" className="mt-10 flex flex-col gap-10">
          {mostra.map(({ year, items }) => (
            <div key={year.key} className="grupo" style={{ '--n': items.length } as CSSProperties}>
              <h2 className="flex items-center gap-3 text-[15px] font-semibold text-ink/70">
                <span className="h-2.5 w-8 rounded-full" style={{ background: year.color }} />
                {year.label}
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => (
                  <Flutua key={p.chave} sombra={SOMBRA_LISTA}>
                  <button
                    data-abre={p.chave}
                    type="button"
                    onPointerDown={() => adianta(p)}
                    onClick={() => onOpen(p.chave)}
                    className="tile relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-3xl bg-white p-5 pl-7 text-left shadow-[0_1px_0_rgb(15_26_18/0.06),0_8px_24px_-12px_rgb(15_26_18/0.25)] outline-none focus-visible:ring-4 focus-visible:ring-maker/50"
                  >
                    <span aria-hidden className="listra absolute inset-y-0 left-0 w-4" style={{ background: year.color }} />
                    <span>
                      <span className="block text-[19px] leading-snug font-bold">{p.nome}</span>
                      <span className="block text-[15px] text-ink/55">{[p.linha && NOME_LINHA[p.linha], idiomaDe(p)].filter(Boolean).join(', ')}</span>
                    </span>
                    <span className="mt-3 flex flex-wrap gap-1">
                      {p.etiquetas.map((q) => <Pilula key={q.id} q={q} />)}
                    </span>
                  </button>
                  </Flutua>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Largura da prévia na tela, em px. */
const LARGURA = 360
/** Os introdutórios ("Intro - ...") não levam série. */
const anoDe = (q: QrEtiqueta) => (q.linha === 'Intro' ? 'X' : q.ano)
/** A prévia fica pronta enquanto o dedo ainda está no cartão. */
const adianta = (p: QrProjeto) => {
  const q = p.etiquetas[0]
  if (q?.url.trim()) depoisDoQuadro(() => previewQr({ ...q, ano: anoDe(q) }, 1, Math.round(LARGURA * devicePixelRatio)))
}

// Tela do projeto: escolhe a etiqueta (base, complementar ou professor), as caixas e a quantidade.
export function QrProjetoTela({ projeto, printer, onRefresh, onEdit }: { projeto: QrProjeto; printer: PrinterState; onRefresh: () => void; onEdit?: () => void }) {
  const year = yearOf(projeto.ano)
  const [id, setId] = useState(projeto.etiquetas[0]?.id ?? '')
  const q = projeto.etiquetas.find((x) => x.id === id) ?? projeto.etiquetas[0]

  return (
    <section className="relative isolate flex-1 pb-20">
      {/* faixa da cor do ano, igual à tela dos encontros */}
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[300px] md:h-[340px]" style={{ background: year.color }} />
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div className="pt-6 pb-8 md:pt-10" style={{ color: year.text }}>
          <p className="text-[15px] font-semibold opacity-75">{[year.label, projeto.linha && NOME_LINHA[projeto.linha], idiomaDe(projeto)].filter(Boolean).join(', ')}</p>
          <h1 className="mt-1 text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.02] font-extrabold tracking-tight">{projeto.nome}</h1>
          <p className="mt-1 text-[clamp(1.1rem,2.2vw,1.5rem)] font-semibold opacity-80">Etiqueta QR code da caixa</p>
        </div>
        {q && <Detalhe q={q} projeto={projeto} onPick={setId} printer={printer} onRefresh={onRefresh} onEdit={onEdit} />}
      </div>
    </section>
  )
}

function Detalhe({ q: qBase, projeto, onPick, printer, onRefresh, onEdit }: { q: QrEtiqueta; projeto: QrProjeto; onPick: (id: string) => void; printer: PrinterState; onRefresh: () => void; onEdit?: () => void }) {
  // A série vem da ficha do projeto, mas pode ser trocada aqui para esta impressão (às vezes o pedido é de outra série).
  // Os introdutórios ("Intro - ...") não levam série, e a tela nem mostra o campo para eles.
  const anoDaFicha = anoDe(qBase)
  const [ano, setAno] = useState<string | undefined>(anoDaFicha)
  const q = useMemo(() => ({ ...qBase, ano }), [qBase, ano])
  const numero = /^[1-9]$/.test(ano ?? '') ? parseInt(ano!, 10) : null
  const caixas = Array.from({ length: q.caixas }, (_, i) => i + 1)
  const [picked, setPicked] = useState<number[]>(caixas)
  const [qtd, setQtd] = useState(1)
  const [shown, setShown] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // outra etiqueta do mesmo projeto: as escolhas recomeçam, sem refazer a tela (as abas deslizam até ela)
  const [qual, setQual] = useState(qBase.id)
  if (qual !== qBase.id) {
    setQual(qBase.id)
    setAno(anoDaFicha)
    setPicked(caixas)
    setQtd(1)
    setShown(null)
    setMsg(null)
  }
  const ver = shown ?? picked[0] ?? 1
  const temUrl = !!q.url.trim()
  const desenha = useCallback((px: number) => previewQr(q, ver, px), [q, ver])
  const celular = useCelular()
  const ready = !celular && printer.status === 'ready' && !!printer.device
  const total = picked.length * qtd
  const papel = papelDe(q)
  const tituloQtd = q.caixas > 1 ? 'Etiquetas de cada caixa' : 'Quantas etiquetas'
  const toggle = (c: number) => setPicked((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c].sort((a, b) => a - b)))
  const setQ = (n: number) => setQtd(Math.max(1, Math.min(MAX, Math.round(n) || 1)))
  const pode = ready && temUrl && picked.length > 0

  async function send(lista: number[], n: number, what: string, teste = false) {
    setMsg(null)
    if (!printer.device) throw new Error('sem impressora')
    try {
      const caixas = q.caixas > 1 ? ` · ${lista.length === 1 ? 'Caixa' : 'Caixas'} ${lista.map((c) => `${c}/${q.caixas}`).join(', ')}` : ''
      await imprimirZpl(printer.device, {
        tipo: 'qrcode', descricao: `${projeto.nome} · ${nomeTipo(q.tipo)}${caixas}`, projeto: q.idioma === 'en' ? nomeEmPortugues(projeto.nome) : projeto.nome, linha: q.linha,
        itens: lista.map((c) => ({ nome: q.caixas > 1 ? `${nomeTipo(q.tipo)}, caixa ${c}/${q.caixas}` : nomeTipo(q.tipo), quantidade: n })), teste,
      }, lista.map((c) => buildQrZpl(q, c, n)).join('\n'))
      setMsg({ ok: true, text: what })
    } catch (err) {
      onRefresh()
      setMsg({ ok: false, text: 'A impressora não recebeu. Confira se a ponte de impressão está ligada e tente de novo.' })
      throw err
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
      <GlassCard tint={0.5} className="rounded-[32px] p-6 lg:sticky lg:top-6">
        <p className="text-sm font-semibold text-ink/70">Como vai sair</p>
        <div className="mt-4 flex justify-center rounded-3xl bg-paper/80 p-6">
          {temUrl ? (
            <Previa desenha={desenha} largura={LARGURA} razao={QR_TAMANHOS[q.tamanho].w / QR_TAMANHOS[q.tamanho].h} alt={`Etiqueta QR: ${q.nome}, ${nomeTipo(q.tipo)}, caixa ${ver} de ${q.caixas}`} className="w-full max-w-[360px] rounded-xl shadow-[0_12px_30px_-8px_rgb(15_26_18/0.35)]" />
          ) : (
            <p className="py-10 text-center text-[15px] font-semibold text-alert">A ficha do Prático não tem a URL do QR code desta etiqueta.</p>
          )}
        </div>
        <p className="mt-3 flex items-center gap-2.5 rounded-2xl bg-paper px-4 py-3 text-[15px] font-semibold">
          <span className="h-4 w-6 shrink-0 rounded-[5px] ring-1 ring-ink/20" style={{ background: papel === 'verde' ? VERDE_PROFESSOR : '#fff' }} />
          Coloque na ZT231 o rolo {papel} de {QR_TAMANHOS[q.tamanho].nome}.
        </p>
        <p className="mt-3 text-sm text-ink/60">{temUrl ? <>QR: <span className="break-all">{q.url}</span></> : 'Sem URL'}{q.prj ? ` (${q.prj} no Prático)` : ''}. Escuridão {escuridaoQr(q)}.</p>
      </GlassCard>

      <GlassCard material="tinted" tint={0.9} className="bg-white rounded-[32px] p-6 md:p-8">
        <h2 className="text-lg font-bold">Qual etiqueta</h2>
        <div className="mt-3"><div className="desliza -mx-6 px-6 md:mx-0 md:px-0">
          <GlassTabs
            aria-label="Qual etiqueta"
            size="lg"
            options={projeto.etiquetas.map((e) => ({ value: e.id, label: nomeTipo(e.tipo) }))}
            value={q.id}
            onValueChange={onPick}
            highlightClassName="bg-maker"
            className="tabs-green"
          />
        </div></div>

        {!temUrl ? (
          <div className="mt-6 flex flex-col items-start gap-4">
            <p className="text-[15px]">Para imprimir, alguém precisa pôr a URL do QR code desta etiqueta em Configurações, aba QR Code.</p>
            {onEdit && <GlassButton material="tinted" className="bg-maker text-ink" onClick={onEdit}>Abrir Configurações</GlassButton>}
          </div>
        ) : (
          <>
            {qBase.linha !== 'Intro' && (
              <>
            <h2 className="mt-8 text-lg font-bold">Série na etiqueta</h2>
            <p className="mt-1 text-sm text-ink/60">Aperte no número e digite. “ano” ou “grade” aparece sozinho conforme o idioma.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className={numero ? '' : 'opacity-45'}>
                <QtyNumber value={numero ?? (parseInt(qBase.ano ?? '', 10) || 5)} onChange={(n) => setAno(String(Math.max(1, Math.min(9, Math.round(n) || 1))))} min={1} max={9} label="Série da etiqueta" />
              </div>
              {([['G5', 'Ed. Infantil'], ['EM', 'Ensino médio'], ['X', 'Sem série']] as const).map(([k, nome]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={ano === k}
                  onClick={() => setAno(k)}
                  className={`pill rounded-full px-3.5 py-1.5 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-maker ${ano === k ? 'bg-maker text-ink shadow-[0_4px_12px_-4px_rgb(57_223_24/0.7)]' : 'bg-paper text-ink/55 ring-1 ring-ink/10 hover:text-ink'}`}
                >
                  {nome}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-ink/60">Na etiqueta: <b>{anoQr(ano, q.idioma) || 'sem série'}</b>{ano !== qBase.ano ? ' (trocada só para esta impressão)' : ''}.</p>
              </>
            )}

            {q.tamanho === '60x40' && <Posicao60x40 className="mt-8" />}

            {/* com uma caixa só não há o que escolher */}
            {q.caixas > 1 && (<>
            <h2 className="mt-8 text-lg font-bold">Caixas</h2>
            <p className="mt-1 text-sm text-ink/60">Aperte para tirar ou pôr uma caixa.</p>
            <div className="mt-2 flex flex-wrap gap-1.5" onMouseLeave={() => setShown(null)}>
              {caixas.map((c) => {
                const on = picked.includes(c)
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(c)}
                    onMouseEnter={() => setShown(c)}
                    onFocus={() => setShown(c)}
                    onBlur={() => setShown(null)}
                    className={`pill rounded-full px-3.5 py-1.5 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-maker ${on ? 'bg-maker text-ink shadow-[0_4px_12px_-4px_rgb(57_223_24/0.7)]' : 'bg-paper text-ink/55 ring-1 ring-ink/10 hover:text-ink'}`}
                  >
                    Caixa {c}/{q.caixas}
                  </button>
                )
              })}
            </div>
            </>)}

            <h2 className="mt-8 text-lg font-bold">{tituloQtd}</h2>
            <p className="mt-1 text-sm text-ink/60">Aperte no número para digitar.</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <QtyNumber value={qtd} onChange={setQ} max={MAX} label={tituloQtd} />
              <div className="min-w-[200px] flex-1">
                <RangeSlider value={Math.min(qtd, 100)} onChange={setQ} min={1} max={100} step={1} label={q.caixas > 1 ? 'Etiquetas de cada caixa' : 'Quantidade de etiquetas'} color="#39df18" startIcon="none" endIcon="none" />
              </div>
            </div>

            <p className="mt-6 rounded-2xl bg-mint/60 px-4 py-3 text-[15px]">
              {picked.length === 0 ? 'Escolha pelo menos uma caixa.' : <><b className="text-lg">{total}</b> {total === 1 ? 'etiqueta' : 'etiquetas'}, uma por linha do rolo.</>}
            </p>

            {!ready && (
              <p className="mt-4 text-[15px] font-semibold text-alert">
                {avisoImpressora(printer, celular)}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-4">
              <GlassButton
                size="lg"
               
                
                disabled={!pode}
                onClick={() => send([picked[0]], 1, `Teste enviado: 1 etiqueta${q.caixas > 1 ? ` da caixa ${picked[0]}/${q.caixas}` : ""}. Se saiu certo, deslize para imprimir tudo.`, true).catch(() => {})}
              >
                Testar 1 etiqueta
              </GlassButton>
              <GlassSlideToConfirm
                size="lg"
                disabled={!pode}
                fillClassName="bg-maker text-ink"
                onConfirm={() => send(picked, qtd, `${total} ${total === 1 ? 'etiqueta enviada' : 'etiquetas enviadas'} para a ZT231.`)}
                pendingLabel="Enviando…"
                successLabel="Enviado"
                errorLabel="Não foi"
                resetAfter={2500}
                shimmer={false}
                icon={Icon.printer}
              >
                {`Deslize para imprimir ${total}`}
              </GlassSlideToConfirm>
            </div>
          </>
        )}
        {msg && <p role="status" className={`cresce mt-4 text-[15px] font-semibold ${msg.ok ? 'text-maker-deep' : 'text-alert'}`}>{msg.text}</p>}
      </GlassCard>
    </div>
  )
}
