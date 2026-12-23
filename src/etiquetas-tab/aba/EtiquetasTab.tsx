/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/aba/EtiquetasTab.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import './comeca-fechado'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import './estilo'
import { Casca } from '../Casca'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { setGlassTempo } from '../components/liquid-glass/engine'
import { paraDeAquecer, podeAquecer } from '../lib/aquece'
import { animarDigitacao } from '../lib/digitacao'
import { ligaHistorico, type EventoEtiqueta } from '../lib/historico'
import { entraNaCaixa, saiDaCaixa } from '../lib/lugar'
import { prepara } from '../lib/partida'
import { loadQr, saveQr, type QrLista } from '../lib/qr'
import type { FonteRomaneio } from '../lib/romaneio'
import { loadProjects, saveProjects, type Project } from '../lib/store'
import { entrada } from '../lib/troca'
import { abreArmazenamento, assinaNaoSalvo, naoSalvo, salvaDeNovo, type Armazenamento } from './armazenamento'
import { TELA_DE_CARREGAR } from './tela-de-carregar'

export type EtiquetasTabProps = {
  /** Altura útil da aba; ela rola por dentro. */
  altura?: string
  /** Quem está operando. Vai em cada evento do histórico. */
  usuario: { email: string; nome?: string }
  /** Chamada depois de cada trabalho de impressão. Se falhar, a etiqueta já saiu: a aba avisa e oferece tentar de novo. */
  onRegistrar?: (evento: EventoEtiqueta) => void | Promise<void>
  /** Telas que podem ser desligadas. Padrão: romaneioQr desligada, configuracoes e instalador ligadas. */
  recursos?: { romaneioQr?: boolean; configuracoes?: boolean; instalador?: boolean }
  /** Onde ficam as listas e os ajustes. Sem ele: localStorage, com o prefixo "etiquetas:". */
  armazenamento?: Armazenamento
  /** Guarda o PDF do romaneio e devolve o link público que vai no QR. Sem ela, não há tela de Romaneio. */
  obterLinkRomaneio?: (arquivo: File) => Promise<string>
}

/** Já abriu uma vez nesta página: ao voltar para a aba, a tela de carregar não precisa esperar o tempo mínimo. */
let jaAbriu = false

/** As Etiquetas como aba de outro sistema: sem login, sem servidor e sem mexer em nada fora da própria caixa. */
export default function EtiquetasTab({ altura = '100vh', usuario, onRegistrar, recursos, armazenamento, obterLinkRomaneio }: EtiquetasTabProps) {
  const raiz = useRef<HTMLDivElement>(null)
  const rola = useRef<HTMLDivElement>(null)
  const portais = useRef<HTMLDivElement>(null)
  const [montado, setMontado] = useState(false)
  const [tela, setTela] = useState<'carregando' | 'saindo' | 'erro' | 'fora'>('carregando')
  const [vez, setVez] = useState(0)

  // O que o site liga ao carregar, a aba liga ao entrar na tela e desliga ao sair.
  useLayoutEffect(() => {
    const caixa = raiz.current!
    entraNaCaixa({ raiz: caixa, rola: rola.current!, portais: portais.current! })
    podeAquecer()
    setGlassTempo('quick')
    animarDigitacao()
    // o que é preso à janela (barra do celular, avisos) fica preso à aba: --etq-* é quanto falta até a borda da janela
    const mede = () => {
      const r = rola.current!.getBoundingClientRect()
      caixa.style.setProperty('--etq-direita', `${Math.max(0, innerWidth - r.right)}px`)
      caixa.style.setProperty('--etq-esquerda', `${Math.max(0, r.left)}px`)
      caixa.style.setProperty('--etq-baixo', `${Math.max(0, innerHeight - r.bottom)}px`)
    }
    mede()
    const o = new ResizeObserver(mede)
    o.observe(caixa)
    window.addEventListener('resize', mede)
    window.addEventListener('scroll', mede, { passive: true })
    return () => {
      o.disconnect()
      window.removeEventListener('resize', mede)
      window.removeEventListener('scroll', mede)
      paraDeAquecer()
      saiDaCaixa()
    }
  }, [])

  const pronto = useRef<() => void>(() => {})
  const guardar = useRef(armazenamento)
  guardar.current = armazenamento
  useEffect(() => {
    let vivo = true
    let t = 0
    const desde = performance.now()
    setTela('carregando')
    const abre = async () => {
      try {
        await abreArmazenamento(guardar.current)
      } catch {
        if (vivo) setTela('erro')
        return
      }
      if (!vivo) return
      const appPronto = new Promise<void>((ok) => { pronto.current = ok })
      await prepara({ monta: () => { if (vivo) setMontado(true) }, appPronto, desde, minimo: jaAbriu ? 0 : undefined })
      if (!vivo) return
      jaAbriu = true
      setTela('saindo')
      entrada(undefined, 40)
      t = window.setTimeout(() => setTela('fora'), 420)
    }
    void abre()
    return () => { vivo = false; clearTimeout(t) }
  }, [vez])

  return (
    <div ref={raiz} className="etiquetas-tab" lang="pt-BR" style={{ height: altura, '--etiquetas-altura': altura } as CSSProperties}>
      <div ref={rola} className="etq-caixa">
        {montado && <Aberta usuario={usuario} onRegistrar={onRegistrar} recursos={recursos} obterLinkRomaneio={obterLinkRomaneio} onPronto={() => pronto.current()} />}
        {tela === 'erro' && (
          <div role="alert" className="flex min-h-full flex-col items-center justify-center gap-5 px-6 text-center">
            <p className="max-w-md text-lg font-semibold">Não foi possível abrir as listas de etiquetas. Confira a internet e tente de novo.</p>
            <GlassButton material="tinted" className="bg-maker text-ink" onClick={() => setVez((v) => v + 1)}>Tentar de novo</GlassButton>
          </div>
        )}
      </div>
      <div ref={portais} />
      {/* data-glass-skip: o vidro não fotografa esta tela */}
      {(tela === 'carregando' || tela === 'saindo') && (
        <div className={`etq-carregando ${tela === 'saindo' ? 'saindo' : ''}`} role="status" aria-label="Carregando as etiquetas" data-glass-skip="" dangerouslySetInnerHTML={{ __html: TELA_DE_CARREGAR }} />
      )}
    </div>
  )
}

