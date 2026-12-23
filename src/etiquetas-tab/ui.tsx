/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/ui.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Peças pequenas compartilhadas pelas telas: ícones, barra do topo, estado da impressora.
import { createContext, startTransition, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuSeparator, GlassMenuTrigger, GlassMenuLabel, GlassMenuGroup } from './components/liquid-glass/glass-menu'
import { GlassPopover, GlassPopoverContent, GlassPopoverDescription, GlassPopoverTitle, GlassPopoverTrigger, GlassPopoverClose } from './components/liquid-glass/glass-popover'
import { INSTALADOR, LOGO } from './lib/arquivos'
import type { Device } from './lib/printer'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { pageChanged } from './components/liquid-glass/page-changes'
import { letraReady, logoReady } from './lib/zpl'
import { lerEsquerdaQr, QR_PEQUENA, salvarEsquerdaQr } from './lib/qr'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
export const Icon = {
  back: <svg {...S}><path d="M15 18l-6-6 6-6" /></svg>,
  menu: <svg {...S}><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>,
  user: <svg {...S}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>,
  printer: <svg {...S}><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></svg>,
  tag: <svg {...S}><path d="M20.6 13.4L13.4 20.6a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></svg>,
  minus: <svg {...S}><path d="M5 12h14" /></svg>,
  plus: <svg {...S}><path d="M12 5v14M5 12h14" /></svg>,
  arrow: <svg {...S}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  search: <svg {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
  grid: <svg {...S}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>,
  lock: <svg {...S}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>,
  qr: <svg {...S}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4" /></svg>,
  saco: <svg {...S}><path d="M7 7h10l2 13a1 1 0 01-1 1H6a1 1 0 01-1-1z" /><path d="M8 7l1-4h6l1 4" /><path d="M9.5 13.5h5" /></svg>,
  ajustes: <svg {...S}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>,
}

export function Logo({ className = 'h-11' }: { className?: string }) {
  return <img data-glass-skip="" src={LOGO} alt="Mundo Maker" className={`${className} w-auto select-none`} draggable={false} />
}

let logoOk = false
const ouvintes = new Set<() => void>()
// (O logo e a letra das etiquetas: as prévias se desenham de novo uma vez só, quando os dois chegaram.)
Promise.all([logoReady, letraReady()]).then(() => { logoOk = true; ouvintes.forEach((f) => f()) })
const assina = (f: () => void) => {
  ouvintes.add(f)
  window.addEventListener('resize', f)
  return () => { ouvintes.delete(f); window.removeEventListener('resize', f) }
}
// No início são sete prévias: uma por quadro, para a tela aparecer antes delas (`aosPoucos`).
const fila: (() => void)[] = []
let quadro = 0
const proxima = () => { fila.shift()?.(); quadro = fila.length ? requestAnimationFrame(proxima) : 0 }
const naFila = (f: () => void) => {
  fila.push(f)
  quadro ||= requestAnimationFrame(proxima)
  return () => { const i = fila.indexOf(f); if (i >= 0) fila.splice(i, 1) }
}
/** Deixa a tela responder ao toque primeiro e só então faz o trabalho. */
export const depoisDoQuadro = (f: () => void) => { requestAnimationFrame(() => setTimeout(f)) }
/** Listas dentro de uma janela que está abrindo: primeiro as linhas à vista; as outras quando ela já assentou.
 *  Devolve as linhas de agora e quantas ainda faltam (para a barra de rolagem já ter o tamanho certo). */
export function useAosPoucos<T>(lista: T[], primeiras = 8, depois = 650): [T[], number] {
  const [tudo, setTudo] = useState(lista.length <= primeiras)
  useEffect(() => {
    if (tudo) return
    const t = setTimeout(() => startTransition(() => setTudo(true)), depois)
    return () => clearTimeout(t)
  }, [tudo, depois])
  return tudo ? [lista, 0] : [lista.slice(0, primeiras), Math.max(0, lista.length - primeiras)]
}
/** Listas de uma tela que está entrando: quantos cartões mostrar agora. Começa com os que cabem na janela; o resto chega
 *  em levas pequenas depois que a entrada terminou (montar tudo no meio dela roubava quadros da animação). */
export function useLevas(total: number, cabem = 18, depois = 900): number {
  const [n, setN] = useState(cabem)
  const falta = n < total
  useEffect(() => {
    if (!falta) return
    const mais = () => startTransition(() => setN((x) => x + cabem))
    const t = setTimeout(mais, n === cabem ? depois : 90)
    // quem já saiu rolando não espera
    addEventListener('wheel', mais, { passive: true, once: true })
    addEventListener('touchmove', mais, { passive: true, once: true })
    return () => { clearTimeout(t); removeEventListener('wheel', mais); removeEventListener('touchmove', mais) }
  }, [falta, n, cabem, depois])
  return n
}
/** Prévia de uma etiqueta, desenhada direto na tela (virar arquivo de imagem no caminho travava a abertura das telas).
 *  `largura`: a maior largura dela na tela, em px; `razao`: largura ÷ altura (RAZAO, em zpl.ts).
 *  Redesenha quando o logo carrega ou quando a pessoa dá zoom. */
export function Previa({ desenha, largura, razao, aosPoucos = false, alt, className, style }: { desenha: (px: number) => HTMLCanvasElement; largura: number; razao: number; aosPoucos?: boolean; alt?: string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const muda = useSyncExternalStore(assina, () => `${logoOk}|${devicePixelRatio}`)
  useLayoutEffect(() => {
    const pinta = () => {
      const cv = ref.current
      if (!cv) return
      const px = Math.round(largura * devicePixelRatio)
      const de = desenha(px)
      cv.width = px
      cv.height = Math.round((px * de.height) / de.width)
      const ctx = cv.getContext('2d', { willReadFrequently: true })!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(de, 0, 0, cv.width, cv.height)
      // (um desenho novo não avisa ninguém: o vidro que está por cima precisa saber)
      pageChanged()
    }
    if (aosPoucos) return naFila(pinta)
    pinta()
  }, [desenha, largura, muda, aosPoucos])
  return <canvas ref={ref} role={alt ? 'img' : undefined} aria-label={alt} aria-hidden={!alt || undefined} className={className} style={{ aspectRatio: razao, ...style }} />
}

export type PrinterState = { status: 'checking' | 'ready' | 'disconnected' | 'missing' | 'offline'; device: Device | null }

/** Falso: o sistema que recebe a aba não mostra o instalador. */
export const ComInstalador = createContext(true)
/** Instalador da ponte de impressão (uma vez por computador). */
export function InstaladorLink() {
  if (!useContext(ComInstalador)) return <p className="mt-2 text-sm text-ink/70">Peça a um administrador para instalar a ponte neste computador.</p>
  return (
    <div className="mt-3">
      <a href={INSTALADOR} download="instalador-etiquetas.zip" className="inline-flex rounded-full bg-maker px-4 py-2 text-sm font-semibold text-ink">
        Baixar instalador
      </a>
      <ol className="mt-2 list-decimal pl-5 text-sm text-ink/70">
        <li>Ligue a ZT231 na tomada e no USB.</li>
        <li>Na pasta Downloads, clique com o botão direito no arquivo baixado, escolha “Extrair tudo” e aperte “Extrair”. Abra a pasta nova.</li>
        <li>Dê dois cliques em “Instalar”. Uma janela preta mostra o andamento: não feche. Se o Windows avisar, clique em “Mais informações” e “Executar assim mesmo”; se pedir permissão, clique em “Sim”.</li>
        <li>Quando aparecer “PRONTO!”, volte aqui e aperte “Procurar de novo”.</li>
      </ol>
    </div>
  )
}

export function PrinterStatus({ printer, onRefresh }: { printer: PrinterState; onRefresh: () => void }) {
  const ready = printer.status === 'ready'
  const text =
    printer.status === 'ready'
      ? 'A ZT231 está ligada e pronta.'
      : printer.status === 'checking'
        ? 'Procurando a impressora…'
        : printer.status === 'disconnected'
          ? 'A ZT231 está desligada ou sem o cabo USB. Ligue a impressora e confira o cabo.'
          : printer.status === 'missing'
          ? 'A ponte de impressão respondeu, mas a ZT231 não está cadastrada neste computador. Ligue a ZT231 na tomada e no USB, espere uns 30 segundos e rode o Instalar.cmd de novo (clique em Sim se o Windows pedir permissão). Não precisa baixar driver da Zebra.'
          : 'A ponte de impressão está desligada. Aperte “Ligar a impressão”: o navegador pergunta se pode abrir a ponte, aperte Abrir. Se o navegador perguntar sobre acesso à rede local, permita.'
  return (
    <div className="flex items-center gap-2">
      <GlassPopover>
        <GlassPopoverTrigger className="px-4 text-sm font-semibold">
          <span className="flex items-center gap-2">
            <span className={`size-2.5 rounded-full ${ready ? 'bg-maker' : printer.status === 'checking' ? 'bg-amber-400' : 'bg-alert'}`} />
            ZT231
          </span>
        </GlassPopoverTrigger>
        <GlassPopoverContent over="edge" side="bottom" align="end" sideOffset={10} collisionPadding={12}>
          <GlassPopoverTitle>Impressora</GlassPopoverTitle>
          <GlassPopoverDescription>{text}</GlassPopoverDescription>
          {printer.status === 'offline' && (
            <>
              <button
                type="button"
                onClick={() => {
                  // abre o endereço que o instalador registrou (mundomaker-ponte:): liga a ponte
                  window.location.href = 'mundomaker-ponte:ligar'
                  for (const ms of [2500, 5000, 9000]) setTimeout(onRefresh, ms)
                }}
                className="mt-3 inline-flex rounded-full bg-maker px-4 py-2 text-sm font-semibold text-ink"
              >
                Ligar a impressão
              </button>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-ink/70">Não ligou? Este computador ainda não tem a ponte</summary>
                <InstaladorLink />
              </details>
            </>
          )}
          <p className="mt-2 px-1 text-sm opacity-70">Transferência térmica e velocidade mínima vão em toda impressão; a escuridão aparece em cada projeto.</p>
          <GlassPopoverClose variant="solid" onClick={onRefresh}>Procurar de novo</GlassPopoverClose>
        </GlassPopoverContent>
      </GlassPopover>
    </div>
  )
}

export function TopBar({
  user, printer, onRefresh, onInicio, onSettings, onSenha, onHistorico, onLogout, left, center, antes,
}: {
  user: string; printer: PrinterState; onRefresh: () => void; onInicio: () => void; onSettings?: () => void; onSenha?: () => void; onHistorico?: () => void; onLogout?: () => void; left?: ReactNode; center?: ReactNode
  /** Ao lado da impressora. */
  antes?: ReactNode
}) {
  return (
    <header className="relative z-10 flex h-16 shrink-0 items-center gap-3 px-4 md:h-[76px] md:gap-4 md:px-8">
      {left}
      {/* o logo leva ao início, como em todo site (um link de verdade: Ctrl + clique abre outra aba) */}
      <a
        href="./"
        aria-label="Mundo Maker: ir para a página inicial"
        className="shrink-0 rounded-xl outline-offset-4 transition-transform duration-200 ease-out active:scale-95 motion-reduce:active:scale-100"
        onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); onInicio() }}
      >
        <Logo className="h-9 md:h-10" />
      </a>
      <div className="flex min-w-0 flex-1 justify-center">{center}</div>
      {/* no celular: sem impressora (não imprime lá) e a conta fica em Ajustes, na barra de baixo */}
      <div className="hidden items-center gap-4 md:flex">{antes}<PrinterStatus printer={printer} onRefresh={onRefresh} /></div>
      <div className="hidden md:block"><GlassMenu>
        <GlassMenuTrigger aria-label="Conta e configurações" className="w-12 px-0">{Icon.user}</GlassMenuTrigger>
        <GlassMenuContent align="end">
          <GlassMenuGroup>
            <GlassMenuLabel>{user}</GlassMenuLabel>
            {onHistorico && <GlassMenuItem onSelect={onHistorico}>Histórico de impressões</GlassMenuItem>}
            {onSettings && <GlassMenuItem onSelect={onSettings}>Configurações</GlassMenuItem>}
            {onSenha && <GlassMenuItem onSelect={onSenha}>Mudar senha</GlassMenuItem>}
          </GlassMenuGroup>
          {onLogout && <GlassMenuSeparator />}
          {onLogout && <GlassMenuItem destructive onSelect={onLogout}>Sair</GlassMenuItem>}
        </GlassMenuContent>
      </GlassMenu></div>
    </header>
  )
}

