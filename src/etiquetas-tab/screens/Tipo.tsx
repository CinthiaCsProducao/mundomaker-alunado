/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Tipo.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { ENDERECO } from '../lib/arquivos'
import { useState, type ReactNode } from 'react'
import { drawRomaneio, guardada, previewGesso, previewLabel, previewPesado, previewSuporte, RAZAO, ROMANEIO } from '../lib/zpl'
import { norm } from '../lib/store'
import { exemploIntro, RAZAO_INTRO } from '../lib/intro'
import { loadQr, previewQr, QR_TAMANHOS, qrPadrao, type QrEtiqueta } from '../lib/qr'
import { Flutua, Icon, Previa } from '../ui'
import { GlassSearch, type GlassSearchLayer } from '../components/liquid-glass/glass-search'

export type Tipo = 'encontro' | 'gesso' | 'intro' | 'qr' | 'suporte' | 'pesado' | 'romaneio'

let exemplo: QrEtiqueta | undefined
const exemploQr = () => (exemplo ??= [...loadQr().itens, ...qrPadrao()].find((x) => x.tipo === 'professor' && x.url)!)

const razaoQr = () => { const t = QR_TAMANHOS[exemploQr().tamanho]; return t.w / t.h }

const VERDE = 'rgb(57 223 24 / 0.55)'
const fundo = (classe: string) => <div aria-hidden className={`${classe} absolute inset-0 -z-10`} />

// Lista de tipos. Para um tipo novo, acrescente aqui. `claro`: cartão claro, com texto escuro.
const TIPOS: { id: Tipo; nome: string; texto: string; acao: string; previa: (px: number) => HTMLCanvasElement; razao: number; cor: string; claro?: boolean; anel?: string; painel: ReactNode }[] = [
  { id: 'encontro', nome: 'Encontro', texto: 'Adesivo 40 × 25 mm com o nome do projeto e o número do encontro.', acao: 'Escolher projeto', previa: (px) => previewLabel({ pt: 'Brilhante[mente]', en: 'Bright Ideas' }, '1', px), razao: RAZAO.encontro, cor: 'bg-maker', claro: true, painel: fundo('year-stripes') },
  { id: 'qr', nome: 'QR Code', texto: 'Adesivo da caixa do projeto, 60 × 40 ou 100 × 70 mm: nome, complemento, caixa e o QR code.', acao: 'Escolher projeto', previa: (px) => previewQr(exemploQr(), 1, px, '#fff'), get razao() { return razaoQr() }, cor: 'bg-white', claro: true, painel: fundo('qr-quadros') },
  { id: 'gesso', nome: 'Pó de Gesso', texto: 'Adesivo 40 × 25 mm fixo, “Pó de Gesso - 1kg”, com o logo Mundo Maker.', acao: 'Escolher quantidade', previa: previewGesso, razao: RAZAO.encontro, cor: 'bg-maker-deep', painel: fundo('bg-mint/90') },
  { id: 'intro', nome: 'Intro Parcial', texto: 'Adesivo 60 × 40 mm da caixa: nome do projeto, quantos vão dentro e para quantos alunos. Em português ou inglês.', acao: 'Escolher projeto', previa: exemploIntro, razao: RAZAO_INTRO, cor: 'bg-white', claro: true, anel: 'rgb(255 255 255 / 0.5)', painel: fundo('bg-maker') },
  { id: 'suporte', nome: 'Suporte de cola quente', texto: 'Adesivo 100 × 70 mm fixo, “Suporte de cola quente”, com o logo Mundo Maker.', acao: 'Escolher quantidade', previa: previewSuporte, razao: RAZAO.fixa, cor: 'bg-ink', painel: fundo('qr-quadros-verde') },
  { id: 'pesado', nome: 'Caixa pesada', texto: 'Adesivo vermelho 100 × 70 mm: “PESADO” e o aviso para não colocar a caixa em cima das demais.', acao: 'Escolher quantidade', previa: previewPesado, razao: RAZAO.fixa, cor: 'bg-pesado', anel: 'rgb(217 43 32 / 0.28)', painel: fundo('faixa-atencao') },
  { id: 'romaneio', nome: 'Romaneio', texto: 'Etiqueta 150 × 100 mm da caixa coletiva: escola, número do volume e o QR code que abre o PDF.', acao: 'Escolher PDF', previa: (px) => guardada('r', ROMANEIO.w, px, () => drawRomaneio({ escola: 'Arqui', volumes: 4, link: ENDERECO, n: 1 })), razao: RAZAO.romaneio, cor: 'bg-white', claro: true, painel: fundo('year-stripes') },
]
const CAMADAS: GlassSearchLayer[] = [
  { value: 'tipos', label: 'Etiquetas', icon: Icon.tag, items: TIPOS.map((t) => ({ value: t.id, label: t.nome, description: t.texto, icon: Icon.tag })) },
]

