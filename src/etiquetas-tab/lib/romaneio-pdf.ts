/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/aba/romaneio-pdf.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Versão da aba: não lê o texto do PDF (a biblioteca pesa 1,7 MB e usa um worker por URL, que o webpack do CRA não aceita).
// A escola vem do nome do arquivo e a tela pede o total de volumes. O Excel do romaneio continua sendo lido.
import { escolaDoNome, type LidoDoExcel } from './romaneio'

export async function lerPdf(arq: File): Promise<LidoDoExcel> {
  const cab = new TextDecoder('latin1').decode(await arq.slice(0, 1024).arrayBuffer())
  if (!cab.includes('%PDF-')) throw new Error('Este arquivo não é um PDF.')
  return { escola: escolaDoNome(arq.name), volumes: 0, conferir: true }
}