/** Número grande que você aperta para digitar. O valor "salta" quando muda. */
export function QtyNumber({ value, onChange, min = 1, max = 500, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  const [editing, setEditing] = useState(false)
  const [txt, setTxt] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (editing) ref.current?.select() }, [editing])
  const commit = () => {
    const n = parseInt(txt, 10)
    if (n) onChange(Math.max(min, Math.min(max, n)))
    setEditing(false)
  }
  const base = 'h-14 min-w-24 rounded-2xl px-4 text-center text-[2.1rem] leading-none font-extrabold tabular-nums tracking-tight'
  return editing ? (
    <input
      ref={ref}
      inputMode="numeric"
      aria-label={label}
      value={txt}
      onChange={(e) => setTxt(e.target.value.replace(/\D/g, '').slice(0, 3))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
      className={`${base} qty-edit w-28 bg-white text-maker-deep ring-2 ring-maker outline-none`}
    />
  ) : (
    <button type="button" aria-label={`${label}: ${value}. Aperte para digitar`} title="Aperte para digitar" onClick={() => { setTxt(String(value)); setEditing(true) }} className={`${base} qty-view bg-mint pill text-maker-deep hover:bg-maker hover:text-ink focus-visible:ring-2 focus-visible:ring-maker focus-visible:outline-none`}>
      <span key={value} className="numpop inline-block">{value}</span>
    </button>
  )
}

