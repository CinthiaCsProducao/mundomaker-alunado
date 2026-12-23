# etiquetas-tab: as Etiquetas Mundo Maker como aba

Pasta pronta para copiar para `src/` do Facilite. É o mesmo app do site das Etiquetas, sem login e sem servidor.

**Não edite nada aqui dentro.** A pasta é gerada: a correção é feita no projeto Etiquetas e a pasta é gerada de novo com `npm run exportar-aba`. O `_gerado.json` traz a data e o MD5 de cada arquivo.

## Como usar

1. Copie a pasta para `src/etiquetas-tab/`.
2. Some ao `package.json` o que está em `dependencias.json` e rode `npm install`. **O React precisa ser 19.2 ou mais novo.**
3. Use:

```jsx
import React, { Suspense } from 'react'
const EtiquetasTab = React.lazy(() => import('./etiquetas-tab'))

<Suspense fallback={null}>
  <EtiquetasTab altura="calc(100vh - 64px)" usuario={{ email, nome }} onRegistrar={registrar} />
</Suspense>
```

O `React.lazy` é recomendado: nada da aba é carregado antes de alguém abri-la.

| Prop | O que faz |
| --- | --- |
| `altura` | Altura útil da aba (padrão `100vh`). Ela rola por dentro. |
| `usuario` | `{ email, nome? }` de quem está operando. Vai em cada evento. |
| `onRegistrar` | Recebe um `EventoEtiqueta` por trabalho de impressão. Precisa **rejeitar** (ou jogar erro) se não salvar: é assim que a aba sabe avisar. |
| `recursos` | `{ romaneioQr, configuracoes, instalador }`. Padrão: `false`, `true`, `true`. |
| `armazenamento` | `{ ler(chave), gravar(chave, valor) }`. Sem ele: `localStorage` com o prefixo `etiquetas:`. |
| `obterLinkRomaneio` | Guarda o PDF e devolve o link público (`https://...`). Sem ela, a tela de Romaneio some mesmo com `romaneioQr: true`. |

### Registrar no Supabase

```js
async function registrar(evento) {
  const { error } = await supabase.from('historico_etiquetas').insert(evento)
  if (error && error.code !== '23505') throw error // 23505: este evento já tinha chegado
}
```

A tabela sugerida está em `docs/historico-evento.md`, no projeto Etiquetas.

### Guardar as listas no Supabase

São três documentos JSON: `projetos`, `qr` e `ajustes`. `ler` devolve `null` quando ainda não existe e **rejeita** quando não conseguiu ler (nesse caso a aba não abre, para não gravar a lista padrão por cima da verdadeira).

```js
const armazenamento = {
  async ler(chave) {
    if (chave === 'ajustes') return JSON.parse(localStorage.getItem('etiquetas:ajustes') ?? 'null')
    const { data, error } = await supabase.from('etiquetas_dados').select('valor').eq('chave', chave).maybeSingle()
    if (error) throw error
    return data?.valor ?? null
  },
  async gravar(chave, valor) {
    if (chave === 'ajustes') return localStorage.setItem('etiquetas:ajustes', JSON.stringify(valor))
    const { error } = await supabase.from('etiquetas_dados').upsert({ chave, valor })
    if (error) throw error
  },
}
```

`ajustes` é a posição da etiqueta no rolo. Ela depende da impressora de cada computador, por isso o exemplo a deixa no `localStorage`.

## O que NÃO vaza para o sistema de fora

- Todo o CSS vale só debaixo de `.etiquetas-tab`, inclusive o reset do Tailwind. As animações têm nome próprio (`etq-`). O Facilite não precisa ter Tailwind.
- Nenhuma marca, camada ou estilo do app é posto em `html`, `body` ou `head`. Menus e janelas abrem dentro da caixa da aba.
- O vidro, a digitação animada e a tela de carregar ligam quando a aba entra na tela e se desligam quando ela sai.
- Sem rotas, sem service worker, sem `/api` e sem link para o site das Etiquetas. A única conversa de rede da aba é com a impressora (`localhost:9100` e `localhost:9101`).

