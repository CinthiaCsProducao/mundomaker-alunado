/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: src/lib/revisor.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
/**
 * Revisor de romaneios prontos (.xlsx) contra o pedido colado da planilha.
 *
 * Duas fontes de verdade, nenhuma delas o próprio arquivo:
 *  1. O MOTOR: gera o romaneio de referência do mesmo pedido, escreve com o
 *     mesmo exportador e lê de volta com o mesmo leitor. Quantidade, peso,
 *     relação, nº de volumes e layout comparam linha a linha com o que a casa
 *     mandou — sem regra de formato duplicada aqui.
 *  2. O CATÁLOGO: regras físicas recontadas volume a volume no arquivo
 *     (12 unidades, 18 kg, piso 6, destino, exclusivas, suporte).
 *
 * Roda no navegador e no Node (exceljs + jszip, sem disco).
 */
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { Product } from '../types';
import { products as catalogoFixo } from '../data/products';
import { ICONES_XLSX } from '../data/iconesXlsx';
import { lerScript, resolverPedido, resolverProjeto, agruparCatalogo, normalizar, PedidoDoScript } from './pedidoScript';
import { generateManifest, cleanProjectName, extractSequence, unidadesDaCaixa, TETO_UNIDADES, PESO_MAXIMO_KG } from './packaging';
import { montarWorkbook } from './exportXlsx';
import { numeroDaLinha, anoDaLinhaCurto, categoriaDaCaixa } from './formatoRomaneio';

/* ------------------------------------------------------------------------ */
/*  Pedido colado                                                            */
/* ------------------------------------------------------------------------ */

const ehNumero = (s: string) => /^\s*\d+([.,]\d+)?\s*$/.test(s);

/**
 * Aceita o que se copia da planilha: com ou sem cabeçalho, TAB ou ";".
 *  - 6 colunas: Escola | Série | Projeto | Base | Complementar | Professor
 *  - 7+ colunas (export "Alunado e Projetos"): Escola | Alunado | Série | Projeto | Base | Comp | Prof
 * Linha de projeto sem nenhuma quantidade é ignorada (como no script).
 */
export function lerPedidoColado(texto: string, linha = 'Linha 1'): PedidoDoScript[] {
  const brutas = String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!brutas.length) throw new Error('Cole as linhas do pedido (Escola, Série, Projeto, Base, Complementar, Professor).');
  const sep = brutas[0].includes('\t') ? '\t' : ';';
  const rows = brutas.map(l => l.split(sep).map(c => c.trim()));
  const temCabecalho = !rows[0].some(ehNumero) && rows.length > 1 && rows[1].some(ehNumero);
  const dados = temCabecalho ? rows.slice(1) : rows;
  const n = Math.max(...dados.map(r => r.length));
  let idx = n >= 7 ? [0, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5];
  if (temCabecalho) {
    const h = rows[0].map(normalizar);
    const ix = (re: RegExp) => h.findIndex(x => re.test(x));
    const porNome = [ix(/^escola/), ix(/^(serie|ano)$/), ix(/^projeto/), ix(/^(base|kits)$/), ix(/^comp/), ix(/^prof/)];
    if (porNome.every(i => i >= 0)) idx = porNome;
  }
  if (n < 6) throw new Error(`O pedido tem ${n} colunas; esperado 6 (Escola, Série, Projeto, Base, Complementar, Professor).`);
  const tsv = ['Escola\tSérie\tProjeto\tBase\tComplementar\tProfessor\tLinha',
    ...dados.filter(r => r[idx[0]] && r[idx[2]]).map((r, i) => {
      const c = idx.map(j => r[j] ?? '');
      for (const k of [3, 4, 5]) if (c[k] && !ehNumero(c[k])) throw new Error(`Linha ${i + 1} do pedido: "${c[k]}" não é quantidade.`);
      return [...c.map((v, k) => k >= 3 ? (v || '0').replace(',', '.') : v), linha].join('\t');
    })].join('\n');
  return lerScript(tsv);
}