/** Cartão que se levanta com o mouse e afunda no toque (.flutua, em index.css). A sombra do alto é uma camada à parte, já pintada. */
export const Flutua = ({ sombra, children }: { sombra: string; children: ReactNode }) => (
  <div className="flutua">
    <i aria-hidden className={`sombra ${sombra}`} />
    {children}
  </div>
)
/** A sombra do alto dos cartões das listas (Projetos e QR Code). */
export const SOMBRA_LISTA = 'rounded-3xl shadow-[0_1px_0_rgb(15_26_18/0.06),0_20px_36px_-14px_rgb(15_26_18/0.36)]'

/** Acerto da posição no rolo de 60 × 40 mm. Fica guardado neste computador e vale para as etiquetas desse rolo (QR code e Intro Parcial). */
export function Posicao60x40({ className = '' }: { className?: string }) {
  const [esq, setEsq] = useState(lerEsquerdaQr)
  const mexer = (d: number) => { const n = Math.max(0, Math.min(QR_PEQUENA.esquerdaMax, esq + d)); setEsq(n); salvarEsquerdaQr(n) }
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-2xl bg-mint/60 px-4 py-3 text-[15px] ${className}`}>
      <span className="min-w-[220px] flex-1"><b>Posição no rolo:</b> {(esq / 8).toFixed(1)} mm da borda. Saiu torta para a direita? Mova para a esquerda, e o contrário também.</span>
      <GlassButton size="sm" aria-label="Mover a etiqueta para a esquerda" onClick={() => mexer(-8)}>← 1 mm</GlassButton>
      <GlassButton size="sm" aria-label="Mover a etiqueta para a direita" onClick={() => mexer(8)}>1 mm →</GlassButton>
    </div>
  )
}

export type AbaCelular = 'encontro' | 'qr' | 'gesso' | 'ajustes'
/** Barra de vidro de baixo, só no celular: cada tipo de etiqueta a um toque, e os ajustes. */
export function BarraCelular({ ativa, onIr, ajustes = true }: { ajustes?: boolean; ativa: AbaCelular | null; onIr: (a: AbaCelular) => void }) {
  const abas: { id: AbaCelular; nome: string; icone: ReactNode }[] = [
    { id: 'encontro', nome: 'Encontro', icone: Icon.tag },
    { id: 'qr', nome: 'QR Code', icone: Icon.qr },
    { id: 'gesso', nome: 'Gesso', icone: Icon.saco },
    ...(ajustes ? [{ id: 'ajustes' as const, nome: 'Ajustes', icone: Icon.ajustes }] : []),
  ]
  return (
    <nav aria-label="Navegação" data-preso="" className="barra fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(env(safe-area-inset-bottom),12px)] md:hidden">
      <GlassCard material="clear" tint={0.78} className="mx-auto flex max-w-md items-stretch justify-between rounded-[30px] p-1.5">
        {abas.map((a) => {
          const on = ativa === a.id
          return (
            <button
              key={a.id}
              type="button"
              aria-current={on ? 'page' : undefined}
              onClick={() => onIr(a.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[24px] py-2 pill text-[11px] font-semibold [&_svg]:size-[22px] ${on ? 'bg-maker text-ink shadow-[0_6px_16px_-6px_rgb(57_223_24/0.8)]' : 'text-ink/65 active:bg-ink/5'}`}
            >
              {a.icone}
              {a.nome}
            </button>
          )
        })}
      </GlassCard>
    </nav>
  )
}

/** Por que não dá para imprimir agora (celular, impressora procurando, desligada ou ponte parada). */
export function avisoImpressora(printer: PrinterState, celular: boolean): string {
  if (celular) return 'No celular não dá para imprimir. Abra esta tela no computador ligado na ZT231.'
  if (printer.status === 'checking') return 'Procurando a impressora…'
  if (printer.status === 'disconnected') return 'A ZT231 está desligada ou sem o cabo USB. Ligue e confira o cabo.'
  return 'A ZT231 não foi encontrada. Aperte “ZT231”, lá em cima, e depois “Ligar a impressão”.'
}
