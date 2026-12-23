/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Gesso.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useState } from 'react'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassCard } from '../components/liquid-glass/glass-card'
import { GlassSlideToConfirm } from '../components/liquid-glass/glass-slide-to-confirm'
import { RangeSlider } from '../components/liquid-glass/controls/RangeSlider'
import { imprimirZpl } from '../lib/historico'
import { buildGessoZpl, previewGesso, RAZAO } from '../lib/zpl'
import { Icon, Previa, QtyNumber, type PrinterState, avisoImpressora } from '../ui'
import { useCelular } from '../lib/celular'

const MAX = 500

// Etiqueta fixa: "Pó de Gesso - 1kg" + logo Maker, 40 × 25 mm como a de Encontro.
export function Gesso({ printer, onRefresh }: { printer: PrinterState; onRefresh: () => void }) {
  const [qtd, setQtd] = useState(20)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const celular = useCelular()
  const ready = !celular && printer.status === 'ready' && !!printer.device
  const setQ = (n: number) => setQtd(Math.max(1, Math.min(MAX, Math.round(n) || 1)))

  async function send(n: number, what: string, teste = false) {
    setMsg(null)
    if (!printer.device) throw new Error('sem impressora')
    try {
      await imprimirZpl(printer.device, { tipo: 'gesso', descricao: 'Pó de Gesso 1 kg', itens: [{ nome: 'Pó de Gesso 1 kg', quantidade: n }], teste }, buildGessoZpl(n))
      setMsg({ ok: true, text: what })
    } catch (err) {
      onRefresh()
      setMsg({ ok: false, text: 'A impressora não recebeu. Confira se a ponte de impressão está aberta e tente de novo.' })
      throw err
    }
  }

  return (
    <section className="relative isolate flex-1 pb-20">
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[260px] bg-maker md:h-[300px]" />
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div className="pt-6 pb-8 text-ink md:pt-10">
          <p className="text-[15px] font-semibold opacity-80">Etiqueta fixa, 40 × 25 mm</p>
          <h1 className="mt-1 text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.02] font-extrabold tracking-tight">Pó de Gesso</h1>
          <p className="mt-1 text-[clamp(1.1rem,2.2vw,1.5rem)] font-semibold opacity-85">1 kg</p>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
          <GlassCard tint={0.5} className="rounded-[32px] p-6 lg:sticky lg:top-6">
            <p className="text-sm font-semibold text-ink/70">Como vai sair</p>
            <div className="mt-4 flex justify-center rounded-3xl bg-paper/80 p-6">
              <Previa desenha={previewGesso} largura={340} razao={RAZAO.encontro} alt="Etiqueta Pó de Gesso - 1kg com o logo Mundo Maker" className="w-full max-w-[340px] rounded-xl bg-white shadow-[0_12px_30px_-8px_rgb(15_26_18/0.35)]" />
            </div>
            <p className="mt-4 text-sm text-ink/60">Texto e logo não mudam. Transferência térmica, velocidade mínima, escuridão 20.</p>
          </GlassCard>

          <GlassCard material="tinted" tint={0.9} className="bg-white rounded-[32px] p-6 md:p-8">
            <h2 className="text-lg font-bold">Quantas etiquetas</h2>
            <p className="mt-1 text-sm text-ink/60">Aperte no número para digitar.</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <QtyNumber value={qtd} onChange={setQ} label="Etiquetas de pó de gesso" />
              <div className="min-w-[200px] flex-1">
                <RangeSlider value={Math.min(qtd, 100)} onChange={setQ} min={2} max={100} step={2} label="Quantidade de etiquetas" color="#39df18" startIcon="none" endIcon="none" />
              </div>
            </div>

            <p className="mt-6 rounded-2xl bg-mint/60 px-4 py-3 text-[15px]">
              <b className="text-lg">{qtd}</b> etiquetas, em {Math.ceil(qtd / 2)} linhas do rolo.
            </p>

            {!ready && (
              <p className="mt-4 text-[15px] font-semibold text-alert">
                {avisoImpressora(printer, celular)}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-4">
              <GlassButton size="lg" disabled={!ready} onClick={() => send(2, 'Teste enviado: 2 etiquetas. Se saiu certo, deslize para imprimir tudo.', true).catch(() => {})}>
                Testar 2 etiquetas
              </GlassButton>
              <GlassSlideToConfirm
                size="lg"
                disabled={!ready}
                fillClassName="bg-maker text-ink"
                onConfirm={() => send(qtd, `${qtd} etiquetas enviadas para a ZT231.`)}
                pendingLabel="Enviando…"
                successLabel="Enviado"
                errorLabel="Não foi"
                resetAfter={2500}
                shimmer={false}
                icon={Icon.printer}
              >
                {`Deslize para imprimir ${qtd}`}
              </GlassSlideToConfirm>
            </div>
            {msg && <p role="status" className={`cresce mt-4 text-[15px] font-semibold ${msg.ok ? 'text-maker-deep' : 'text-alert'}`}>{msg.text}</p>}
          </GlassCard>
        </div>
      </div>
    </section>
  )
}
