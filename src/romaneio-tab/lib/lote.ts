/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: src/lib/lote.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
/**
 * Lote: vários pedidos do script viram vários `.xlsx` num `.zip`.
 *
 * Regras (revisão de 17/12/2026):
 * - **Resolução com erro não gera arquivo.** Projeto não encontrado, série
 *   ambígua, quantidade perdida: um romaneio parcial sairia como se estivesse
 *   completo. A escola entra no relatório como `ERRO` e fica de fora do .zip.
 * - **Auditoria REPROVADA gera o arquivo, marcado**: o nome começa com
 *   `REPROVADO_` e o relatório lista os erros. Nunca sai com cara de certo.
 * - Dados provisórios (peso/embalagem a confirmar) viram `ATENÇÃO`.
 * - `_RELATORIO.txt` dentro do .zip diz o que aconteceu com cada escola.
 * - Mesmo motor, mesma auditoria e o mesmo `.xlsx` da tela.
 */

import { Manifest, Product } from '../types';
import { generateManifest, dividirPorDestino, saiEmDuasRemessas, auditManifest } from './packaging';
import { montarWorkbook } from './exportXlsx';
import { lerScript, resolverPedido, PedidoDoScript } from './pedidoScript';

export type StatusDoLote = 'APROVADO' | 'ATENÇÃO' | 'REPROVADO' | 'ERRO';

export interface RelatorioDaEscola {
  escola: string;
  status: StatusDoLote;
  volumes: number;
  peso: number;
  erros: string[];
  avisos: string[];
  arquivos: string[];
}

export interface ArquivoDoLote { name: string; data: Uint8Array }

const AVISO_CRITICO = /PESO A CONFIRMAR|EMBALAGEM A CONFIRMAR|SEM PRODUTO NO CATÁLOGO/i;

