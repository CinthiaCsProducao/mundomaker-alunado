/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/screens/Romaneio.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { GlassButton } from '../components/liquid-glass/glass-button'
import { GlassCard } from '../components/liquid-glass/glass-card'
import { GlassSlideToConfirm } from '../components/liquid-glass/glass-slide-to-confirm'
import { GlassTabs } from '../components/liquid-glass/glass-tabs'
import { GlassInput } from '../components/liquid-glass/glass-input'
import { imprimir } from '../lib/historico'
import { drawQr, drawRomaneio, nomeRomaneio, ROMANEIO, RAZAO } from '../lib/zpl'
import { buildRomaneioZpl, controleCsv, lerEsquerdaRomaneio, lerRomaneio, salvarEsquerdaRomaneio, type FonteRomaneio, type Registro } from '../lib/romaneio'
import { lerPdf } from '../lib/romaneio-pdf'
import { escolherPasta, gravar, liberada, pastaGuardada, temPasta, type Pasta } from '../lib/pasta'
import { Icon, Previa, QtyNumber, type PrinterState, avisoImpressora } from '../ui'
import { useCelular } from '../lib/celular'

const dia = (s: number) => new Date(s * 1000).toLocaleDateString('pt-BR')

// Romaneio: recebe o PDF (e o Excel, se quiser), guarda e imprime uma etiqueta 150 × 100 mm por volume, só com escola, QR e volume.
export function Romaneio({ printer, onRefresh, fonte, servidor, user, admin }: { printer: PrinterState; onRefresh: () => void; fonte: FonteRomaneio; servidor: boolean; user: string; admin: boolean }) {
  const [xlsx, setXlsx] = useState<File | null>(null)
  const [pdf, setPdf] = useState<File | null>(null)
  const [escola, setEscola] = useState('')
  const [volumes, setVolumes] = useState(1)
  // falso quando não deu para ler o total: a pessoa precisa informar antes de guardar
  const [volOk, setVolOk] = useState(true)
  const [salvo, setSalvo] = useState<Registro | null>(null)
  const [de, setDe] = useState(1)
  const [ate, setAte] = useState(1)
  // todos os volumes, ou só um pedaço (do 4 ao 10)
  const [modo, setModo] = useState<'todos' | 'escolher'>('todos')
  const [pasta, setPasta] = useState<Pasta | null>(null)
  const [lista, setLista] = useState<Registro[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [sobre, setSobre] = useState(false)
  const [apagar, setApagar] = useState('')
  const [esq, setEsq] = useState(lerEsquerdaRomaneio)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const volRef = useRef<HTMLDivElement>(null)
  const celular = useCelular()
  // Sem a lista dos guardados (na aba), quem cuida dos arquivos é o outro sistema: não há pasta nem controle aqui.
  const controla = !!fonte.listar
  const gravaPasta = controla && temPasta()

  const carregar = useCallback(() => fonte.listar?.().then(setLista, (e: Error) => setMsg({ ok: false, text: e.message })), [fonte])
  useEffect(() => { if (controla) pastaGuardada().then((p) => p && setPasta(p)) }, [controla])
  useEffect(() => { if (servidor) carregar() }, [servidor, carregar])

  const link = salvo?.link ?? fonte.exemplo
  const etiqueta = { escola, volumes, link }
  const desenha = useCallback(() => drawRomaneio({ escola, volumes, link, n: Math.min(de, volumes) }), [escola, volumes, link, de])
  const desenhaQr = useCallback((px: number) => drawQr(link, px), [link])
  const ready = !celular && !!salvo && printer.status === 'ready' && !!printer.device
  const total = ate - de + 1
  const quais = total === volumes ? '' : total === 1 ? ` (volume ${de})` : ` (volumes ${de} a ${ate})`
  const mexer = (d: number) => { const n = Math.max(0, Math.min(ROMANEIO.esquerdaMax, esq + d)); setEsq(n); salvarEsquerdaRomaneio(n) }
  const setVol = (n: number) => { const v = Math.max(1, Math.min(999, Math.round(n) || 1)); setVolumes(v); setModo('todos'); setDe(1); setAte(v) }
  /** Guardado: a tela desce até a escolha dos volumes, com o QR e o botão de imprimir logo abaixo. */
  const desce = () => setTimeout(() => volRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80)

  async function receber(arqs: File[]) {
    setMsg(null)
    const x = arqs.find((f) => /\.xlsx$/i.test(f.name))
    const p = arqs.find((f) => /\.pdf$/i.test(f.name))
    if (!x && !p) return setMsg({ ok: false, text: 'Escolha o PDF do romaneio.' })
    if (salvo) { setSalvo(null); setXlsx(null); setPdf(null) }
    if (p) setPdf(p)
    // com o Excel já lido, o PDF que chega depois não muda os dados
    if (!x && xlsx && !salvo) return
    setOcupado(true)
    try {
      const r = x ? await lerRomaneio(x) : await lerPdf(p!)
      if (x) setXlsx(x)
      setEscola(r.escola)
      setVol(r.volumes)
      setVolOk(r.volumes > 0)
      if (!r.volumes) setMsg({ ok: false, text: 'Não consegui ler o total de volumes nesse arquivo. Aperte no número e digite.' })
      else if (!r.escola) setMsg({ ok: false, text: 'Não achei o nome da escola. Preencha aqui embaixo.' })
      else if (r.conferir) setMsg({ ok: false, text: `Confira o total de volumes: a numeração desse Excel tem número pulado ou repetido, ou não bate com o resumo. Usei ${r.volumes}.` })
    } catch (e) {
      if (!x) setPdf(null)
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setOcupado(false)
    }
  }

  async function guardar() {
    if (!pdf) return
    setMsg(null)
    setOcupado(true)
    try {
      if (pasta) {
        if (!(await liberada(pasta))) throw new Error('O navegador não deixou gravar na pasta. Aperte de novo e escolha “Permitir”.')
        const d = new Date()
        const data = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        await gravar(pasta, `${data} ${escola.trim()}`, xlsx ? [xlsx, pdf] : [pdf]).catch(() => { throw new Error('Não consegui gravar na pasta. Confira se ela ainda existe ou escolha outra.') })
      }
      const r = await fonte.guardar(pdf, { escola: escola.trim(), volumes })
      setSalvo(r)
      setMsg({ ok: true, text: pasta ? `Guardado na pasta “${pasta.name}” e no app. Confira o QR e imprima.` : controla ? 'Guardado no app. Falta pôr o arquivo na pasta do OneDrive.' : 'Guardado. Confira o QR e imprima.' })
      carregar()
      desce()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setOcupado(false)
    }
  }

  async function send(a: number, b: number, what: string, teste = false) {
    setMsg(null)
    if (!printer.device) throw new Error('sem impressora')
    try {
      // de 20 em 20, para um envio grande não travar a ponte
      const todos = Array.from({ length: b - a + 1 }, (_, k) => a + k)
      const partes = []
      for (let i = 0; i < todos.length; i += 20) {
        const nums = todos.slice(i, i + 20)
        partes.push({ quantidade: nums.length, zpl: () => nums.map((n) => buildRomaneioZpl(etiqueta, n, esq)).join('\n') })
      }
      await imprimir(printer.device, {
        tipo: 'romaneio', descricao: `${escola.trim()} · ${a === b ? `Volume ${a}` : `Volumes ${a} a ${b}`} de ${volumes}`, escola: escola.trim(),
        itens: todos.map((n) => ({ nome: `Volume ${n}/${volumes}`, quantidade: 1 })), teste,
      }, partes)
      setMsg({ ok: true, text: what })
    } catch (err) {
      onRefresh()
      setMsg({ ok: false, text: 'A impressora não recebeu tudo. Confira a ponte de impressão, veja qual foi o último volume que saiu e aperte “Escolher” para continuar do seguinte.' })
      throw err
    }
  }

  function reimprimir(r: Registro) {
    setSalvo(r)
    setEscola(r.escola)
    setVol(r.volumes)
    setXlsx(null)
    setPdf(null)
    setMsg(null)
    desce()
  }
  function exportar() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([controleCsv(lista)], { type: 'text/csv;charset=utf-8' }))
    a.download = 'controle-romaneios.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const falta = !pdf ? 'Falta escolher o PDF.' : !escola.trim() ? 'Preencha o nome da escola.' : !volOk ? 'Informe o total de volumes.' : gravaPasta && !pasta ? 'Escolha a pasta do OneDrive.' : ''
  const mini = 'rounded-full bg-white px-3 py-1 text-sm font-semibold ring-1 pill'
  const Arquivo = ({ f, nome }: { f: File | null; nome: string }) => (
    <span className={`min-w-0 max-w-full truncate rounded-full px-3 py-1 text-sm font-semibold ${f ? 'bg-maker text-ink' : 'bg-white text-ink/55 ring-1 ring-ink/10'}`}>{f ? `✓ ${f.name}` : nome}</span>
  )

  return (
    <section className="relative isolate flex-1 pb-20">
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[260px] bg-maker md:h-[300px]" />
      <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
        <div className="pt-6 pb-8 text-ink md:pt-10">
          <p className="text-[15px] font-semibold opacity-80">Etiqueta 150 × 100 mm</p>
          <h1 className="mt-1 text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.02] font-extrabold tracking-tight">Romaneio</h1>
          <p className="mt-1 text-[clamp(1.1rem,2.2vw,1.5rem)] font-semibold opacity-85">Uma etiqueta por volume, com o QR do PDF</p>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
          <GlassCard tint={0.5} className="min-w-0 rounded-[32px] p-6 lg:sticky lg:top-6">
            <p className="text-sm font-semibold text-ink/70">Como vai sair</p>
            <div className="mt-4 flex justify-center rounded-3xl bg-paper/80 p-6">
              <Previa desenha={desenha} largura={420} razao={RAZAO.romaneio} alt={`Etiqueta: ${nomeRomaneio(escola)}, volume ${de} de ${volumes}`} className="w-full max-w-[420px] rounded-xl bg-white shadow-[0_12px_30px_-8px_rgb(15_26_18/0.35)]" />
            </div>
            <p className="mt-4 text-sm text-ink/60">
              {salvo ? 'Este já é o QR certo.' : 'O QR desta prévia é só um exemplo: o certo aparece depois de guardar.'} Escuridão {ROMANEIO.escuridao}.
            </p>
          </GlassCard>

          <GlassCard material="tinted" tint={0.9} className="min-w-0 bg-white rounded-[32px] p-6 md:p-8">
            {!servidor && <p role="alert" className="mb-6 text-[15px] font-semibold text-alert">Sem conexão com o servidor: não dá para guardar o PDF agora.</p>}
            <h2 className="text-lg font-bold">Arquivos</h2>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setSobre(true) }}
              onDragLeave={() => setSobre(false)}
              onDrop={(e) => { e.preventDefault(); setSobre(false); receber([...e.dataTransfer.files]) }}
              className={`mt-3 flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-4 py-6 text-center transition outline-none focus-visible:ring-2 focus-visible:ring-maker ${sobre ? 'border-maker bg-mint' : 'border-maker/40 bg-mint/50 hover:bg-mint'}`}
            >
              <span className="text-[15px] font-semibold">Solte aqui o PDF do romaneio, ou aperte para escolher</span>
              <span className="flex max-w-full flex-wrap justify-center gap-2"><Arquivo f={pdf} nome="PDF" /><Arquivo f={xlsx} nome="Excel, se quiser guardar junto" /></span>
            </button>
            <input ref={fileRef} type="file" multiple hidden accept=".xlsx,.pdf" aria-label="Arquivos do romaneio" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) receber(l) }} />

            {(xlsx || pdf || salvo) && (
              <div className="cresce">
                <fieldset disabled={!!salvo} className={`mt-8 min-w-0 ${salvo ? 'pointer-events-none opacity-60' : ''}`}>
                  <Field name="escola" className="flex flex-col gap-2">
                    <FieldLabel className="px-1 text-lg font-bold">Escola</FieldLabel>
                    <GlassInput size="lg" value={escola} onValueChange={(v: string) => setEscola(v)} start={Icon.tag} material="tinted" className="w-full bg-white" />
                  </Field>
                  <h2 className="mt-6 text-lg font-bold">Total de volumes</h2>
                  <p className="mt-1 text-sm text-ink/60">{volOk ? 'Veio do arquivo. Aperte no número se precisar corrigir.' : 'Aperte no número e digite o total.'}</p>
                  <div className="mt-3"><QtyNumber value={volumes} onChange={(n) => { setVol(n); setVolOk(true); setMsg(null) }} max={999} label="Total de volumes" /></div>
                </fieldset>
                {volOk && volumes > 1 && (
                  <div ref={volRef} className="mt-8 scroll-mt-6">
                    <h2 className="text-lg font-bold">Quais volumes imprimir</h2>
                    <GlassTabs
                      aria-label="Quais volumes imprimir"
                      size="lg"
                      className="mt-3"
                      options={[{ value: 'todos', label: `Todos (${volumes})` }, { value: 'escolher', label: 'Escolher' }]}
                      value={modo}
                      onValueChange={(v) => { setModo(v); if (v === 'todos') { setDe(1); setAte(volumes) } }}
                    />
                    {modo === 'escolher' && (
                      <div className="cresce">
                        <div className="flex flex-wrap items-center gap-2 pt-4 text-[15px] font-semibold md:gap-3 max-md:[&_.qty-edit]:w-18 max-md:[&_.qty-edit]:min-w-0 max-md:[&_.qty-edit]:px-1 max-md:[&_.qty-view]:min-w-17 max-md:[&_.qty-view]:px-2">
                          Do volume <QtyNumber value={de} onChange={(n) => { setDe(n); if (n > ate) setAte(n) }} max={volumes} label="Primeiro volume" />
                          até o <QtyNumber value={ate} onChange={(n) => { setAte(n); if (n < de) setDe(n) }} max={volumes} label="Último volume" />
                        </div>
                        <p className="mt-2 text-sm text-ink/60">Aperte nos números para mudar. {total === 1 ? `Sai só o ${de}/${volumes}.` : `Saem ${total} etiquetas: do ${de}/${volumes} ao ${ate}/${volumes}.`}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {!salvo && (
              <>
                {controla && <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl bg-mint/60 px-4 py-3 text-[15px]">
                  {gravaPasta ? (
                    <>
                      <span className="min-w-[200px] flex-1"><b>Pasta do OneDrive:</b> {pasta ? `“${pasta.name}”. O arquivo vai para lá.` : 'escolha uma vez; o navegador lembra.'}</span>
                      <GlassButton size="sm" onClick={() => escolherPasta().then((p) => p && setPasta(p), () => setMsg({ ok: false, text: 'O navegador não abriu essa pasta. Escolha outra.' }))}>{pasta ? 'Trocar' : 'Escolher pasta'}</GlassButton>
                    </>
                  ) : (
                    <span><b>Pasta do OneDrive:</b> este navegador não grava em pastas. Use o Chrome ou o Edge, ou coloque o arquivo na pasta à mão.</span>
                  )}
                </div>}
                {falta && <p className="mt-4 text-[15px] font-semibold text-ink/60">{falta}</p>}
                <GlassButton size="lg" material="tinted" className="mt-4 w-full bg-maker text-ink" disabled={!!falta || ocupado || !servidor} onClick={guardar}>
                  {ocupado ? 'Guardando…' : 'Guardar e criar o QR'}
                </GlassButton>
              </>
            )}

            {salvo && (
              <div className="cresce">
                <h2 className="mt-8 text-lg font-bold">Confira o QR antes de imprimir</h2>
                <div className="mt-3 flex flex-col items-center gap-5 rounded-3xl bg-mint/60 p-5 sm:flex-row">
                  <Previa desenha={desenhaQr} largura={208} razao={1} alt="QR que vai sair na etiqueta" className="w-52 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1 text-[15px]">
                    <p className="font-semibold">{celular ? 'Este é o QR da etiqueta. Toque no botão para ver o PDF que ele abre.' : 'Aponte a câmera do celular para o quadrado. Tem que abrir o PDF deste romaneio.'}</p>
                    <p className="mt-1 text-ink/60">É o mesmo QR que sai na etiqueta.{salvo.expira ? ` Vale até ${dia(salvo.expira)}.` : ''}</p>
                    <a href={salvo.link} target="_blank" rel="noreferrer" className={`${mini} mt-3 inline-block text-maker-deep ring-maker/30`}>Abrir o PDF aqui</a>
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-mint/60 px-4 py-3 text-[15px]">
                  <span className="min-w-[220px] flex-1"><b>Posição no rolo:</b> {(esq / 8).toFixed(1)} mm da borda. Se sair deslocada, mova.</span>
                  <GlassButton size="sm" aria-label="Mover a etiqueta para a esquerda" onClick={() => mexer(-8)}>← 1 mm</GlassButton>
                  <GlassButton size="sm" aria-label="Mover a etiqueta para a direita" onClick={() => mexer(8)}>1 mm →</GlassButton>
                </div>
                {!ready && <p className="mt-4 text-[15px] font-semibold text-alert">{avisoImpressora(printer, celular)}</p>}
                <div className="mt-6 flex flex-col gap-4">
                  <GlassButton size="lg" disabled={!ready} onClick={() => send(de, de, `Teste enviado: volume ${de}/${volumes}. Se saiu certa, deslize para imprimir tudo.`, true).catch(() => {})}>
                    Testar 1 etiqueta
                  </GlassButton>
                  <GlassSlideToConfirm size="lg" disabled={!ready} fillClassName="bg-maker text-ink" onConfirm={() => send(de, ate, `${total} ${total === 1 ? 'etiqueta enviada' : 'etiquetas enviadas'} para a ZT231${quais}.`)} pendingLabel="Enviando…" successLabel="Enviado" errorLabel="Não foi" resetAfter={2500} shimmer={false} icon={Icon.printer}>
                    {`Deslize para imprimir ${total}${quais}`}
                  </GlassSlideToConfirm>
                </div>
              </div>
            )}
            {msg && <p role="status" className={`cresce mt-4 text-[15px] font-semibold ${msg.ok ? 'text-maker-deep' : 'text-alert'}`}>{msg.text}</p>}
          </GlassCard>
        </div>

        {controla && <GlassCard material="tinted" tint={0.9} className="mt-6 bg-white rounded-[32px] p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Controle</h2>
            <GlassButton size="sm" disabled={!lista.length} onClick={exportar}>Baixar para o Excel</GlassButton>
          </div>
          {lista.length === 0 ? (
            <p className="mt-3 text-[15px] text-ink/60">Nenhum romaneio guardado ainda.</p>
          ) : (
            <ul className="scroll-thin mt-3 max-h-[420px] divide-y divide-ink/8 overflow-y-auto">
              {lista.map((r) => {
                const vencido = r.expira * 1000 < Date.now()
                return (
                  <li key={r.codigo} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pr-2">
                    <span className="min-w-[180px] flex-1">
                      <span className="block font-semibold break-words">{r.escola}</span>
                      <span className="block text-sm text-ink/55">{dia(r.criado)}{vencido ? ', PDF expirado' : ''}</span>
                    </span>
                    <span className="flex flex-wrap gap-2">
                      {!vencido && <a href={r.link} target="_blank" rel="noreferrer" className={`${mini} text-maker-deep ring-maker/30`}>Abrir PDF</a>}
                      {!vencido && <button type="button" onClick={() => reimprimir(r)} className={`${mini} text-maker-deep ring-maker/30`}>Reimprimir</button>}
                      {(admin || r.por === user) && (apagar === r.codigo
                        ? <button type="button" onBlur={() => setApagar('')} onClick={() => { setApagar(''); fonte.apagar?.(r.codigo).then(() => { if (salvo?.codigo === r.codigo) setSalvo(null); carregar() }, (e: Error) => setMsg({ ok: false, text: e.message })) }} className={`${mini} bg-alert! text-white ring-alert`}>Apagar mesmo</button>
                        : <button type="button" onClick={() => setApagar(r.codigo)} className={`${mini} text-alert ring-alert/30`}>Apagar</button>)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </GlassCard>}
      </div>
    </section>
  )
}