const SEM_ROMANEIO = CAMADAS.map((c) => ({ ...c, items: c.items?.filter((i) => i.value !== 'romaneio') }))

export function Tipo({ onPick, semRomaneio = false }: { onPick: (t: Tipo) => void; semRomaneio?: boolean }) {
  const [busca, setBusca] = useState('')
  const lista = TIPOS.filter((t) => !(semRomaneio && t.id === 'romaneio') && (!busca.trim() || norm(t.nome).includes(norm(busca))))

  return (
    <section className="mx-auto flex w-full min-h-screen max-w-4xl flex-1 flex-col px-5 py-10 md:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <h1 className="text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.05] font-bold tracking-tight">Qual etiqueta vamos imprimir?</h1>
        <GlassSearch
          label="Buscar tipo de etiqueta"
          placeholder="Buscar etiqueta"
          layers={semRomaneio ? SEM_ROMANEIO : CAMADAS}
          className="w-full shrink-0 text-ink md:w-[260px]"
          onQueryChange={setBusca}
          onAction={(item) => onPick(item.value as Tipo)}
          empty="Nenhuma etiqueta com esse nome."
        />
      </div>

      <ul className="mt-8 flex flex-col gap-6">
        {lista.map((t) => (
          <li key={t.id}>
            <Flutua sombra="rounded-[40px] shadow-[0_30px_50px_-18px_rgb(15_26_18/0.62)]">
            <button
              type="button"
              data-abre={t.id === 'encontro' ? 'cardapio' : t.id}
              onClick={() => onPick(t.id)}
              className={`relative isolate grid min-h-[300px] w-full grid-cols-1 overflow-hidden rounded-[40px] ${t.cor} text-left ${t.claro ? 'text-ink' : 'text-white'} shadow-[0_18px_36px_-18px_rgb(15_26_18/0.6)] outline-none focus-visible:ring-4 focus-visible:ring-maker/50 md:min-h-[360px] md:grid-cols-[1.05fr_1fr]`}
            >
              <span className="flex flex-col justify-between gap-8 p-8 md:p-10">
                <span className={`flex size-12 items-center justify-center rounded-2xl [&_svg]:size-6 ${t.claro ? 'bg-mint text-maker-deep' : 'bg-white/20'}`}>{Icon.tag}</span>
                <span>
                  <span className="block text-[clamp(2.6rem,6vw,4.2rem)] leading-none font-extrabold tracking-tight">{t.nome}</span>
                  <span className={`mt-4 block max-w-sm text-[15px] leading-snug ${t.claro ? 'text-ink/70' : t.id === 'pesado' ? 'text-white' : 'text-white/90'}`}>{t.texto}</span>
                </span>
                <span className={`flex items-center gap-2 text-[15px] font-bold ${t.claro ? 'text-maker-deep' : ''}`}>{t.acao} <span className="seta">{Icon.arrow}</span></span>
              </span>
              <span className="relative flex min-h-[200px] items-center justify-center p-6">
                {t.painel}
                <Previa aosPoucos desenha={t.previa} largura={256} razao={t.razao} className="inclina box-content w-53 rounded-2xl bg-white p-1.5 md:w-61" style={{ boxShadow: `0 0 0 10px ${t.anel ?? VERDE}, 0 18px 40px rgb(0 0 0 / 0.25)` }} />
              </span>
            </button>
            </Flutua>
          </li>
        ))}
      </ul>
      {lista.length === 0 && <p role="status" className="mt-6 text-sm font-semibold text-alert">Nenhuma etiqueta com esse nome.</p>}
    </section>
  )
}
