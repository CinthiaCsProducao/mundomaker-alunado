/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Impressoes.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// O que acabou de ser impresso nesta sessão, e o aviso de quando o histórico não pôde ser salvo.
import { useSyncExternalStore } from 'react'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogTitle, GlassDialogTrigger } from '../components/liquid-glass/glass-dialog'
import { assinaHistorico, dispensaFalhas, estadoHistorico, tentaDeNovo, type EventoEtiqueta } from '../lib/historico'

const useHistorico = () => useSyncExternalStore(assinaHistorico, estadoHistorico, estadoHistorico)

/** "12 etiquetas", "Falhou" ou "20 etiquetas, incompleta". */
export const resumo = (e: EventoEtiqueta) => {
  const n = `${e.quantidade_total} ${e.quantidade_total === 1 ? 'etiqueta' : 'etiquetas'}`
  return e.resultado === 'ok' ? n : e.quantidade_total ? `${n}, incompleta` : 'Falhou'
}
export const Selo = ({ e }: { e: EventoEtiqueta }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${e.resultado === 'ok' ? 'bg-mint text-maker-deep' : 'bg-alert/10 text-alert'}`}>{resumo(e)}</span>
)

/** Botão pequeno do topo, só na aba: as 20 últimas desta sessão. O histórico completo fica no outro sistema. */
export function UltimasImpressoes({ user }: { user: string }) {
  // (só as da pessoa: outra pode ter entrado no outro sistema sem recarregar a página)
  const ultimos = useHistorico().ultimos.filter((e) => e.usuario_email === user)
  return (
    <GlassDialog>
      <GlassDialogTrigger size="sm">Ver últimas impressões</GlassDialogTrigger>
      <GlassDialogContent className="w-[calc(100%-2rem)]! max-w-xl! gap-4! bg-white/95">
        <div className="flex items-start justify-between gap-4">
          <div>
            <GlassDialogTitle className="mb-1 text-2xl! leading-tight! font-bold!">Últimas impressões</GlassDialogTitle>
            <GlassDialogDescription className="mt-1!">As 20 últimas desde que esta página foi aberta.</GlassDialogDescription>
          </div>
          <GlassDialogClose aria-label="Fechar" className="size-10! shrink-0! px-0!">✕</GlassDialogClose>
        </div>
        {ultimos.length === 0 ? (
          <p className="pb-4 text-[15px] text-ink/60">Nada impresso ainda. Quando você imprimir, aparece aqui.</p>
        ) : (
          <ul className="scroll-thin min-h-0 flex-1 divide-y divide-ink/8 overflow-y-auto pr-2" data-ultimas="">
            {ultimos.map((e) => (
              <li key={e.criado_em + e.tipo} className="flex items-start gap-3 py-3 text-[15px]">
                <span className="w-12 shrink-0 text-ink/60 tabular-nums">{new Date(e.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">{e.descricao}</span>
                  {e.reimpressao && <span className="block text-sm text-ink/60">Reimpressão</span>}
                  {e.erro && <span className="block text-sm break-words text-alert">{e.erro}</span>}
                </span>
                <Selo e={e} />
              </li>
            ))}
          </ul>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** Discreto, no canto: a etiqueta saiu, mas o registro não. Tentar de novo só salva; não imprime. */
export function AvisoHistorico() {
  const { falhas, tentando } = useHistorico()
  if (!falhas.length) return null
  const n = falhas.length
  const saiu = falhas.some((f) => f.evento.quantidade_total > 0)
  return (
    <div role="status" className="enter fixed right-4 bottom-28 z-30 flex max-w-sm flex-wrap items-center gap-3 rounded-3xl bg-white p-4 text-[15px] shadow-[0_18px_40px_-12px_rgb(15_26_18/0.45)] md:bottom-4" data-preso="" data-aviso-historico="">
      <p className="min-w-[200px] flex-1 font-semibold">
        {saiu ? 'Impresso, mas não foi possível salvar no histórico' : 'Não foi possível salvar no histórico'}{n > 1 ? ` (${n} registros).` : '.'}
      </p>
      <GlassButton size="sm" disabled={tentando} onClick={() => { void tentaDeNovo() }}>{tentando ? 'Salvando…' : 'Tentar de novo'}</GlassButton>
      <button type="button" onClick={dispensaFalhas} className="rounded-full px-3 py-1 text-sm font-semibold text-ink/65 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-maker">Dispensar</button>
    </div>
  )
}
