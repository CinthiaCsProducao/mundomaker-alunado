/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Projeto.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { startTransition, useCallback, useEffect, useState } from 'react'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassCard } from '../components/liquid-glass/glass-card'
import { GlassSlideToConfirm } from '../components/liquid-glass/glass-slide-to-confirm'
import { GlassTabs } from '../components/liquid-glass/glass-tabs'
import { RangeSlider } from '../components/liquid-glass/controls/RangeSlider'
import { imprimirZpl } from '../lib/historico'
import { CORES_ETIQUETA, ehClass, itensDe, type Project } from '../lib/store'
import { yearOf } from '../lib/years'
import { buildClassZpl, buildEncontroZpl, escuridaoDe, previewClass, previewLabel, RAZAO } from '../lib/zpl'
import { depoisDoQuadro, Icon, Previa, QtyNumber, type PrinterState, avisoImpressora } from '../ui'
import { useCelular } from '../lib/celular'

type Modo = 'todos' | 'escolher'
const MAX = 500
/** Largura da prévia na tela, em px. */
const LARGURA = 340
function desenhaItem(project: Project, k: string, px: number) {
  if (!ehClass(project)) return previewLabel(project, k, px)
  const t = project.etiquetas?.[+k]
  return previewClass(project, t?.caixa ?? '', t?.item ?? '', px)
}
/** A prévia fica pronta enquanto o dedo ainda está no cartão: a tela abre sem esperar o desenho. */
export const adiantaProjeto = (p: Project) => depoisDoQuadro(() => desenhaItem(p, itensDe(p)[0]?.key ?? '1', Math.round(LARGURA * devicePixelRatio)))

