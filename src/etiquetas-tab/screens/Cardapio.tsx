/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Cardapio.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useDeferredValue, useMemo, useState, type CSSProperties } from 'react'
import { GlassTabs } from '../components/liquid-glass/glass-tabs'
import { GlassSearch, type GlassSearchLayer } from '../components/liquid-glass/glass-search'
import { alfabetica, CORES_ETIQUETA, ehClass, itensDe, norm, type Project } from '../lib/store'
import { primeiros, YEARS, yearOf } from '../lib/years'
import { adiantaProjeto } from './Projeto'
import { Flutua, Icon, SOMBRA_LISTA, useLevas } from '../ui'

type Linha = 'todas' | 'Intro' | 'L1' | 'L2' | 'L3' | 'Class'
const LINHAS: { value: Linha; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'Intro', label: 'Intro' },
  { value: 'L1', label: 'Linha 1' },
  { value: 'L2', label: 'Linha 2' },
  { value: 'L3', label: 'Linha 3' },
  { value: 'Class', label: 'Class' },
]

function Dot({ color }: { color: string }) {
  return <span className="size-3 shrink-0 rounded-full" style={{ background: color }} />
}

export function Cardapio({ projects, onOpen }: { projects: Project[]; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const [linha, setLinha] = useState<Linha>('todas')

  const layers = useMemo<GlassSearchLayer[]>(
    () => [
      {
        value: 'projetos',
        label: 'Projetos',
        icon: Icon.grid,
        items: projects.map((p) => ({
          value: p.id,
          label: p.pt,
          description: p.en,
          keywords: [p.en, yearOf(p.ano).label],
          icon: <Dot color={yearOf(p.ano).color} />,
        })),
      },
    ],
    [projects],
  )

  // a lista é refeita depois da animação das abas e da busca, para elas não travarem
  const fQuery = useDeferredValue(query)
  const fLinha = useDeferredValue(linha)
  const groups = useMemo(() => {
    const q = norm(fQuery.trim())
    const list = projects.filter(
      (p) => (fLinha === 'todas' || p.linha === fLinha) && (!q || norm(p.pt).includes(q) || norm(p.en).includes(q)),
    )
    return YEARS.map((y) => ({
      year: y,
      items: list.filter((p) => yearOf(p.ano).key === y.key).sort((a, b) => alfabetica(a.pt, b.pt)),
    })).filter((g) => g.items.length)
  }, [projects, fQuery, fLinha])
  const cabem = useLevas(projects.length)
  const mostra = useMemo(() => primeiros(groups, cabem), [groups, cabem])

  return (
    <section className="relative isolate min-h-screen w-full pb-20">
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
      <div data-pecas="" className="relative flex flex-col gap-5 pt-6 pb-8 text-ink md:flex-row md:items-end md:justify-between">
        {/* faixa verde atrás do título e da busca: é o fundo que o vidro da busca dobra */}
        <div aria-hidden className="absolute top-0 bottom-0 left-1/2 -z-10 w-screen -translate-x-1/2 bg-maker">
          <div className="year-stripes absolute inset-x-0 bottom-0 h-2" />
        </div>
        <div>
          <h1 className="text-[clamp(1.9rem,4vw,2.75rem)] leading-tight font-bold tracking-tight">Projetos</h1>
          <p className="mt-1 text-[15px] text-ink/75">Toque no projeto para escolher o que imprimir.</p>
        </div>
        <GlassSearch
          label="Buscar projeto"
          placeholder="Buscar em português ou inglês"
          layers={layers}
          limit={6}
          className="w-full text-ink md:w-[380px]"
          onQueryChange={setQuery}
          onAction={(item) => onOpen(item.value)}
          empty="Nenhum projeto com esse nome."
        />
      </div>

      {/* no celular as abas deslizam para o lado, sem vazar da tela */}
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
                <Flutua key={p.id} sombra={SOMBRA_LISTA}>
                <button
                  data-abre={p.id}
                  type="button"
                  onPointerDown={() => adiantaProjeto(p)}
                  onClick={() => onOpen(p.id)}
                  className="tile relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-3xl bg-white p-5 pl-7 text-left shadow-[0_1px_0_rgb(15_26_18/0.06),0_8px_24px_-12px_rgb(15_26_18/0.25)] outline-none focus-visible:ring-4 focus-visible:ring-maker/50"
                >
                  <span aria-hidden className="listra absolute inset-y-0 left-0 w-4" style={{ background: year.color }} />
                  <span>
                    <span className="block text-[19px] leading-snug font-bold">{p.pt}</span>
                    <span className="block text-[15px] text-ink/55">{p.en || (p.linha === 'Class' ? 'Class' : '')}</span>
                  </span>
                  <span className="mt-3 flex flex-wrap gap-1">
                    {p.cor && CORES_ETIQUETA[p.cor] && (
                      <span className="mr-1 flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[13px] font-semibold text-ink/80" style={{ background: CORES_ETIQUETA[p.cor].hex }}>
                        etiqueta {CORES_ETIQUETA[p.cor].nome}
                      </span>
                    )}
                    {itensDe(p).length === 0 && <span className="text-sm text-alert">{ehClass(p) ? 'Sem etiquetas cadastradas' : 'Sem encontros cadastrados'}</span>}
                    {ehClass(p) ? (
                      <span className="self-center text-[13px] font-semibold text-ink/60">{itensDe(p).length} etiquetas de caixa</span>
                    ) : (
                      p.encontros.map((e) => (
                        <span key={e} className="min-w-7 rounded-full bg-paper px-2 py-0.5 text-center text-[13px] font-semibold text-ink/75">{e}</span>
                      ))
                    )}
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
