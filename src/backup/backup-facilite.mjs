// Backup do Facilite: todas as tabelas (JSON) + todos os arquivos do Storage + usuários do login.
// Uso (PowerShell):
//   $env:SUPABASE_URL="https://SEU-PROJETO.supabase.co"
//   $env:SUPABASE_SERVICE_KEY="chave service_role"   (Supabase > Project Settings > API)
//   node src/backup/backup-facilite.mjs
// Este arquivo NÃO contém chaves. A pasta gerada contém dados pessoais: guarde em local restrito.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const URL_BASE = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY || "";
if (!URL_BASE || !KEY) {
  console.error("Faltou SUPABASE_URL ou SUPABASE_SERVICE_KEY. Veja as instruções no topo do arquivo.");
  process.exit(1);
}
// Chaves novas (sb_secret_...) vão só no cabeçalho apikey; as antigas (service_role, JWT) também em Authorization.
const H = KEY.startsWith("sb_") ? { apikey: KEY } : { apikey: KEY, Authorization: `Bearer ${KEY}` };
const hoje = new Date().toISOString().slice(0, 10);
const RAIZ = path.join(os.homedir(), `Backup_Facilite_${hoje}`);
const DIR_TAB = path.join(RAIZ, "tabelas");
const DIR_ARQ = path.join(RAIZ, "arquivos");
fs.mkdirSync(DIR_TAB, { recursive: true });
fs.mkdirSync(DIR_ARQ, { recursive: true });

const resumo = { data: new Date().toISOString(), tabelas: {}, arquivos: {}, avisos: [] };
const seguro = (s) => s.replace(/[<>:"|?*]/g, "_");

async function tabelas() {
  const r = await fetch(`${URL_BASE}/rest/v1/`, { headers: H });
  if (!r.ok) throw new Error("Não consegui listar as tabelas: " + r.status);
  const api = await r.json();
  const nomes = Object.keys(api.paths || {}).filter((p) => p !== "/" && !p.startsWith("/rpc/")).map((p) => p.slice(1));
  for (const nome of nomes) {
    const linhas = [];
    let de = 0;
    for (;;) {
      const res = await fetch(`${URL_BASE}/rest/v1/${encodeURIComponent(nome)}?select=*`, {
        headers: { ...H, Range: `${de}-${de + 999}`, "Range-Unit": "items" },
      });
      if (!res.ok) { resumo.avisos.push(`Tabela ${nome}: erro ${res.status}`); break; }
      const lote = await res.json();
      linhas.push(...lote);
      if (lote.length < 1000) break;
      de += 1000;
    }
    fs.writeFileSync(path.join(DIR_TAB, seguro(nome) + ".json"), JSON.stringify(linhas, null, 1));
    resumo.tabelas[nome] = linhas.length;
    console.log(`tabela ${nome}: ${linhas.length}`);
  }
}

async function usuariosLogin() {
  const todos = [];
  for (let pagina = 1; ; pagina++) {
    const r = await fetch(`${URL_BASE}/auth/v1/admin/users?page=${pagina}&per_page=200`, { headers: H });
    if (!r.ok) { resumo.avisos.push("Usuários do login: erro " + r.status); return; }
    const j = await r.json();
    const lote = j.users || [];
    todos.push(...lote);
    if (lote.length < 200) break;
  }
  const enxuto = todos.map((u) => ({ id: u.id, email: u.email, criado_em: u.created_at, ultimo_login: u.last_sign_in_at }));
  fs.writeFileSync(path.join(DIR_TAB, "_auth_usuarios.json"), JSON.stringify(enxuto, null, 1));
  resumo.tabelas["_auth_usuarios"] = enxuto.length;
  console.log(`usuários do login: ${enxuto.length}`);
}

async function listar(bucket, prefixo) {
  const itens = [];
  for (let offset = 0; ; offset += 100) {
    const r = await fetch(`${URL_BASE}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
      method: "POST",
      headers: { ...H, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: prefixo, limit: 100, offset, sortBy: { column: "name", order: "asc" } }),
    });
    if (!r.ok) { resumo.avisos.push(`Listar ${bucket}/${prefixo}: erro ${r.status}`); break; }
    const lote = await r.json();
    itens.push(...lote);
    if (lote.length < 100) break;
  }
  return itens;
}

async function baixarPasta(bucket, prefixo) {
  for (const it of await listar(bucket, prefixo)) {
    const caminho = prefixo ? `${prefixo}/${it.name}` : it.name;
    if (it.id === null) { await baixarPasta(bucket, caminho); continue; } // subpasta
    const url = `${URL_BASE}/storage/v1/object/${encodeURIComponent(bucket)}/${caminho.split("/").map(encodeURIComponent).join("/")}`;
    const r = await fetch(url, { headers: H });
    if (!r.ok) { resumo.avisos.push(`Arquivo ${bucket}/${caminho}: erro ${r.status}`); continue; }
    const destino = path.join(DIR_ARQ, seguro(bucket), ...caminho.split("/").map(seguro));
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
    resumo.arquivos[bucket] = (resumo.arquivos[bucket] || 0) + 1;
  }
}

async function storage() {
  const r = await fetch(`${URL_BASE}/storage/v1/bucket`, { headers: H });
  if (!r.ok) { resumo.avisos.push("Listar buckets: erro " + r.status); return; }
  for (const b of await r.json()) {
    console.log(`arquivos do bucket ${b.name}...`);
    await baixarPasta(b.name, "");
    console.log(`  ${resumo.arquivos[b.name] || 0} arquivos`);
  }
}

try {
  await tabelas();
  await usuariosLogin();
  await storage();
} catch (e) {
  resumo.avisos.push(String(e.message || e));
}
fs.writeFileSync(path.join(RAIZ, "RESUMO.json"), JSON.stringify(resumo, null, 2));
console.log("\nPronto. Pasta:", RAIZ);
if (resumo.avisos.length) console.log("AVISOS:\n- " + resumo.avisos.join("\n- "));