/* ------------------------------ ZIP (sem compressão) ------------------------------ */

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(dados: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < dados.length; i++) c = TABELA_CRC[(c ^ dados[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** .zip "armazenado" (sem compressão): o .xlsx já é um zip, comprimir não ganha nada. */
export function montarZip(arquivos: ArquivoDoLote[]): Uint8Array {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let deslocamento = 0;
  const agora = new Date();
  const hora = ((agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1)) & 0xFFFF;
  const dia = (((Math.max(1980, agora.getFullYear()) - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate()) & 0xFFFF;
  const usados = new Set<string>();
  const unico = (bruto: string) => {
    const ponto = bruto.lastIndexOf('.');
    const base = ponto > 0 ? bruto.slice(0, ponto) : bruto;
    const ext = ponto > 0 ? bruto.slice(ponto) : '';
    let cand = base + ext, n = 2;
    while (usados.has(cand.toLowerCase())) cand = `${base} (${n++})${ext}`;
    usados.add(cand.toLowerCase());
    return cand;
  };

  for (const arq of arquivos) {
    const nome = enc.encode(unico(arq.name));
    const dados = arq.data, crc = crc32(dados), tam = dados.length;

    const lh = new Uint8Array(30 + nome.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); lv.setUint16(10, hora, true); lv.setUint16(12, dia, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, tam, true); lv.setUint32(22, tam, true);
    lv.setUint16(26, nome.length, true); lv.setUint16(28, 0, true);
    lh.set(nome, 30);
    partes.push(lh, dados);

    const ch = new Uint8Array(46 + nome.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, hora, true); cv.setUint16(14, dia, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, tam, true); cv.setUint32(24, tam, true);
    cv.setUint16(28, nome.length, true); cv.setUint32(42, deslocamento, true);
    ch.set(nome, 46);
    central.push(ch);
    deslocamento += lh.length + tam;
  }

  const tamCentral = central.reduce((s, c) => s + c.length, 0);
  const fim = new Uint8Array(22), ev = new DataView(fim.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, arquivos.length, true); ev.setUint16(10, arquivos.length, true);
  ev.setUint32(12, tamCentral, true); ev.setUint32(16, deslocamento, true);

  const total = partes.reduce((s, p) => s + p.length, 0) + tamCentral + fim.length;
  const saida = new Uint8Array(total);
  let pos = 0;
  for (const p of [...partes, ...central, fim]) { saida.set(p, pos); pos += p.length; }
  return saida;
}

/* ------------------------------------ lote ------------------------------------ */

export const nomeSeguro = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9_\-.]+/g, '_').replace(/^_+|_+$/g, '');

function textoDoRelatorio(rel: RelatorioDaEscola[]): string {
  const linhas = ['RELATÓRIO DO LOTE', ''];
  for (const r of rel) {
    linhas.push(`[${r.status}] ${r.escola} — ${r.volumes} vol, ${r.peso.toFixed(3)} kg`);
    r.arquivos.forEach(a => linhas.push(`    arquivo: ${a}`));
    r.erros.forEach(e => linhas.push(`    ERRO: ${e}`));
    r.avisos.forEach(a => linhas.push(`    aviso: ${a}`));
    linhas.push('');
  }
  return linhas.join('\n');
}

export async function gerarLote(
  entrada: string | PedidoDoScript[],
  opcoes: { catalogo?: Product[] } = {}
): Promise<{ arquivos: ArquivoDoLote[]; relatorio: RelatorioDaEscola[]; zip: Uint8Array | null }> {
  const pedidos = typeof entrada === 'string' ? lerScript(entrada) : entrada;
  const arquivos: ArquivoDoLote[] = [];
  const relatorio: RelatorioDaEscola[] = [];

  for (const p of pedidos) {
    const res = resolverPedido(p, opcoes.catalogo);
    if (res.erros.length > 0 || res.itens.length === 0) {
      relatorio.push({
        escola: p.escola, status: 'ERRO', volumes: 0, peso: 0,
        erros: res.erros.length ? res.erros : ['Nenhum item com quantidade.'], avisos: res.avisos, arquivos: []
      });
      continue;
    }

    const inteiro = generateManifest(res.itens, p.escola, p.data, p.linha, opcoes.catalogo ? { catalogo: opcoes.catalogo } : {});
    const remessas: Array<{ tag: string; manifest: Manifest }> = [];
    const erros: string[] = [];
    if (saiEmDuasRemessas(p.linha) && p.separarRemessas) {
      const d = dividirPorDestino(inteiro, opcoes.catalogo ? { catalogo: opcoes.catalogo } : {});
      d.problemas.forEach(x => erros.push(`Separação de remessas: ${x}`));
      if (d.professor.summary.totalVolumes > 0) remessas.push({ tag: 'Professor', manifest: d.professor });
      if (d.aluno.summary.totalVolumes > 0) remessas.push({ tag: 'Aluno', manifest: d.aluno });
      if (remessas.length === 0) erros.push('A separação de remessas não gerou nenhum volume.');
    } else {
      remessas.push({ tag: '', manifest: inteiro });
    }

    const avisos = [...res.avisos];
    let reprovado = erros.length > 0, provisorio = false, volumes = 0, peso = 0;
    const nomes: string[] = [];
    const novos: ArquivoDoLote[] = [];
    for (const r of remessas) {
      const aud = r.manifest.audit ?? auditManifest(r.manifest);
      volumes += r.manifest.summary.totalVolumes;
      peso += r.manifest.summary.totalWeight;
      if (aud.errors.length) { reprovado = true; erros.push(...aud.errors); }
      for (const w of aud.warnings) {
        avisos.push(w);
        if (AVISO_CRITICO.test(w)) provisorio = true;
      }
      const wb = await montarWorkbook(r.manifest);
      const buf = new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
      const nome = nomeSeguro(`${aud.errors.length ? 'REPROVADO_' : ''}Romaneio_${p.escola}${r.tag ? '_' + r.tag : ''}_${p.data.replace(/\//g, '-')}`) + '.xlsx';
      novos.push({ name: nome, data: buf });
      nomes.push(nome);
    }
    arquivos.push(...novos);
    relatorio.push({
      escola: p.escola, status: reprovado ? 'REPROVADO' : provisorio ? 'ATENÇÃO' : 'APROVADO',
      volumes, peso: Number(peso.toFixed(3)), erros, avisos, arquivos: nomes
    });
  }

  let zip: Uint8Array | null = null;
  if (arquivos.length > 0) {
    zip = montarZip([...arquivos, { name: '_RELATORIO.txt', data: new TextEncoder().encode(textoDoRelatorio(relatorio)) }]);
  }
  return { arquivos, relatorio, zip };
}
