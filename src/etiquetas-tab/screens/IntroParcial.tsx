/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/IntroParcial.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useCallback, useState } from 'react'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassCard } from '../components/liquid-glass/glass-card'
import { GlassSlideToConfirm } from '../components/liquid-glass/glass-slide-to-confirm'
import { GlassTabs } from '../components/liquid-glass/glass-tabs'
import { GlassInput } from '../components/liquid-glass/glass-input'
import { RangeSlider } from '../components/liquid-glass/controls/RangeSlider'
import { imprimirZpl } from '../lib/historico'
import { buildIntroZpl, INTROS, previewIntro, RAZAO_INTRO, TEXTO_INTRO, type IdiomaIntro } from '../lib/intro'
import { QR_PEQUENA } from '../lib/qr'
import { Icon, Posicao60x40, Previa, QtyNumber, type PrinterState, avisoImpressora } from '../ui'
import { useCelular } from '../lib/celular'

/** Projetos numa caixa e etiquetas por vez. */
const MAX_PROJETOS = 999
const MAX = 200
const entre = (n: number, max: number) => Math.max(1, Math.min(max, Math.round(n) || 1))

/** Etiqueta 60 × 40 mm da caixa dos introdutórios que vão em parte: nome do projeto e quantos projetos vão, em português ou inglês. */
export function IntroParcial({ printer, onRefresh }: { printer: PrinterState; onRefresh: () => void }) {
  const [idioma, setIdioma] = useState<IdiomaIntro>('pt')
  const [nome, setNome] = useState(INTROS[0].pt)
  const [projetos, setProjetos] = useState(5)
  const [vias, setVias] = useState(1)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const celular = useCelular()
  const ready = !celular && printer.status === 'ready' && !!printer.device
  const pode = ready && !!nome.trim()
  const t = TEXTO_INTRO[idioma]
  const desenha = useCallback((px: number) => previewIntro({ nome, qtd: projetos, idioma }, px), [nome, projetos, idioma])

  const trocaIdioma = (para: IdiomaIntro) => {
    // os nomes prontos trocam de idioma junto; o que foi digitado fica como está
    const pronto = INTROS.find((p) => p[idioma] === nome.trim())
    if (pronto) setNome(pronto[para])
    setIdioma(para)
  }

  async function send(n: number, what: string, teste = false) {
    setMsg(null)
    if (!printer.device) throw new Error('sem impressora')
    try {
      const zpl = await buildIntroZpl({ nome, qtd: projetos, idioma }, n)
      // o histórico guarda o nome em português; o que foi digitado fica como está
      const projeto = INTROS.find((p) => p[idioma] === nome.trim())?.pt ?? nome.trim()
      const caixa = `Caixa com ${projetos} ${TEXTO_INTRO.pt[projetos === 1 ? 'um' : 'mais']}`
      await imprimirZpl(printer.device, { tipo: 'intro_parcial', descricao: `${projeto} · ${caixa}${idioma === 'en' ? ' · inglês' : ''}`, projeto, linha: 'Intro', itens: [{ nome: caixa, quantidade: n }], teste }, zpl)
      setMsg({ ok: true, text: what })
    } catch (err) {
      onRefresh()
      setMsg({ ok: false, text: 'A impressora não recebeu. Confira se a ponte de impressão está ligada e tente de novo.' })
      throw err
    }
  }

  return (
    <section className="relative isolate flex-1 pb-20">
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[260px] bg-maker md:h-[300px]" />
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div className="pt-6 pb-8 text-ink md:pt-10">
          <p className="text-[15px] font-semibold">Etiqueta 60 × 40 mm</p>
          <h1 className="mt-1 text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.02] font-extrabold tracking-tight">Intro Parcial</h1>
          <p className="mt-1 text-[clamp(1.1rem,2.2vw,1.5rem)] font-semibold">Escolha o projeto e quantos vão na caixa</p>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
          <GlassCard tint={0.5} className="rounded-[32px] p-6 lg:sticky lg:top-6">
            <p className="text-sm font-semibold text-ink/70">Como vai sair</p>
            <div className="mt-4 flex justify-center rounded-3xl bg-paper/80 p-6">
              <Previa
                desenha={desenha}
                largura={380}
                razao={RAZAO_INTRO}
                alt={`Etiqueta: ${nome.trim() || 'sem nome'}, ${projetos} ${projetos === 1 ? t.um : t.mais}. ${t.frase.join(' ')}. Logo Mundo Maker`}
                className="w-full max-w-[380px] rounded-xl bg-white shadow-[0_12px_30px_-8px_rgb(15_26_18/0.35)]"
              />
            </div>
            <p className="mt-3 flex items-center gap-2.5 rounded-2xl bg-paper px-4 py-3 text-[15px] font-semibold">
              <span className="h-4 w-6 shrink-0 rounded-[5px] bg-white ring-1 ring-ink/20" />
              Coloque na ZT231 o rolo branco de 60 × 40 mm.
            </p>
            <p className="mt-3 text-sm text-ink/60">Transferência térmica, velocidade mínima, escuridão {QR_PEQUENA.escuridao}.</p>
          </GlassCard>

          <GlassCard material="tinted" tint={0.9} className="bg-white rounded-[32px] p-6 md:p-8">
            <h2 className="text-lg font-bold">Qual projeto</h2>
            <GlassTabs
              aria-label="Idioma da etiqueta"
              size="lg"
              className="tabs-green mt-3"
              highlightClassName="bg-maker"
              options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'Inglês' }]}
              value={idioma}
              onValueChange={trocaIdioma}
            />
            <div className="mt-4 flex flex-wrap gap-2">
              {INTROS.map((p) => {
                const n = p[idioma], on = n === nome.trim()
                return (
                  <button
                    key={p.pt}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setNome(n)}
                    className={`pill rounded-full px-4 py-2 text-[15px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-maker ${on ? 'bg-maker text-ink shadow-[0_4px_12px_-4px_rgb(57_223_24/0.7)]' : 'bg-paper text-ink/65 ring-1 ring-ink/10 hover:text-ink'}`}
                  >
                    {n}
                  </button>
                )
              })}
            </div>
            <Field className="mt-4 flex flex-col gap-1.5">
              <FieldLabel className="px-1 text-sm font-semibold text-ink/75">Nome na etiqueta (para outro projeto, digite aqui)</FieldLabel>
              <GlassInput material="tinted" className="w-full bg-white" value={nome} onValueChange={(v: string) => setNome(v)} maxLength={60} clearLabel="Limpar" clearable />
            </Field>

            <h2 className="mt-8 text-lg font-bold">Quantos projetos vão na caixa</h2>
            <p className="mt-1 text-sm text-ink/60">É o número que sai na etiqueta. Aperte nele para digitar.</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <QtyNumber value={projetos} onChange={(n) => setProjetos(entre(n, MAX_PROJETOS))} max={MAX_PROJETOS} label="Projetos na caixa" />
              <div className="min-w-[200px] flex-1">
                <RangeSlider value={Math.min(projetos, 30)} onChange={(n) => setProjetos(entre(n, MAX_PROJETOS))} min={1} max={30} step={1} label="Projetos na caixa" color="#39df18" startIcon="none" endIcon="none" />
              </div>
            </div>

            <h2 className="mt-8 text-lg font-bold">Quantas etiquetas imprimir</h2>
            <p className="mt-1 text-sm text-ink/60">Todas iguais, uma por linha do rolo.</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <QtyNumber value={vias} onChange={(n) => setVias(entre(n, MAX))} max={MAX} label="Etiquetas para imprimir" />
              <div className="min-w-[200px] flex-1">
                <RangeSlider value={Math.min(vias, 50)} onChange={(n) => setVias(entre(n, MAX))} min={1} max={50} step={1} label="Etiquetas para imprimir" color="#39df18" startIcon="none" endIcon="none" />
              </div>
            </div>

            <Posicao60x40 className="mt-6" />

            {!nome.trim() && <p className="cresce mt-4 text-[15px] font-semibold text-alert">Digite o nome do projeto para imprimir.</p>}
            {!ready && <p className="mt-4 text-[15px] font-semibold text-alert">{avisoImpressora(printer, celular)}</p>}

            <div className="mt-6 flex flex-col gap-4">
              <GlassButton size="lg" disabled={!pode} onClick={() => send(1, 'Teste enviado: 1 etiqueta. Se saiu certa, deslize para imprimir tudo.', true).catch(() => {})}>
                Testar 1 etiqueta
              </GlassButton>
              <GlassSlideToConfirm
                size="lg"
                disabled={!pode}
                fillClassName="bg-maker text-ink"
                onConfirm={() => send(vias, `${vias} ${vias === 1 ? 'etiqueta enviada' : 'etiquetas enviadas'} para a ZT231.`)}
                pendingLabel="Enviando…"
                successLabel="Enviado"
                errorLabel="Não foi"
                resetAfter={2500}
                shimmer={false}
                icon={Icon.printer}
              >
                {`Deslize para imprimir ${vias}`}
              </GlassSlideToConfirm>
            </div>
            {msg && <p role="status" className={`cresce mt-4 text-[15px] font-semibold ${msg.ok ? 'text-maker-deep' : 'text-alert'}`}>{msg.text}</p>}
          </GlassCard>
        </div>
      </div>
    </section>
  )
}
