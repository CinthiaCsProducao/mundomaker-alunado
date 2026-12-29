-- Histórico de ciclos (Compras Produção) e de meses (Compras Vila Madalena)
create table if not exists public.compras_ciclos_hist (
  id uuid primary key default gen_random_uuid(),
  quadro text not null,
  tipo text not null check (tipo in ('ciclo','mes')),
  nome text not null,
  periodo_inicio timestamptz not null,
  periodo_fim timestamptz not null,
  encerrado_em timestamptz not null default now(),
  encerrado_por text,
  resumo jsonb not null default '{}'::jsonb,
  snapshot jsonb not null default '{}'::jsonb
);
create unique index if not exists compras_ciclos_hist_uni on public.compras_ciclos_hist (quadro, tipo, periodo_inicio);
alter table public.compras_ciclos_hist enable row level security;
drop policy if exists ch_sel on public.compras_ciclos_hist;
create policy ch_sel on public.compras_ciclos_hist for select to authenticated
  using ((quadro = 'producao' and public.has_perm('compras'))
      or (quadro = 'vila_madalena' and public.has_perm('comprasVM'))
      or public.is_admin());

alter table public.compras_cards add column if not exists ciclo_hist_id uuid references public.compras_ciclos_hist(id) on delete set null;
create index if not exists compras_cards_ciclo_idx on public.compras_cards (ciclo_hist_id);
