/* eslint-disable */
// @ts-nocheck
/*
 * GERADO por scripts/exportar-aba.mjs das Etiquetas Mundo Maker: NÃO EDITE.
 * Fonte: src/lib/pasta.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
// Pasta do computador (a do OneDrive) onde ficam o PDF e o Excel do romaneio. O navegador lembra a pasta
// escolhida; quem manda para a nuvem é o próprio OneDrive. Só Chrome e Edge deixam um site gravar em pasta.
type Pasta = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
}
type Janela = Window & { showDirectoryPicker?: (o: { mode: 'readwrite'; id: string }) => Promise<Pasta> }
export const temPasta = () => typeof (window as Janela).showDirectoryPicker === 'function'

function banco<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const a = indexedDB.open('mm-etiquetas', 1)
    a.onupgradeneeded = () => a.result.createObjectStore('pastas')
    a.onerror = () => no(a.error)
    a.onsuccess = () => {
      const r = f(a.result.transaction('pastas', modo).objectStore('pastas'))
      r.onsuccess = () => { ok(r.result); a.result.close() }
      r.onerror = () => { no(r.error); a.result.close() }
    }
  })
}
export const pastaGuardada = () => banco<Pasta | undefined>('readonly', (s) => s.get('romaneio')).catch(() => undefined)
/** `null` quando a pessoa fecha a janela sem escolher. */
export async function escolherPasta(): Promise<Pasta | null> {
  try {
    const p = await (window as Janela).showDirectoryPicker!({ mode: 'readwrite', id: 'romaneio' })
    await banco('readwrite', (s) => s.put(p, 'romaneio')).catch(() => undefined)
    return p
  } catch (e) {
    if ((e as Error).name === 'AbortError') return null
    throw e
  }
}
export async function liberada(p: Pasta): Promise<boolean> {
  return (await p.queryPermission({ mode: 'readwrite' })) === 'granted' || (await p.requestPermission({ mode: 'readwrite' })) === 'granted'
}
const limpo = (t: string) => t.replace(/[\\/:*?"<>|]/g, '-').replace(/[. ]+$/, '').trim() || 'Sem nome'

/** Grava numa subpasta; nunca escreve por cima de um arquivo diferente com o mesmo nome. */
export async function gravar(p: Pasta, sub: string, arquivos: File[]) {
  const dir = await p.getDirectoryHandle(limpo(sub), { create: true })
  for (const f of arquivos) {
    const [, base, ext] = /^(.*?)(\.[^.]*)?$/.exec(limpo(f.name))!
    for (let n = 1; ; n++) {
      const nome = `${base}${n > 1 ? ` (${n})` : ''}${ext ?? ''}`
      const ja = await dir.getFileHandle(nome).then((h) => h.getFile(), () => null)
      if (ja && ja.size === f.size) break // já gravado numa tentativa anterior
      if (ja) continue
      const w = await (await dir.getFileHandle(nome, { create: true })).createWritable()
      await w.write(f)
      await w.close()
      break
    }
  }
}
export type { Pasta }