function Aberta({ usuario, onRegistrar, recursos, obterLinkRomaneio, onPronto }: Omit<EtiquetasTabProps, 'altura' | 'armazenamento'> & { onPronto: () => void }) {
  const [projects, setProjects] = useState<Project[]>(loadProjects)
  const [qrs, setQrs] = useState<QrLista>(loadQr)

  // (sempre a função mais nova: quem usa a aba pode passar uma função diferente a cada desenho)
  const registra = useRef(onRegistrar)
  registra.current = onRegistrar
  const temRegistro = !!onRegistrar
  const { email, nome } = usuario
  useEffect(() => ligaHistorico({ email, nome }, temRegistro ? (e) => registra.current?.(e) : null), [email, nome, temRegistro])

  const obter = useRef(obterLinkRomaneio)
  obter.current = obterLinkRomaneio
  const comRomaneio = !!recursos?.romaneioQr && !!obterLinkRomaneio
  const romaneio = useMemo<FonteRomaneio | undefined>(() => comRomaneio ? {
    exemplo: 'https://facilite-mundomaker.vercel.app',
    async guardar(pdf, d) {
      const link = await obter.current!(pdf)
      if (!/^https?:\/\//.test(link)) throw new Error('O sistema não devolveu o link do romaneio.')
      return { codigo: link, ...d, criado: Date.now(), expira: 0, por: '', link }
    },
  } : undefined, [comRomaneio])

  const avisa = useRef(onPronto)
  useEffect(() => {
    const q = requestAnimationFrame(() => avisa.current())
    return () => cancelAnimationFrame(q)
  }, [])
  const guardaProjetos = useCallback((l: Project[]) => { setProjects(l); saveProjects(l) }, [])
  const guardaQrs = useCallback((l: QrLista) => { setQrs(l); saveQr(l) }, [])
  return (
    <>
      <Casca
        user={email}
        projects={projects}
        onProjects={guardaProjetos}
        qrs={qrs}
        onQrs={guardaQrs}
        romaneio={romaneio}
        servidor={comRomaneio}
        configuracoes={recursos?.configuracoes ?? true}
        instalador={recursos?.instalador ?? true}
        ultimas
      />
      <NaoSalvou />
    </>
  )
}

/** Uma mudança nas listas ou nos ajustes não chegou ao armazenamento. */
function NaoSalvou() {
  const l = useSyncExternalStore(assinaNaoSalvo, naoSalvo, naoSalvo)
  if (!l.length) return null
  return (
    <div role="alert" data-preso="" data-nao-salvou="" className="enter fixed bottom-28 left-4 z-30 flex max-w-sm flex-wrap items-center gap-3 rounded-3xl bg-white p-4 text-[15px] shadow-[0_18px_40px_-12px_rgb(15_26_18/0.45)] md:bottom-4">
      <p className="min-w-[200px] flex-1 font-semibold">Sua última mudança ainda não foi salva.</p>
      <GlassButton size="sm" onClick={salvaDeNovo}>Salvar de novo</GlassButton>
    </div>
  )
}