Duas exceções, da biblioteca `@ui-sdk`, que não oferece como desligar:

- Depois de carregada, ela deixa cinco ouvintes que só anotam se a última ação foi no teclado ou no mouse, e uma regra que esconde peças dela mesma. Entram uma vez e não crescem.
- Com uma janela aberta (Configurações, Últimas impressões), a página inteira fica bloqueada e sem rolagem, como em qualquer janela. Ao fechar, volta.

## Impressora: o que precisa mudar em cada computador

A ponte de impressão só aceita sites autorizados. O `instalador/config.json` agora libera dois:

```json
{ "origens": ["https://etiquetas-mundomaker.pages.dev", "https://facilite-mundomaker.vercel.app"] }
```

- **Computador novo:** baixe o instalador pela própria aba (botão `ZT231`) ou use o `instalador-etiquetas.zip`, e rode `Instalar.cmd`.
- **Computador que já imprime pelo site:** rode o `Instalar.cmd` novo uma vez. Sem isso, o Facilite aparece como "ponte desligada" nele.
- O `instalar.ps1` não precisou mudar: ele copia o `config.json`, e é a ponte que o lê. O atalho que ele cria e o site que abre no fim continuam sendo o das Etiquetas.
- Se o Facilite mudar de endereço, inclua o novo em `config.json`, rode `npm run instalador` e depois `npm run exportar-aba`. Endereços de prévia da Vercel não estão liberados.

## Como os componentes se conectam

`index.ts` exporta `aba/EtiquetasTab.tsx`, que lê o armazenamento, prepara o vidro e monta a `Casca.tsx` (topo, telas, impressora e Configurações). A `Casca` é a mesma do site; lá, o `App.tsx` põe login e servidor em volta. Todas as telas imprimem por `lib/historico.ts`, que manda para a ponte (`lib/printer.ts`) e emite o evento depois da resposta.

## Mapa dos arquivos

| Pasta | O que tem |
| --- | --- |
| `aba/` | A entrada, o armazenamento e a tela de carregar |
| `screens/` | Uma tela por tipo de etiqueta, Configurações e Últimas impressões |
| `lib/` | ZPL, impressora, histórico, listas, trocas de tela |
| `components/liquid-glass/` | O vidro |
| `data/` | Listas padrão de projetos e de QR codes |
| `etiquetas-tab.css` | Todo o CSS, com a letra e o logo embutidos |

Logo, letra e instalador vão embutidos. Por isso não existe a prop `baseAssets`: não há arquivo para pôr em `public`.

## Bibliotecas

Ver `dependencias.json`, tirado dos imports de verdade. A `@ui-sdk` é uma versão beta: mantenha a versão exata.

## Pontos de atenção

- **React 18 não serve.** O vidro completo e as listas prontas em segundo plano usam recursos do React 19.2.
- **Uma aba por vez.** Não coloque dois `EtiquetasTab` na mesma tela.
- **Listas compartilhadas:** se duas pessoas mudarem a mesma lista ao mesmo tempo, vale a última gravação. No site, o servidor junta as duas.
- **Eventos não salvos** ficam só na memória, com o botão "Tentar de novo". Recarregar a página os perde.
- **Romaneio na aba:** a escola vem do nome do PDF e o total de volumes é digitado (ou lido do Excel). O leitor de PDF do site usa um worker por URL, que o webpack do CRA não aceita. Prefira links curtos: quanto maior o link, mais apertado fica o QR.
- **`SWEEP.colors`** (onda de cor) não vem: só a tela de login usa.
- **Primeira abertura num navegador novo** pode demorar uns 18 segundos, como no site: a placa de vídeo prepara o vidro. Depois é rápido.
- O tamanho da letra segue o `font-size` do `html` do sistema de fora. A aba foi desenhada para o padrão, 16px.
- As telas trocam para o formato de celular pela largura da janela, não da aba.

## Conferir

`npm run exportar-aba` e depois `npm run testar-aba`, no projeto Etiquetas. O teste coloca esta pasta num sistema de mentira, com impressora de mentira. O roteiro manual está em `docs/teste-aba.md`.
