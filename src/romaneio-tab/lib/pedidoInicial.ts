/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: app/src/lib/pedidoInicial.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
/**
 * Pré-preenchimento do pedido (`<RomaneioTab pedidoInicial={...} />`): transforma o pedido
 * do sistema de fora nos campos da tela. Nada é aproximado: o que não casa vai para
 * `naoEncontrados`, que a tela mostra.
 */
import { Product } from '../types';
import { agruparProjetos, nomeBaseProjeto } from './projectGroups';
import { parseSchoolYear } from './schoolYears';

/** Formato que o Facilite já envia. `base`, `comp` e `prof` são os campos da tela (kits). */
export type PedidoInicial = {
  chave: string;               // muda a cada envio; é o que faz o pedido ser aplicado de novo
  escola: string;
  linha?: string;
  itens: Array<{ serie: string; projeto: string; base: number; comp: number; prof: number; introdutorio?: boolean }>;
};

/** Sem acento e sem maiúscula; "1", "1º" e "primeiro" valem o mesmo. */
export const chaveDeNome = (s: string): string => String(s || '')
  .replace(/[º°]/g, ' ').replace(/[\[\]]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\bprimeir[oa]\b/g, '1').replace(/[^a-z0-9]+/g, ' ').trim();

const chaveSerie = (s: string): string | null => {
  try { return String(parseSchoolYear(s).label); } catch { return null; }
};

export function preencherPedido(pedido: PedidoInicial, produtos: Product[]) {
  const quantities: Record<string, number> = {}, teacher: Record<string, number> = {}, anos: Record<string, string> = {};
  const naoEncontrados: string[] = [];

  // Um projeto = (série do catálogo, nome), com a Base e a Complementar juntas, como na tela.
  const projetos = new Map<string, { nomes: Set<string>; serie: string; base?: Product; comp?: Product; intro: boolean }>();
  for (const [chave, caixas] of Object.entries(agruparProjetos(produtos)) as Array<[string, Product[]]>) {
    const [serie, bruto, tipo] = chave.split('___');
    const nome = nomeBaseProjeto(bruto);
    const id = `${serie}___${nome}`;
    const p = projetos.get(id) ?? { nomes: new Set<string>(), serie, intro: false };
    p.nomes.add(chaveDeNome(nome));
    caixas.forEach((c: any) => { if (c.nomeNoRomaneio) p.nomes.add(chaveDeNome(c.nomeNoRomaneio)); });
    if (tipo === 'Complementar') p.comp = caixas[0];
    else { p.base = caixas[0]; p.intro = caixas.some((c: any) => c.introdutorio); }
    projetos.set(id, p);
  }

  for (const it of pedido.itens) {
    if (!(it.base > 0 || it.comp > 0 || it.prof > 0)) continue;
    const rotulo = `${it.serie} · ${it.projeto}${it.introdutorio ? ' (introdutório)' : ''}: ${it.base || 0} base, ${it.comp || 0} compl., ${it.prof || 0} prof.`;
    const alvo = chaveDeNome(it.projeto);
    let achados = [...projetos.values()].filter(p => p.nomes.has(alvo));
    if (it.introdutorio) { const intro = achados.filter(p => p.intro); if (intro.length) achados = intro; }
    else achados = achados.filter(p => !p.intro);
    const serie = chaveSerie(it.serie);
    const naSerie = achados.filter(p => chaveSerie(p.serie) === serie);
    const escolhido = serie && naSerie.length === 1 ? naSerie[0] : achados.length === 1 ? achados[0] : null;
    const principal = escolhido?.base ?? escolhido?.comp;
    if (!escolhido?.base || !principal) { naoEncontrados.push(rotulo); continue; }
    const id = escolhido.base.id;
    if (it.base > 0) quantities[id] = (quantities[id] || 0) + it.base;
    const idComp = escolhido.comp?.id;
    if (it.comp > 0) {
      if (idComp) quantities[idComp] = (quantities[idComp] || 0) + it.comp;
      else naoEncontrados.push(`${it.serie} · ${it.projeto}: ${it.comp} complementar (o projeto não tem complementar).`);
    }
    if ((it.prof || 0) > 0) teacher[id] = (teacher[id] || 0) + (it.prof as number);
    // Projeto pedido em outra série: vale a série do pedido.
    if (serie && chaveSerie(escolhido.serie) !== serie) {
      const destino = serie;
      [escolhido.base.id, escolhido.comp?.id].forEach(x => { if (x) anos[x] = destino; });
    }
  }
  return { quantities, teacher, anos, naoEncontrados };
}
