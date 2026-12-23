/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/partida.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// A partida do app, atrás da tela de carregar: o vidro, o controle deslizante e a placa de vídeo ficam prontos antes de a
// tela aparecer, inteira e com tudo no lugar. Usada pelo site (main.tsx) e pela aba (src/aba).
import { prepareGlassEngine } from '../components/liquid-glass/engine'
import { aquece, paraDeAquecer } from './aquece'

/** Tempo mínimo da tela de carregar: a animação aparece em vez de piscar. */
const MINIMO = 750
/** Tempo máximo esperando a placa depois de o app estar montado (primeira visita): passou disso, o app abre assim mesmo. */
const MAXIMO = 1800

const quadro = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()))
const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, Math.max(0, ms)))

/** O que segurava a primeira abertura de um projeto: o desenhista do controle deslizante e a formatação de números. */
async function preparaControles() {
  new Intl.NumberFormat('pt-BR').format(1)
  const m = await import('../components/liquid-glass/controls/glass/runtime')
  m.getGlassRuntime()
}

/** Resolve quando a tela de carregar pode sair. `desde`: quando ela apareceu (performance.now). `monta`: põe o app na página. */
export async function prepara({ monta, appPronto, desde, minimo = MINIMO }: { monta: () => void; appPronto: Promise<void>; desde: number; minimo?: number }) {
  // a tela de carregar aparece antes de qualquer trabalho
  await quadro()
  await espera(0)
  const vidro = prepareGlassEngine()
  // (Junto com o vidro, na mesma placa: ver lendGlass, em engine.ts.)
  const controles = preparaControles().catch(() => {})
  monta()
  // os controles ganham no máximo mais 0,3 s: se demorarem, terminam de se preparar com o app já aberto
  const tudo = vidro.then((v) => (v ? Promise.race([controles, espera(300)]) : undefined)).catch(() => {})
  // o app já está montado: a placa se prepara para o resto enquanto o vidro termina
  const quente = appPronto.then(aquece).catch(() => {})
  await Promise.race([Promise.all([appPronto, tudo, quente]), appPronto.then(() => espera(MAXIMO)), espera(10000)])
  await espera(minimo - (performance.now() - desde))
  paraDeAquecer()
  // dois quadros: o vidro já está desenhado quando a tela de carregar sai
  await quadro()
  await quadro()
}
