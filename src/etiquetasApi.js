import { supabase } from "./supabaseClient";

// Grava um trabalho de impressão no histórico. Rejeita se não salvar (a aba avisa a pessoa).
export async function registrarEtiqueta(evento) {
  const { error } = await supabase.from("historico_etiquetas").insert(evento);
  if (error && error.code !== "23505") throw error; // 23505: evento já tinha chegado
}

// Listas (projetos, qr) ficam no Supabase; "ajustes" (posição no rolo) fica no computador.
export const armazenamentoEtiquetas = {
  async ler(chave) {
    if (chave === "ajustes") {
      try { return JSON.parse(localStorage.getItem("etiquetas:ajustes") ?? "null"); } catch { return null; }
    }
    const { data, error } = await supabase.from("etiquetas_dados").select("valor").eq("chave", chave).maybeSingle();
    if (error) throw error;
    return data?.valor ?? null;
  },
  async gravar(chave, valor) {
    if (chave === "ajustes") { localStorage.setItem("etiquetas:ajustes", JSON.stringify(valor)); return; }
    const { error } = await supabase.from("etiquetas_dados").upsert({ chave, valor, atualizado_em: new Date().toISOString() });
    if (error) throw error;
  },
};