export function Projeto({ project, printer, onRefresh, onEdit }: { project: Project; printer: PrinterState; onRefresh: () => void; onEdit?: () => void }) {
  const year = yearOf(project.ano)
  const classe = ehClass(project)
  // Class: uma etiqueta por caixa (e desafio); as outras linhas: encontros, só o número.
  const itens = itensDe(project)
  const keys = itens.map((i) => i.key)
  const item = (k: string) => itens.find((i) => i.key === k)
  const t = classe
    ? { todos: 'Todas as etiquetas', aperte: 'Aperte nas etiquetas que quer imprimir.', cada: 'Quantidade de cada etiqueta', por: 'Quantas de cada', detalhe: 'Detalhe: quantidade de cada', um: 'Escolha pelo menos uma etiqueta.', sing: 'etiqueta de caixa', plur: 'etiquetas de caixa', vazio: 'Este projeto ainda não tem etiquetas de caixa cadastradas.' }
    : { todos: 'Todos os encontros', aperte: 'Aperte nos encontros que quer imprimir.', cada: 'Quantidade de cada encontro', por: 'Etiquetas por encontro', detalhe: 'Detalhe: quantidade por encontro', um: 'Escolha pelo menos um encontro.', sing: 'encontro', plur: 'encontros', vazio: 'Este projeto ainda não tem encontros cadastrados.' }
  const cor = project.cor ? CORES_ETIQUETA[project.cor] : null
  const [modo, setModo] = useState<Modo>('todos')
  const [picked, setPicked] = useState<string[]>([])
  const [qtd, setQtd] = useState(20)
  const [shown, setShown] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [detalhe, setDetalhe] = useState(false)
  // só abre espaço aos poucos quando a pessoa troca; na abertura da tela já está no lugar
  const [trocou, setTrocou] = useState(false)
  const [per, setPer] = useState<Record<string, number>>({})
  // Class: as etiquetas são guardadas pela posição; se a lista mudar (Configurações), a escolha antiga não vale mais.
  const listaClass = classe ? JSON.stringify(project.etiquetas ?? []) : ''
  useEffect(() => {
    setPicked([])
    setPer({})
  }, [listaClass])

  const chosen = modo === 'todos' ? keys : keys.filter((e) => picked.includes(e))
  const qtyOf = (e: string) => (detalhe ? (per[e] ?? qtd) : qtd)
  const jobs = chosen.map((e) => ({ e, n: qtyOf(e) })).filter((j) => j.n > 0)
  const total = jobs.reduce((s, j) => s + j.n, 0)
  const linhas = jobs.reduce((s, j) => s + Math.ceil(j.n / 2), 0)
  const celular = useCelular()
  const ready = !celular && printer.status === 'ready' && !!printer.device
  const previewEnc = shown ?? chosen[0] ?? keys[0] ?? '1'
  const desenha = useCallback((px: number) => desenhaItem(project, previewEnc, px), [project, previewEnc])

  const setQ = (n: number) => setQtd(Math.max(1, Math.min(MAX, Math.round(n) || 1)))
  const toggle = (e: string) => setPicked((l) => (l.includes(e) ? l.filter((x) => x !== e) : [...l, e]))
  const setPerQ = (e: string, n: number) => setPer((m) => ({ ...m, [e]: Math.max(0, Math.min(MAX, Math.round(n) || 0)) }))

  async function send(list: { e: string; n: number }[], what: string, teste = false) {
    setMsg(null)
    if (!printer.device) throw new Error('sem impressora')
    const zpl = list.map((j) => {
      if (!classe) return buildEncontroZpl(project, j.e, j.n)
      const et = project.etiquetas?.[+j.e]
      return buildClassZpl(project, et?.caixa ?? '', et?.item ?? '', j.n)
    }).join('\n')
    try {
      const nome = (k: string) => item(k)?.nome ?? k
      const quais = classe ? list.map((j) => nome(j.e)).join(', ') : `${list.length === 1 ? 'Encontro' : 'Encontros'} ${list.map((j) => j.e).join(', ')}`
      await imprimirZpl(printer.device, { tipo: 'projeto', descricao: `${project.pt} · ${quais}`, projeto: project.pt, linha: project.linha, itens: list.map((j) => ({ nome: nome(j.e), quantidade: j.n })), teste }, zpl)
      setMsg({ ok: true, text: what })
    } catch (err) {
      onRefresh()
      setMsg({ ok: false, text: 'A impressora não recebeu. Confira se a ponte de impressão está aberta e tente de novo.' })
      throw err
    }
  }

  return (
    <section className="relative isolate flex-1 pb-20">
      {/* faixa da cor do ano: é o fundo que o vidro do painel dobra */}
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[300px] md:h-[340px]" style={{ background: year.color }} />
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div className="pt-6 pb-8 md:pt-10" style={{ color: year.text }}>
          <p className="text-[15px] font-semibold opacity-75">{[year.label, project.linha?.replace(/^L(\d)$/, 'Linha $1')].filter(Boolean).join(', ')}</p>
          <h1 className="mt-1 text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.02] font-extrabold tracking-tight">{project.pt}</h1>
          <p className="mt-1 text-[clamp(1.1rem,2.2vw,1.5rem)] font-semibold opacity-80">{project.en}</p>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
          {/* prévia */}
          <GlassCard tint={0.5} className="rounded-[32px] p-6 lg:sticky lg:top-6">
            <p className="text-sm font-semibold text-ink/70">Como vai sair</p>
            <div className="mt-4 flex justify-center rounded-3xl bg-paper/80 p-6">
              <Previa desenha={desenha} largura={LARGURA} razao={classe ? RAZAO.class : RAZAO.encontro} alt={`Etiqueta: ${item(previewEnc)?.nome ?? ''}`} className="w-full max-w-[340px] rounded-xl bg-white shadow-[0_12px_30px_-8px_rgb(15_26_18/0.35)]" />
            </div>
            <p className="mt-4 text-sm text-ink/60">{item(previewEnc)?.nome}. Transferência térmica, velocidade mínima, escuridão {escuridaoDe(project)}.</p>
            {cor && (
              <p className="mt-3 flex items-center gap-2.5 rounded-2xl bg-paper px-4 py-3 text-[15px] font-semibold">
                <span className="size-5 shrink-0 rounded-md ring-1 ring-ink/15" style={{ background: cor.hex }} />
                Use o rolo de etiqueta {cor.nome}{project.linha === 'Class' ? ' de 50 × 25 mm' : ''}.
              </p>
            )}
          </GlassCard>

          {/* opções */}
          <GlassCard material="tinted" tint={0.9} className="bg-white rounded-[32px] p-6 md:p-8">
            {keys.length === 0 ? (
              <div className="flex flex-col items-start gap-4">
                <p className="text-lg font-semibold">{t.vazio}</p>
                {onEdit && <GlassButton material="tinted" className="bg-maker text-ink" onClick={onEdit}>Cadastrar em Configurações</GlassButton>}
              </div>
            ) : (
              <>
                <h2 className="text-lg font-bold">O que imprimir</h2>
                <div className="mt-3">
                  <GlassTabs
                    aria-label="O que imprimir"
                    size="lg"
                    options={[
                      { value: 'todos', label: `${t.todos} (${keys.length})` },
                      { value: 'escolher', label: 'Escolher' },
                    ]}
                    value={modo}
                    onValueChange={(v) => startTransition(() => { setModo(v); setShown(null) })}
                    highlightClassName="bg-maker" className="tabs-green"
                  />
                </div>

                <p className="mt-4 text-sm text-ink/60">
                  {modo === 'todos' ? 'Todos vão ser impressos.' : t.aperte}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5" onMouseLeave={() => setShown(null)}>
                  {keys.map((e) => {
                    const on = modo === 'todos' || picked.includes(e)
                    return (
                      <button
                        key={e}
                        type="button"
                        aria-pressed={on}
                        onClick={() => modo === 'escolher' && toggle(e)}
                        onMouseEnter={() => setShown(e)}
                        onFocus={() => setShown(e)}
                        onBlur={() => setShown(null)}
                        className={`pill min-w-11 rounded-full px-3.5 py-1.5 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-maker ${
                          modo === 'todos'
                            ? 'cursor-default bg-mint text-maker-deep'
                            : on
                              ? 'bg-maker text-ink shadow-[0_4px_12px_-4px_rgb(57_223_24/0.7)]'
                              : 'bg-paper text-ink/55 ring-1 ring-ink/10 hover:text-ink'
                        }`}
                      >
                        {item(e)?.curto}
                      </button>
                    )
                  })}
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold">{detalhe ? t.cada : t.por}</h2>
                  <button
                    type="button"
                    aria-expanded={detalhe}
                    onClick={() => {
                      if (!detalhe) setPer(Object.fromEntries(keys.map((e) => [e, qtd])))
                      setDetalhe(!detalhe)
                      setTrocou(true)
                    }}
                    className="pill rounded-full px-3 py-1.5 text-sm font-semibold text-maker-deep ring-1 ring-maker/30 hover:bg-mint"
                  >
                    {detalhe ? 'Mesma quantidade para todos' : t.detalhe}
                  </button>
                </div>

                {detalhe ? (
                  <ul className="cresce mt-3 divide-y divide-ink/8 rounded-2xl bg-paper px-4">
                    {chosen.length === 0 && <li className="py-3 text-[15px] text-ink/60">{t.um}</li>}
                    {chosen.map((e) => (
                      <li key={e} className="flex items-center justify-between gap-3 py-2" onMouseEnter={() => setShown(e)}>
                        <span className="font-semibold">{item(e)?.nome}</span>
                        <span className="flex items-center gap-1.5">
                          <button type="button" aria-label={`Menos 2: ${item(e)?.nome}`} onClick={() => setPerQ(e, qtyOf(e) - 2)} className="step">{Icon.minus}</button>
                          <input
                            inputMode="numeric"
                            aria-label={`Quantidade: ${item(e)?.nome}`}
                            value={qtyOf(e)}
                            onChange={(ev) => setPerQ(e, +ev.target.value.replace(/\D/g, ''))}
                            onFocus={(ev) => ev.target.select()}
                            className="h-9 w-14 rounded-xl bg-white text-center text-[17px] font-bold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-maker"
                          />
                          <button type="button" aria-label={`Mais 2: ${item(e)?.nome}`} onClick={() => setPerQ(e, qtyOf(e) + 2)} className="step">{Icon.plus}</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className={`${trocou ? 'cresce ' : ''}mt-3 flex flex-wrap items-center gap-4`}>
                    <QtyNumber value={qtd} onChange={setQ} label={t.por} />
                    <div className="min-w-[200px] flex-1">
                      <RangeSlider value={Math.min(qtd, 100)} onChange={setQ} min={2} max={100} step={2} label={t.por} color="#39df18" startIcon="none" endIcon="none" />
                    </div>
                  </div>
                )}

                <p className="mt-6 rounded-2xl bg-mint/60 px-4 py-3 text-[15px]">
                  {jobs.length === 0 ? (
                    t.um
                  ) : (
                    <>
                      <b className="text-lg">{total}</b> etiquetas de {jobs.length} {jobs.length === 1 ? t.sing : t.plur}, em {linhas} linhas do rolo.
                    </>
                  )}
                </p>

                {!ready && (
                  <p className="mt-4 text-[15px] font-semibold text-alert">
                    {avisoImpressora(printer, celular)}
                  </p>
                )}

                <div className="mt-6 flex flex-col gap-4">
                  <GlassButton
                    size="lg"
                   
                    
                    disabled={!ready || jobs.length === 0}
                    onClick={() => send([{ e: jobs[0].e, n: 2 }], `Teste enviado: 2 etiquetas de ${item(jobs[0].e)?.nome}. Se saiu certo, deslize para imprimir tudo.`, true).catch(() => {})}
                  >
                    Testar 2 etiquetas
                  </GlassButton>
                  <GlassSlideToConfirm
                    size="lg"
                    disabled={!ready || jobs.length === 0}
                    fillClassName="bg-maker text-ink"
                    onConfirm={() => send(jobs, `${total} etiquetas enviadas para a ZT231.`)}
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

                {msg && (
                  <p role="status" className={`cresce mt-4 text-[15px] font-semibold ${msg.ok ? 'text-maker-deep' : 'text-alert'}`}>{msg.text}</p>
                )}
              </>
            )}
          </GlassCard>
        </div>
      </div>
    </section>
  )
}