/* ------------------------------------------------------------------------ */
/*  Leitura do .xlsx                                                         */
/* ------------------------------------------------------------------------ */

export interface LinhaLida { r: number; vol: number; caixa: string; dim: string; produto: string; destino: string; tipo: string; qnt: number; peso: number; seq: string; relacao: string; check: string }
export interface Imagem { col: number; row: number; twoCell: boolean; icone: string | null }
export interface RomaneioLido {
  arquivo: string; titulo: string; escola: string; qvol: number; peso: number;
  linhas: LinhaLida[]; imagens: Imagem[]; larguras: string; fontes: string[]; rodape: string;
  /** Linhas de produto com QNT que não é número: não entram na conta, então viram achado. */
  linhasIlegiveis: string[];
}

const b64 = (s: string) => { const bin = atob(s.replace(/^data:[^,]+,/, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
let ICONES: Array<[string, Uint8Array]> | null = null;
const icones = () => ICONES ??= Object.entries(ICONES_XLSX).map(([k, v]) => [k.replace(/\.png$/, ''), b64(String(v))]);
const igual = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

const texto = (v: any): string => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') return texto(v.result ?? v.text ?? (v.richText ? v.richText.map((x: any) => x.text).join('') : ''));
  return String(v).trim();
};

export async function lerRomaneio(nome: string, dados: ArrayBuffer | Uint8Array): Promise<RomaneioLido> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(dados as any);
  const ws = wb.worksheets[0];
  const V = (r: number, c: number) => texto(ws.getCell(r, c).value);
  let hdr = 0;
  for (let r = 10; r < 120 && !hdr; r++) if (/^volume/i.test(V(r, 2))) hdr = r;
  const linhas: LinhaLida[] = [];
  const linhasIlegiveis: string[] = [];
  let vol = 0, caixa = '', dim = '';
  for (let r = hdr + 1; hdr && r <= ws.rowCount; r++) {
    const p = V(r, 5);
    if (V(r, 2) && /^\d+$/.test(V(r, 2))) { vol = Number(V(r, 2)); caixa = V(r, 3) || caixa; dim = V(r, 4) || dim; }
    if (!p || /^produto$/i.test(p) || !(/^\(L/.test(p) || / - /.test(p) || /suporte/i.test(p))) continue;
    if (!ehNumero(V(r, 8))) { linhasIlegiveis.push(`linha ${r}: QNT "${V(r, 8)}" em ${p.slice(0, 40)}`); continue; }
    linhas.push({ r, vol, caixa, dim, produto: p, destino: V(r, 6), tipo: V(r, 7), qnt: Number(V(r, 8)), peso: Number(V(r, 9)) || 0, seq: V(r, 10).replace(/^Caixa\s*/i, ''), relacao: V(r, 11), check: V(r, 12) });
  }
  const imagens: Imagem[] = ws.getImages().map(i => {
    const buf = new Uint8Array((wb.getImage(Number(i.imageId)) as any).buffer);
    const ic = icones().find(([, b]) => igual(b, buf));
    return { col: Math.floor(i.range.tl.nativeCol), row: Math.floor(i.range.tl.nativeRow), twoCell: !!(i.range as any).br, icone: ic ? ic[0] : null };
  });
  const fontes = new Set<string>();
  ws.eachRow(row => row.eachCell(c => { if (c.value != null && c.font?.name) fontes.add(c.font.name); }));
  const rod: string[] = [];
  for (let r = Math.max(1, ws.rowCount - 25); r <= ws.rowCount; r++) for (let c = 2; c <= 12; c++) rod.push(V(r, c));
  return {
    arquivo: nome, titulo: V(2, 2), escola: V(4, 2), qvol: Number(V(7, 3)) || 0, peso: Number(V(8, 3)) || 0, linhas, imagens,
    larguras: Array.from({ length: 13 }, (_, i) => Math.round((ws.getColumn(i + 1).width ?? 0) * 10) / 10).join(','),
    fontes: [...fontes], rodape: rod.join(' '), linhasIlegiveis
  };
}

/** .xlsx soltos ou .zip (com subpastas). Ignora lixo do Office (~$...). */
export async function lerArquivos(arqs: Array<{ nome: string; dados: ArrayBuffer | Uint8Array }>): Promise<RomaneioLido[]> {
  const out: RomaneioLido[] = [];
  for (const a of arqs) {
    if (/\.zip$/i.test(a.nome)) {
      const z = await JSZip.loadAsync(a.dados as any, { decodeFileName: (b: any) => new TextDecoder().decode(b) } as any);
      for (const [n, f] of Object.entries(z.files)) {
        if (f.dir || !/\.xlsx$/i.test(n) || /(^|\/)~\$/.test(n)) continue;
        out.push(await lerRomaneio(n, await f.async('uint8array')));
      }
    } else if (/\.xlsx$/i.test(a.nome) && !/^~\$/.test(a.nome)) out.push(await lerRomaneio(a.nome, a.dados));
  }
  return out;
}

/* ------------------------------------------------------------------------ */
/*  Revisão                                                                  */
/* ------------------------------------------------------------------------ */

/** erro reprova; aviso pede olho humano; estilo e info não mudam o status. */
export type Gravidade = 'erro' | 'aviso' | 'estilo' | 'info';
export interface Achado { gravidade: Gravidade; arquivo?: string; texto: string }
export interface RevisaoDaEscola {
  escola: string; status: 'APROVADO' | 'ATENÇÃO' | 'REPROVADO';
  arquivos: string[]; volumes: number; peso: number; volumesMotor: number; pesoMotor: number; achados: Achado[];
}
export interface ResultadoDaRevisao { escolas: RevisaoDaEscola[]; semPedido: string[]; duplicados: string[][] }

const nomeLimpo = (p: string) => p.replace(/^\(L[^)]*\)\s*/, '');
const destinoCanon = (d: string) => /aluno e prof/i.test(d) ? 'Aluno e Professor' : /prof|mediador/i.test(d) ? 'Professor' : 'Aluno';
const chave = (l: LinhaLida) => `${nomeLimpo(l.produto)} | ${destinoCanon(l.destino)} | ${l.tipo} | ${l.seq}`;
const rel = (s: string) => s.replace(/\s+/g, ' ').trim();
const ehSuporte = (p: string) => /suporte de cola quente/i.test(p);
const tipoVolume = (c: string) => { const n = normalizar(c); return /coletiva/.test(n) ? 'coletiva' : /tubo/.test(n) ? 'tubo' : /plast/.test(n) ? 'plastica' : /espag|embalagem/.test(n) ? 'espaguete' : n; };

/** Produto do catálogo de uma linha do papel, para contar unidades. */
function indiceDoCatalogo(cat: Product[]) {
  const m = new Map<string, Product>();
  const proj = (s: string) => normalizar(cleanProjectName(s)).replace(/^introdutorio /, '').replace(/ complementar$/, '');
  for (const p of cat) {
    const n = proj(p.name), s = extractSequence(p), c = categoriaDaCaixa(p as any);
    for (const k of [`${n}|${c}|${s}`, `${n}|${c}`, n]) if (!m.has(k)) m.set(k, p);
  }
  return (l: LinhaLida) => { const n = proj(nomeLimpo(l.produto)); return m.get(`${n}|${l.tipo}|${l.seq}`) ?? m.get(`${n}|${l.tipo}`) ?? m.get(n); };
}

function agruparPorChave(linhas: LinhaLida[]) {
  const m = new Map<string, { q: number; kg: number; rel: Set<string> }>();
  for (const l of linhas) {
    const k = chave(l); const o = m.get(k) ?? { q: 0, kg: 0, rel: new Set<string>() };
    o.q += l.qnt; o.kg += l.peso; o.rel.add(rel(l.relacao)); m.set(k, o);
  }
  return m;
}

const dentro = (a: string, b: string) => { const x = normalizar(a).replace(/^colegio /, ''), y = normalizar(b).replace(/^colegio /, ''); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

export async function revisar(textoDoPedido: string, arquivos: RomaneioLido[], opcoes: { linha?: string; catalogo?: Product[] } = {}): Promise<ResultadoDaRevisao> {
  const cat = opcoes.catalogo ?? catalogoFixo;
  const pedidos = lerPedidoColado(textoDoPedido, opcoes.linha);
  const doCatalogo = indiceDoCatalogo(cat);
  const escolas: RevisaoDaEscola[] = [];

  // Arquivo -> escola: pelo nome na célula B4 ou pelo nome do arquivo; com uma escola só, todos são dela.
  const dono = new Map<RomaneioLido, PedidoDoScript>();
  const semPedido: string[] = [];
  for (const a of arquivos) {
    const p = pedidos.find(p => normalizar(a.escola) === normalizar(p.escola)) ?? pedidos.find(p => dentro(a.escola, p.escola)) ?? pedidos.find(p => dentro(a.arquivo.split('/').pop()!.replace(/\.xlsx$/i, '').replace(/ - L1\d.*$/i, ''), p.escola));
    if (p) dono.set(a, p); else semPedido.push(a.arquivo);
  }
  // Uma escola só e nenhum arquivo casou pelo nome: os arquivos são dela.
  if (pedidos.length === 1 && dono.size === 0) { arquivos.forEach(a => dono.set(a, pedidos[0])); semPedido.length = 0; }
  // Mesmo romaneio em duas pastas (o Arqui de 66 e de 63 volumes).
  const porAssinatura = new Map<string, string[]>();
  for (const a of arquivos) { const destinos = [...new Set(a.linhas.map(l => destinoCanon(l.destino)))].sort().join('+'); const k = `${normalizar(a.escola)}|${destinos}`; porAssinatura.set(k, [...(porAssinatura.get(k) ?? []), a.arquivo]); }
  const duplicados = [...porAssinatura.values()].filter(v => v.length > 1);

  const avaliacoes: Array<[PedidoDoScript, RomaneioLido[], string]> = [];
  for (const ped of pedidos) {
    const todos = arquivos.filter(a => dono.get(a) === ped);
    const dup = duplicados.find(d => d.filter(x => todos.some(a => a.arquivo === x)).length > 1);
    if (!dup) { avaliacoes.push([ped, todos, '']); continue; }
    for (const v of dup) avaliacoes.push([ped, todos.filter(a => a.arquivo === v || !dup.includes(a.arquivo)), ` [versão: ${v}]`]);
  }
  for (const [pedOriginal, meus, sufixo] of avaliacoes) {
    const ped: PedidoDoScript = { ...pedOriginal, itens: pedOriginal.itens.map(i => ({ ...i })) };
    const A: Achado[] = [];
    const add = (gravidade: Gravidade, t: string, arquivo?: string) => A.push({ gravidade, texto: t, arquivo });

    // ---- referência pelo motor
    const grupos = agruparCatalogo(cat);
    for (const it of ped.itens) {
      const r0 = resolverProjeto(grupos, it.projeto, it.serie);
      if (r0.ok) continue;
      const sem = it.projeto.replace(/^(a|o|os|as)\s+/i, '');
      const alt = [sem, 'Os ' + sem, 'A ' + sem, 'O ' + sem, sem.replace(/s$/i, ''), sem + 's'].find(n => resolverProjeto(grupos, n, it.serie).ok);
      if (alt) { add('info', `Pedido: "${it.projeto}" lido como "${alt}" (nome do catálogo).`); it.projeto = alt; }
    }
    for (const it of ped.itens) {
      const g = resolverProjeto(grupos, it.projeto, it.serie).ok?.grupo;
      if (g && !it.comp && g.comp.some(c => (c as any).volumeIsolado)) it.comp = Math.ceil(it.base / 6);
    }
    const pediuSuporte = ped.itens.some(it => ehSuporte(it.projeto));
    const res = resolverPedido(ped, cat);
    res.erros.forEach(e => add('erro', `Pedido: ${e}`));
    res.avisos.forEach(e => add(/confirme que a escola usa|não é série/.test(e) ? 'info' : 'aviso', `Pedido: ${e}`));
    let refLinhas: LinhaLida[] = [], ref: RomaneioLido | null = null, volumesMotor = 0, pesoMotor = 0;
    if (res.itens.length) {
      const m = generateManifest(res.itens, ped.escola, ped.data, ped.linha, opcoes.catalogo ? { catalogo: cat } : {});
      volumesMotor = m.summary.totalVolumes; pesoMotor = m.summary.totalWeight;
      const wb = await montarWorkbook(m);
      ref = await lerRomaneio('(motor)', new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer));
      refLinhas = ref.linhas;
    }
    if (!meus.length) {
      add('erro', 'Nenhum romaneio desta escola entre os arquivos enviados.');
      escolas.push({ escola: ped.escola, status: 'REPROVADO', arquivos: [], volumes: 0, peso: 0, volumesMotor, pesoMotor, achados: A });
      continue;
    }

    // ---- 1. conteúdo contra o motor (todas as partes da escola somadas)
    const todas = meus.flatMap(a => a.linhas);
    const esp = agruparPorChave(refLinhas), got = agruparPorChave(todas);
    for (const k of new Set([...esp.keys(), ...got.keys()])) {
      const e = esp.get(k), g = got.get(k);
      if (!pediuSuporte && ehSuporte(k)) continue;
      const pk = doCatalogo({ produto: k.split(' | ')[0], tipo: k.split(' | ')[2], seq: k.split(' | ')[3] } as LinhaLida) as any;
      if (pk?.volumeIsolado && e && g && g.q !== e.q) {
        add(g.q < e.q ? 'erro' : 'aviso', `Maleta complementar ${k}: ${g.q}; ⌈alunos ÷ 6⌉ = ${e.q}${g.q > e.q ? ' (só vale se a escola informou mais grupos, como o São José)' : ''}.`);
        continue;
      }
      if (!g) { add('erro', `FALTANDO: ${k} — o pedido pede QNT ${e!.q}.`); continue; }
      if (!e) { add('erro', `NÃO PEDIDO: ${k} — QNT ${g.q} no romaneio.`); continue; }
      if (e.q !== g.q) add('erro', `QNT de ${k}: pedido ${e.q}, romaneio ${g.q}.`);
      if (Math.abs(e.kg - g.kg) > 0.005) add('erro', `PESO de ${k}: esperado ${e.kg.toFixed(3)} kg, romaneio ${g.kg.toFixed(3)} kg.`);
      const ehAlunosPorKit = (r: string) => /^1 ?x ?[1-4] Alunos$/i.test(r);
      const relDif = [...g.rel].filter(r => !e.rel.has(r));
      const relKit = relDif.filter(r => ehAlunosPorKit(r) && [...e.rel].every(ehAlunosPorKit));
      if (relKit.length) add('info', `Relação de ${k}: "${relKit.join('", "')}" (a escola usa outro nº de alunos por kit).`);
      const relErr = relDif.filter(r => !relKit.includes(r));
      if (relErr.length) add('erro', `RELAÇÃO de ${k}: "${relErr.join('", "')}" — o padrão é "${[...e.rel].join('", "')}".`);
    }

    // ---- 2. regras físicas e documento, por arquivo
    let volumes = 0, peso = 0;
    const prefixo = `(L${numeroDaLinha(ped.linha)}.${anoDaLinhaCurto()})`;
    for (const a of meus) {
      const f = a.arquivo;
      const vols = new Map<number, LinhaLida[]>();
      a.linhas.forEach(l => vols.set(l.vol, [...(vols.get(l.vol) ?? []), l]));
      const nums = [...vols.keys()].sort((x, y) => x - y);
      volumes += nums.length;
      const soma = a.linhas.reduce((s, l) => s + l.peso, 0); peso += soma;
      a.linhasIlegiveis.forEach(x => add('aviso', `Linha de produto não lida (${x}); confira à mão.`, f));
      if (nums.some((n, i) => n !== i + 1)) add('erro', `Numeração dos volumes não é 1, 2, 3…: ${nums.slice(0, 10).join(', ')}`, f);
      if (a.qvol !== nums.length) add('erro', `Resumo diz ${a.qvol} volumes; a tabela tem ${nums.length}.`, f);
      if (Math.abs(a.peso - soma) > 0.005) add('erro', `Resumo diz ${a.peso.toFixed(3)} kg; a soma das linhas é ${soma.toFixed(3)} kg.`, f);

      type Vol = { n: number; dest: string; tipo: string; u: number; kg: number; isolado: boolean; linhas: LinhaLida[] };
      const V: Vol[] = nums.map(n => {
        const ls = vols.get(n)!;
        const u = ls.reduce((s, l) => {
          if (ehSuporte(l.produto)) { const p: any = doCatalogo(l); return s + Math.ceil(l.qnt / (p?.basesPorCaixa || 4)) * unidadesDaCaixa(p); }
          const p = doCatalogo(l); return s + (p ? unidadesDaCaixa(p) : 2) * l.qnt;
        }, 0);
        return { n, dest: [...new Set(ls.map(l => destinoCanon(l.destino)))].join(' + '), tipo: tipoVolume(ls[0].caixa), u, kg: ls.reduce((s, l) => s + l.peso, 0), isolado: ls.some(l => (doCatalogo(l) as any)?.volumeIsolado), linhas: ls };
      });
      for (const v of V) {
        if (v.dest.includes(' + ')) add('erro', `Vol ${v.n}: mistura ${v.dest}.`, f);
        if (v.tipo !== 'coletiva') { if (new Set(v.linhas.map(l => cleanProjectName(nomeLimpo(l.produto)))).size > 1) add('erro', `Vol ${v.n} (${v.linhas[0].caixa}): embalagem exclusiva com mais de um projeto.`, f); continue; }
        if (v.u > TETO_UNIDADES + 1e-6) add('erro', `Vol ${v.n}: ${+v.u.toFixed(1)} unidades (máx. 12).`, f);
        if (v.kg > PESO_MAXIMO_KG + 0.0005) add('erro', `Vol ${v.n}: ${v.kg.toFixed(3)} kg (máx. 18).`, f);
        if (!/52\s*x\s*38\s*x\s*32/i.test(v.linhas[0].dim)) add('erro', `Vol ${v.n}: dimensão da coletiva "${v.linhas[0].dim}".`, f);
      }
      for (const d of ['Aluno', 'Professor']) {
        const g = V.filter(v => v.tipo === 'coletiva' && v.dest === d && !v.isolado);
        if (g.reduce((s, v) => s + v.u, 0) >= 6) g.filter(v => v.u < 6 - 1e-6).forEach(v => add('erro', `Vol ${v.n} (${d}): só ${+v.u.toFixed(1)} unidades (piso 6).`, f));
      }
      const colProf = V.filter(v => v.tipo === 'coletiva' && v.dest === 'Professor');
      const exclProf = V.filter(v => v.tipo !== 'coletiva' && v.dest === 'Professor');
      if (colProf.length && exclProf.some(x => x.n < colProf[colProf.length - 1].n)) add('erro', 'Tubo/plástica do professor numerado antes de uma coletiva do professor.', f);

      // suporte
      const sup = a.linhas.filter(l => ehSuporte(l.produto));
      for (const l of sup) {
        const p: any = doCatalogo(l), max = p?.basesPorCaixa || 4, kg = p?.weight ?? 0;
        if (l.qnt > max) add('erro', `Suporte com QNT ${l.qnt} numa linha (máx. ${max} por caixa: uma linha por caixa).`, f);
        if (kg && Math.abs(l.peso - l.qnt * kg) > 0.0005) add('erro', `Peso do suporte: QNT ${l.qnt} deveria pesar ${(l.qnt * kg).toFixed(3)} kg, está ${l.peso.toFixed(3)}.`, f);
        if (destinoCanon(l.destino) !== 'Professor') add('erro', 'Suporte de cola quente fora do material do professor.', f);
      }
      if (sup.length && colProf.length) {
        const ult = colProf[colProf.length - 1];
        const ultLinhas = ult.linhas.slice(-sup.length);
        if (sup.some(l => l.vol !== ult.n) || !ultLinhas.every(ehSuporteL)) add('erro', `Suporte não está nas últimas linhas da última coletiva do professor (vol ${ult.n}).`, f);
      }

      // documento
      const semPrefixo = a.linhas.filter(l => !l.produto.startsWith(prefixo));
      if (semPrefixo.length) add(semPrefixo.every(l => ehSuporte(l.produto)) ? 'estilo' : 'erro', `${semPrefixo.length} linha(s) sem o prefixo ${prefixo}: ${[...new Set(semPrefixo.map(l => l.produto.slice(0, 40)))].slice(0, 3).join('; ')}`, f);
      if (ref && a.titulo !== ref.titulo) add('erro', `Título "${a.titulo}" (esperado "${ref.titulo}").`, f);
      if (!a.imagens.some(i => i.icone === 'logo')) add('erro', 'Logo da Mundo Maker ausente.', f);
      a.imagens.filter(i => !i.icone).forEach(i => add('aviso', `Imagem que não é ícone oficial (coluna ${i.col + 1}, linha ${i.row + 1}).`, f));
      a.imagens.filter(i => i.twoCell).forEach(i => add('estilo', `Imagem "${i.icone ?? '?'}" ancorada em duas células (deforma ao mexer na coluna).`, f));
      const tipos = new Set(V.map(v => v.tipo));
      const icon = new Set(a.imagens.map(i => i.icone).filter(x => x && x !== 'logo') as string[]);
      for (const t of tipos) if (![...icon].some(i => i.startsWith(t.slice(0, 5)))) add('erro', `Gabarito sem a foto de "${t}".`, f);
      for (const t of ['TESTEMUNHA', 'CONFERENTE']) if (!a.rodape.toUpperCase().includes(t)) add('estilo', `Bloco de assinatura "${t}" ausente.`, f);
      if (ref && a.larguras !== ref.larguras) add('estilo', 'Larguras das colunas diferentes do padrão.', f);
      const fx = a.fontes.filter(x => ref && !ref.fontes.includes(x)); if (fx.length) add('estilo', `Fonte fora do padrão: ${fx.join(', ')}.`, f);
    }

    if (!todas.some(l => ehSuporte(l.produto))) add('info', 'Sem suporte de cola quente (não está no pedido).');
    // ---- 3. frete: volumes a mais que o motor
    if (volumesMotor && volumes > volumesMotor) add('aviso', `${volumes} volumes; o motor fecha o mesmo pedido em ${volumesMotor} (${volumes - volumesMotor} a mais de frete).`);
    if (sufixo) add('erro', 'Há mais de um arquivo com o mesmo romaneio desta escola; cada versão foi avaliada em separado. Deixe só a correta.');

    const temErro = A.some(x => x.gravidade === 'erro'), temAviso = A.some(x => x.gravidade === 'aviso');
    escolas.push({ escola: ped.escola + sufixo, status: temErro ? 'REPROVADO' : temAviso ? 'ATENÇÃO' : 'APROVADO', arquivos: meus.map(a => a.arquivo), volumes, peso: +peso.toFixed(3), volumesMotor, pesoMotor: +pesoMotor.toFixed(3), achados: A });
  }
  return { escolas, semPedido, duplicados };
}

const ehSuporteL = (l: LinhaLida) => ehSuporte(l.produto);
