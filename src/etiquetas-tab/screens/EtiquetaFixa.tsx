/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/EtiquetaFixa.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useState } from 'react'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassCard } from '../components/liquid-glass/glass-card'
import { GlassSlideToConfirm } from '../components/liquid-glass/glass-slide-to-confirm'
import { RangeSlider } from '../components/liquid-glass/controls/RangeSlider'
import { imprimirZpl } from '../lib/historico'
import { drawPesado, drawSuporte, FIXA, logoReady, previewPesado, previewSuporte, RAZAO, VERMELHO_PESADO } from '../lib/zpl'
import { buildFixaZpl, lerEsquerda, salvarEsquerda } from '../lib/fixa'
import { Icon, Previa, QtyNumber, type PrinterState, avisoImpressora } from '../ui'
import { useCelular } from '../lib/celular'

const MAX = 200

/** Etiquetas de 100 × 70 mm com o texto pronto. Para outra igual, acrescente aqui. */
const FIXAS = {
  suporte: {
    titulo: 'Suporte de cola quente',
    alt: 'Etiqueta: Suporte de cola quente, logo Mundo Maker',
    faixa: 'bg-maker',
    texto: 'text-ink',
    papel: null,
    folha: () => drawSuporte(),
    previa: previewSuporte,
  },
  pesado: {
    titulo: 'Caixa pesada',
    alt: 'Etiqueta vermelha: logo Mundo Maker, PESADO, ATENÇÃO, não colocar esta caixa em cima das demais',
    faixa: 'bg-pesado',
    texto: 'text-white',
    papel: { nome: 'vermelho', cor: VERMELHO_PESADO },
    folha: () => drawPesado(),
    previa: previewPesado,
  },
}
export type TipoFixo = keyof typeof FIXAS

export function EtiquetaFixa({ tipo, printer, onRefresh }: { tipo: TipoFixo; printer: PrinterState; onRefresh: () => void }) {
  const f = FIXAS[tipo]
  const [qtd, setQtd] = useState(10)
  const [esq, setEsq] = useState(lerEsquerda)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const celular = useCelular()
  const ready = !celular && printer.status === 'ready' && !!printer.device
  const setQ = (n: number) => setQtd(Math.max(1, Math.min(MAX, Math.round(n) || 1)))
  const mexer = (d: number) => { const n = Math.max(0, Math.min(FIXA.esquerdaMax, esq + d)); setEsq(n); salvarEsquerda(n) }

  async function send(n: number, what: string, teste = false) {
    setMsg(null)
    if (!printer.device) throw new Error('sem impressora')
    try {
      await logoReady
      await imprimirZpl(printer.device, { tipo: 'etiqueta_fixa', descricao: f.titulo, itens: [{ nome: f.titulo, quantidade: n }], teste }, buildFixaZpl(f.folha(), n, esq))
      setMsg({ ok: true, text: what })
    } catch (err) {
      onRefresh()
      setMsg({ ok: false, text: 'A impressora não recebeu. Confira se a ponte de impressão está aberta e tente de novo.' })
      throw err
    }
  }

  return (
    <section className="relative isolate flex-1 pb-20">
      <div aria-hidden className={`absolute inset-x-0 top-0 -z-10 h-[260px] md:h-[300px] ${f.faixa}`} />
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div className={`pt-6 pb-8 md:pt-10 ${f.texto}`}>
          <p className="text-[15px] font-semibold">Etiqueta 100 × 70 mm</p>
          <h1 className="mt-1 text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.02] font-extrabold tracking-tight">{f.titulo}</h1>
          <p className="mt-1 text-[clamp(1.1rem,2.2vw,1.5rem)] font-semibold">Escolha a quantidade</p>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
          <GlassCard tint={0.5} className="rounded-[32px] p-6 lg:sticky lg:top-6">
            <p className="text-sm font-semibold text-ink/70">Como vai sair</p>
            <div className="mt-4 flex justify-center rounded-3xl bg-paper/80 p-6">
              <Previa desenha={f.previa} largura={380} razao={RAZAO.fixa} alt={f.alt} className="w-full max-w-[380px] rounded-xl bg-white shadow-[0_12px_30px_-8px_rgb(15_26_18/0.35)]" />
            </div>
            {f.papel && (
              <p className="mt-3 flex items-center gap-2.5 rounded-2xl bg-paper px-4 py-3 text-[15px] font-semibold">
                <span className="h-4 w-6 shrink-0 rounded-[5px] ring-1 ring-ink/20" style={{ background: f.papel.cor }} />
                Coloque na ZT231 o rolo {f.papel.nome} de 100 × 70 mm.
              </p>
            )}
            <p className="mt-4 text-sm text-ink/60">O texto não muda. Transferência térmica, velocidade mínima, escuridão {FIXA.escuridao}.</p>
          </GlassCard>

          <GlassCard material="tinted" tint={0.9} className="bg-white rounded-[32px] p-6 md:p-8">
            <h2 className="text-lg font-bold">Quantas etiquetas</h2>
            <p className="mt-1 text-sm text-ink/60">Aperte no número para digitar.</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <QtyNumber value={qtd} onChange={setQ} max={MAX} label={`Etiquetas: ${f.titulo}`} />
              <div className="min-w-[200px] flex-1">
                <RangeSlider value={Math.min(qtd, 100)} onChange={setQ} min={1} max={100} step={1} label="Quantidade de etiquetas" color="#39df18" startIcon="none" endIcon="none" />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-mint/60 px-4 py-3 text-[15px]">
              <span className="min-w-[220px] flex-1"><b>Posição no rolo:</b> {(esq / 8).toFixed(1)} mm da borda. Se sair deslocada, mova.</span>
              <GlassButton size="sm" aria-label="Mover a etiqueta para a esquerda" onClick={() => mexer(-8)}>← 1 mm</GlassButton>
              <GlassButton size="sm" aria-label="Mover a etiqueta para a direita" onClick={() => mexer(8)}>1 mm →</GlassButton>
            </div>

            {!ready && <p className="mt-4 text-[15px] font-semibold text-alert">{avisoImpressora(printer, celular)}</p>}

            <div className="mt-6 flex flex-col gap-4">
              <GlassButton size="lg" disabled={!ready} onClick={() => send(1, 'Teste enviado: 1 etiqueta. Se saiu certa, deslize para imprimir tudo.', true).catch(() => {})}>
                Testar 1 etiqueta
              </GlassButton>
              <GlassSlideToConfirm
                size="lg"
                disabled={!ready}
                fillClassName="bg-maker text-ink"
                onConfirm={() => send(qtd, `${qtd} ${qtd === 1 ? 'etiqueta enviada' : 'etiquetas enviadas'} para a ZT231.`)}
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
