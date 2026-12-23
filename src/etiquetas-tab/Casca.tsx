/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/Casca.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { Activity, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { findZT231 } from './lib/printer'
import type { Project } from './lib/store'
import { TopBar, Icon, BarraCelular, ComInstalador, type PrinterState } from './ui'
import { GlassButton } from './components/liquid-glass/glass-button'
import { Tipo } from './screens/Tipo'
import { Cardapio } from './screens/Cardapio'
import { Projeto } from './screens/Projeto'
import { Settings } from './screens/Settings'
import { Gesso } from './screens/Gesso'
import { EtiquetaFixa } from './screens/EtiquetaFixa'
import { IntroParcial } from './screens/IntroParcial'
import { Romaneio } from './screens/Romaneio'
import { QrCode, QrProjetoTela } from './screens/QrCode'
import { AvisoHistorico, UltimasImpressoes } from './screens/Impressoes'
import { projetosQr, type QrLista } from './lib/qr'
import type { FonteRomaneio } from './lib/romaneio'
import { rolagem, rolaPara } from './lib/lugar'
import { trocaTela, type Faixa } from './lib/troca'
import { yearOf } from './lib/years'

type Screen = { name: 'tipo' } | { name: 'cardapio' } | { name: 'gesso' } | { name: 'intro' } | { name: 'suporte' } | { name: 'pesado' } | { name: 'romaneio' } | { name: 'historico' } | { name: 'qr' } | { name: 'projeto'; id: string } | { name: 'qrprojeto'; chave: string }
const RANK = { tipo: 0, cardapio: 1, gesso: 1, intro: 1, suporte: 1, pesado: 1, romaneio: 1, historico: 1, qr: 1, projeto: 2, qrprojeto: 2 }

const CLASSE_TELA = 'screen flex min-h-0 flex-1 flex-col pb-28 md:pb-0'
const chaveDe = (s: Screen) => (s.name === 'projeto' ? s.id : s.name === 'qrprojeto' ? s.chave : s.name)

export type PropsCasca = {
  user: string
  projects: Project[]
  onProjects: (l: Project[]) => void
  qrs: QrLista
  onQrs: (l: QrLista) => void
  /** 'ok' = listas iguais às do servidor; 'erro' = só neste computador por enquanto; 'local' = sem servidor. */
  sync?: 'local' | 'ok' | 'erro'
  /** Quem guarda o PDF e dá o link do QR. Sem ela, não há tela de Romaneio. */
  romaneio?: FonteRomaneio
  servidor?: boolean
  admin?: boolean
  configuracoes?: boolean
  instalador?: boolean
  /** A seção Acesso das Configurações (`fecha` fecha a janela). */
  acesso?: (fecha: () => void) => ReactNode
  /** A tela do histórico completo. */
  historico?: ReactNode
  /** O botão "Ver últimas impressões". */
  ultimas?: boolean
  onLogout?: () => void
}

/** O app já aberto: topo, telas, impressora e Configurações. O site (App.tsx) põe login e servidor em volta; a aba (src/aba), não. */
export function Casca({ user, projects, onProjects, qrs, onQrs, sync = 'local', romaneio, servidor = false, admin = false, configuracoes = true, instalador = true, acesso, historico, ultimas = false, onLogout }: PropsCasca) {
  const [screen, setScreenNow] = useState<Screen>({ name: 'tipo' })
  // As listas (projetos e QR code) ficam prontas, escondidas: abrem na hora e, ao voltar de um projeto, estão como
  // você deixou (busca, linha, rolagem). Ao voltar para o início, começam do zero.
  const [visita, setVisita] = useState(0)
  const rolou = useRef<Record<string, number>>({})
  /** A faixa colorida do topo de cada tela: é a cor da folha que abre e fecha a tela (lib/troca.ts). */
  const faixaDe = (s: Screen): Faixa => {
    const largo = window.innerWidth >= 768
    if (s.name === 'tipo') return null
    if (s.name === 'cardapio' || s.name === 'qr') return { cor: 'var(--color-maker)', alto: largo ? 130 : 200 }
    if (s.name === 'projeto') return { cor: yearOf(projects.find((p) => p.id === s.id)?.ano).color, alto: largo ? 340 : 300 }
    if (s.name === 'qrprojeto') return { cor: yearOf(projetosQr(qrs.itens).find((p) => p.chave === s.chave)?.ano).color, alto: largo ? 340 : 300 }
    return { cor: s.name === 'pesado' ? 'var(--color-pesado)' : 'var(--color-maker)', alto: largo ? 300 : 260 }
  }
  const setScreen = (next: Screen) => {
    const de = chaveDe(screen), para = chaveDe(next)
    if (de === para) return
    const volta = RANK[next.name] < RANK[screen.name]
    rolou.current[de] = rolagem().y
    trocaTela({
      de, para, volta,
      encolhe: volta && rolou.current[para] !== undefined,
      faixa: faixaDe(volta ? screen : next),
      muda: () => {
        flushSync(() => { setScreenNow(next); if (next.name === 'tipo') setVisita((v) => v + 1) })
        // a rolagem vem depois de a tela nova existir
        rolaPara(volta ? (rolou.current[para] ?? 0) : 0)
      },
    })
  }
  /** O logo: o começo da página inicial, de qualquer tela. (O botão de voltar devolve a página onde ela estava.) */
  const irAoInicio = () => {
    rolou.current[chaveDe({ name: 'tipo' })] = 0
    if (screen.name === 'tipo') rolaPara(0, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
    else setScreen({ name: 'tipo' })
  }
  const [printer, setPrinter] = useState<PrinterState>({ status: 'checking', device: null })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsAba, setSettingsAba] = useState<'acesso' | 'qr' | undefined>()

  // Uma pergunta por vez: com o computador ocupado a ponte demora, e perguntar de novo por cima só aumentava a fila.
  const perguntando = useRef(false)
  const falhas = useRef(0)
  const vivo = useRef(true)
  const procura = useCallback(async (pedido: boolean) => {
    if (document.hidden || !vivo.current) return
    // "Procurando…" só aparece quando a pessoa pede; a conferência de rotina não mexe na tela
    if (pedido) setPrinter((p) => (p.status === 'ready' ? p : { ...p, status: 'checking' }))
    if (perguntando.current) return
    perguntando.current = true
    let agora: PrinterState
    try {
      const device = await findZT231()
      falhas.current = 0
      agora = !device ? { status: 'missing', device: null } : device.online === false ? { status: 'disconnected', device } : { status: 'ready', device }
    } catch {
      falhas.current++
      agora = { status: 'offline', device: null }
    }
    perguntando.current = false
    if (!vivo.current) return
    // estava pronta e falhou uma vez: confere de novo antes de dizer que a ponte está desligada
    const duvida = agora.status === 'offline' && falhas.current === 1
    if (duvida) setTimeout(() => procura(false), 1500)
    setPrinter((p) => ((duvida && p.status === 'ready') || (p.status === agora.status && p.device?.uid === agora.device?.uid && p.device?.name === agora.device?.name) ? p : agora))
  }, [])
  const refresh = useCallback(() => { procura(true) }, [procura])

  useEffect(() => {
    vivo.current = true
    const confere = () => { procura(false) }
    confere()
    const t = setInterval(confere, 6000)
    window.addEventListener('focus', confere)
    return () => {
      vivo.current = false
      clearInterval(t)
      window.removeEventListener('focus', confere)
    }
  }, [procura])

  const abre = (aba?: 'acesso' | 'qr') => { setSettingsAba(aba); setSettingsOpen(true) }

  const back =
    screen.name === 'tipo' ? undefined : (
      <GlassButton
       
        className="w-12 px-0"
        aria-label="Voltar"
        onClick={() => setScreen(screen.name === 'projeto' ? { name: 'cardapio' } : screen.name === 'qrprojeto' ? { name: 'qr' } : { name: 'tipo' })}
      >
        {Icon.back}
      </GlassButton>
    )

  const project = screen.name === 'projeto' ? projects.find((p) => p.id === screen.id) : undefined
  const qrProjeto = screen.name === 'qrprojeto' ? projetosQr(qrs.itens).find((p) => p.chave === screen.chave) : undefined

  return (
    <ComInstalador.Provider value={instalador}>
    <div className="flex min-h-full flex-col">
      <TopBar
        user={user}
        printer={printer}
        onRefresh={refresh}
        onInicio={irAoInicio}
        onSettings={configuracoes ? () => abre() : undefined}
        onSenha={acesso ? () => abre('acesso') : undefined}
        onHistorico={historico ? () => setScreen({ name: 'historico' }) : undefined}
        onLogout={onLogout}
        antes={ultimas && <UltimasImpressoes user={user} />}
        left={back}
      />
      {screen.name !== 'cardapio' && screen.name !== 'qr' && <main key={chaveDe(screen)} className={CLASSE_TELA}>
        {screen.name === 'tipo' && <Tipo semRomaneio={!romaneio} onPick={(t) => setScreen({ name: t === 'encontro' ? 'cardapio' : t })} />}
        {screen.name === 'qrprojeto' && qrProjeto && (
          <QrProjetoTela projeto={qrProjeto} printer={printer} onRefresh={refresh} onEdit={configuracoes ? () => abre('qr') : undefined} />
        )}
        {screen.name === 'gesso' && <Gesso printer={printer} onRefresh={refresh} />}
        {screen.name === 'intro' && <IntroParcial printer={printer} onRefresh={refresh} />}
        {(screen.name === 'suporte' || screen.name === 'pesado') && <EtiquetaFixa tipo={screen.name} printer={printer} onRefresh={refresh} />}
        {screen.name === 'historico' && historico}
        {screen.name === 'romaneio' && romaneio && <Romaneio printer={printer} onRefresh={refresh} fonte={romaneio} servidor={servidor} user={user} admin={admin} />}
        {screen.name === 'projeto' && project && (
          <Projeto project={project} printer={printer} onRefresh={refresh} onEdit={configuracoes ? () => abre() : undefined} />
        )}
      </main>}
      <Activity key={`projetos${visita}`} mode={screen.name === 'cardapio' ? 'visible' : 'hidden'}>
        <main className={CLASSE_TELA}><Cardapio projects={projects} onOpen={(id) => setScreen({ name: 'projeto', id })} /></main>
      </Activity>
      <Activity key={`qr${visita}`} mode={screen.name === 'qr' ? 'visible' : 'hidden'}>
        <main className={CLASSE_TELA}><QrCode lista={qrs.itens} onOpen={(chave) => setScreen({ name: 'qrprojeto', chave })} /></main>
      </Activity>
      <BarraCelular
        ajustes={configuracoes}
        ativa={settingsOpen ? 'ajustes' : screen.name === 'cardapio' || screen.name === 'projeto' ? 'encontro' : screen.name === 'qr' || screen.name === 'qrprojeto' ? 'qr' : screen.name === 'gesso' ? 'gesso' : null}
        onIr={(a) => {
          if (a === 'ajustes') { abre(); return }
          setSettingsOpen(false)
          setScreen({ name: a === 'encontro' ? 'cardapio' : a })
        }}
      />
      {configuracoes && <Settings
        open={settingsOpen}
        inicial={settingsAba}
        onOpenChange={setSettingsOpen}
        projects={projects}
        onProjects={onProjects}
        qrs={qrs}
        onQrs={onQrs}
        sync={sync}
        printer={printer}
        onRefresh={refresh}
        acesso={acesso?.(() => setSettingsOpen(false))}
      />}
      <AvisoHistorico />
    </div>
    </ComInstalador.Provider>
  )
}
