/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: app/src/components/Revisor.tsx
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import { useMemo, useRef, useState } from 'react';
import { lerArquivos, revisar, ResultadoDaRevisao, RevisaoDaEscola, Gravidade } from '../lib/revisor';

/**
 * Revisor: cola o pedido (com ou sem cabeçalho), solta os .xlsx ou o .zip,
 * e cada escola sai APROVADO / ATENÇÃO / REPROVADO com o motivo em uma linha.
 * A conta é toda de `src/lib/revisor.ts` (motor + catálogo), nada aqui.
 */

const COR: Record<RevisaoDaEscola['status'], string> = {
  APROVADO: 'var(--color-brand-green-deep)', 'ATENÇÃO': 'var(--color-prof)', REPROVADO: 'var(--color-danger)'
};
const ROTULO: Record<Gravidade, string> = { erro: 'Erro', aviso: 'Atenção', estilo: 'Estilo', info: 'Info' };
const ORDEM = { REPROVADO: 0, 'ATENÇÃO': 1, APROVADO: 2 } as const;

const caixa = { background: 'var(--color-c-panel)', border: '1px solid var(--color-c-line)', borderRadius: 8 } as const;

export function Revisor() {
  const [pedido, setPedido] = useState('');
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [res, setRes] = useState<ResultadoDaRevisao | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [detalhe, setDetalhe] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const linhasDoPedido = pedido.split(/\r?\n/).filter(l => l.trim()).length;
  const escolasNoPedido = useMemo(() => new Set(pedido.split(/\r?\n/).map(l => l.split(/\t|;/)[0]?.trim()).filter(Boolean)).size, [pedido]);

  const adicionar = (fs: FileList | null) => {
    if (!fs) return;
    const novos = [...fs].filter(f => /\.(xlsx|zip)$/i.test(f.name));
    setArquivos(a => [...a.filter(x => !novos.some(n => n.name === x.name)), ...novos]);
  };

  const rodar = async () => {
    setErro(''); setRes(null); setOcupado(true);
    try {
      const lidos = await lerArquivos(await Promise.all(arquivos.map(async f => ({ nome: f.name, dados: await f.arrayBuffer() }))));
      if (!lidos.length) throw new Error('Nenhum .xlsx encontrado nos arquivos enviados.');
      const r = await revisar(pedido, lidos);
      r.escolas.sort((a, b) => ORDEM[a.status] - ORDEM[b.status] || a.escola.localeCompare(b.escola));
      setRes(r);
    } catch (e: any) { setErro(e?.message || String(e)); }
    finally { setOcupado(false); }
  };

  const conta = (s: RevisaoDaEscola['status']) => res?.escolas.filter(e => e.status === s).length ?? 0;

  const relatorioTexto = () => !res ? '' : [
    `Revisão de romaneios — ${new Date().toLocaleString('pt-BR')}`,
    `${conta('APROVADO')} aprovados · ${conta('ATENÇÃO')} atenção · ${conta('REPROVADO')} reprovados`, '',
    ...res.escolas.flatMap(e => [
      `${e.status}  ${e.escola}  —  ${e.volumes} vol / ${e.peso.toFixed(3)} kg (motor: ${e.volumesMotor} vol)`,
      ...e.achados.filter(a => detalhe || a.gravidade === 'erro' || a.gravidade === 'aviso')
        .map(a => `   [${ROTULO[a.gravidade]}] ${a.arquivo ? a.arquivo.split('/').pop() + ': ' : ''}${a.texto}`), ''
    ]),
    ...(res.semPedido.length ? ['Arquivos sem escola no pedido:', ...res.semPedido.map(s => '   ' + s)] : [])
  ].join('\n');

  const pronto = linhasDoPedido > 0 && arquivos.length > 0 && !ocupado;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8" style={{ color: 'var(--color-c-text)' }}>
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Revisor de romaneios</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-c-dim)' }}>
          Confere cada romaneio pronto contra o pedido e contra o motor: quantidade, peso, relação, regras físicas, volumes a mais e o documento.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        <section style={caixa} className="p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <label htmlFor="pedido" className="text-sm font-semibold">1 · Pedido</label>
            <span className="text-xs" style={{ color: 'var(--color-c-faint)' }}>
              {linhasDoPedido ? `${linhasDoPedido} linhas · ${escolasNoPedido} escola(s)` : 'cole direto da planilha'}
            </span>
          </div>
          <textarea
            id="pedido" value={pedido} onChange={e => setPedido(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && pronto) rodar(); }}
            spellCheck={false} placeholder={'Albertino Gonçalves\t1º ano\tRodopios\t7\t0\t1\n…\n\nEscola · Série · Projeto · Base · Complementar · Professor — com ou sem cabeçalho.'}
            className="h-64 w-full resize-y rounded p-3 text-xs outline-none"
            style={{ fontFamily: 'var(--font-app-mono)', background: 'var(--color-c-base)', border: '1px solid var(--color-c-line)', color: 'var(--color-c-text)', tabSize: 4 }}
          />
        </section>

        <section style={caixa} className="flex flex-col p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm font-semibold">2 · Romaneios</span>
            {arquivos.length > 0 && <button onClick={() => setArquivos([])} className="text-xs underline" style={{ color: 'var(--color-c-faint)' }}>limpar</button>}
          </div>
          <button
            onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
            onDrop={e => { e.preventDefault(); setArrastando(false); adicionar(e.dataTransfer.files); }}
            className="flex flex-1 min-h-32 flex-col items-center justify-center rounded border-2 border-dashed p-4 text-center text-sm transition-colors"
            style={{ borderColor: arrastando ? 'var(--color-brand-green-deep)' : 'var(--color-c-line-2)', background: arrastando ? 'var(--color-c-base)' : 'transparent', color: 'var(--color-c-dim)' }}
          >
            <strong style={{ color: 'var(--color-c-text)' }}>Solte os .xlsx ou o .zip aqui</strong>
            <span className="mt-1 text-xs">ou clique para escolher · subpastas do .zip são lidas</span>
          </button>
          <input ref={input} type="file" multiple accept=".xlsx,.zip" hidden onChange={e => { adicionar(e.target.files); e.target.value = ''; }} />
          {arquivos.length > 0 && (
            <ul className="mt-3 max-h-28 overflow-auto text-xs" style={{ color: 'var(--color-c-dim)' }}>
              {arquivos.map(f => (
                <li key={f.name} className="flex justify-between gap-2 py-0.5">
                  <span className="truncate">{f.name}</span>
                  <button onClick={() => setArquivos(a => a.filter(x => x !== f))} aria-label={`remover ${f.name}`}>×</button>
                </li>
              ))}
            </ul>
          )}
          <button
            onClick={rodar} disabled={!pronto}
            className="mt-4 rounded px-4 py-2.5 text-sm font-bold disabled:opacity-40"
            style={{ background: 'var(--color-brand-green)', color: 'var(--color-c-on-accent)' }}
          >
            {ocupado ? 'Revisando…' : 'Revisar'} <span className="ml-1 text-xs font-normal opacity-70">Ctrl+Enter</span>
          </button>
        </section>
      </div>

      {erro && <div className="mt-4 rounded p-3 text-sm" style={{ background: 'var(--color-danger-deep)', color: 'var(--color-danger)' }}>{erro}</div>}

      {res && (
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(['REPROVADO', 'ATENÇÃO', 'APROVADO'] as const).map(s => (
              <span key={s} className="rounded px-3 py-1 text-sm font-bold" style={{ border: `1px solid ${COR[s]}`, color: COR[s] }}>{conta(s)} {s.toLowerCase()}</span>
            ))}
            <label className="ml-auto flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-c-dim)' }}>
              <input type="checkbox" checked={detalhe} onChange={e => setDetalhe(e.target.checked)} /> mostrar estilo e info
            </label>
            <button onClick={() => navigator.clipboard.writeText(relatorioTexto())} className="rounded px-3 py-1 text-xs font-semibold" style={{ border: '1px solid var(--color-c-line-2)' }}>Copiar relatório</button>
          </div>

          {res.semPedido.length > 0 && res.escolas.length > 1 && (
            <div className="mb-3 rounded p-3 text-xs" style={{ ...caixa, color: 'var(--color-prof)' }}>
              <strong>{res.semPedido.length} arquivo(s) de escolas fora do pedido (ignorados):</strong> {res.semPedido.map(s => s.split('/').pop()).join(' · ')}
            </div>
          )}

          <div className="space-y-2">
            {res.escolas.map(e => {
              const visiveis = e.achados.filter(a => detalhe || a.gravidade === 'erro' || a.gravidade === 'aviso');
              return (
                <details key={e.escola} open={e.status !== 'APROVADO'} style={{ ...caixa, borderLeft: `4px solid ${COR[e.status]}` }}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                    <span className="w-24 text-xs font-bold" style={{ color: COR[e.status] }}>{e.status}</span>
                    <span className="flex-1 font-semibold">{e.escola}</span>
                    <span className="text-xs tabular-nums" style={{ color: 'var(--color-c-dim)' }}>
                      {e.volumes} vol · {e.peso.toFixed(3)} kg
                      {e.volumesMotor > 0 && e.volumes !== e.volumesMotor && <> · motor {e.volumesMotor} vol</>}
                    </span>
                  </summary>
                  <div className="px-4 pb-3 text-sm">
                    <div className="mb-1 text-xs" style={{ color: 'var(--color-c-faint)' }}>{e.arquivos.map(a => a.split('/').pop()).join(' · ') || '—'}</div>
                    {visiveis.length === 0
                      ? <p className="text-xs" style={{ color: 'var(--color-c-dim)' }}>Tudo confere com o pedido e com o motor.</p>
                      : <ul className="space-y-1">{visiveis.map((a, i) => (
                          <li key={i} className="flex gap-2 text-xs leading-relaxed">
                            <span className="w-14 shrink-0 font-bold" style={{ color: a.gravidade === 'erro' ? 'var(--color-danger)' : a.gravidade === 'aviso' ? 'var(--color-prof)' : 'var(--color-c-faint)' }}>{ROTULO[a.gravidade]}</span>
                            <span>{a.arquivo && <span style={{ color: 'var(--color-c-faint)' }}>{a.arquivo.split('/').pop()}: </span>}{a.texto}</span>
                          </li>))}</ul>}
                  </div>
                </details>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
