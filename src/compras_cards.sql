-- Compras (quadro de cards) — rodar no SQL Editor do Supabase
-- Permissões novas (em Usuários): compras (usar o quadro) e comprasAprovar (gestor que libera a compra). Admin faz tudo.

create table if not exists public.compras_cards (
  id uuid primary key default gen_random_uuid(),
  ppi_nome text not null,
  mtr_id text not null,
  nome text not null,
  grupo text,
  especificacao text,
  linhas text,
  unidade text,
  qtd_necessaria numeric not null default 0,
  qtd_com_10 numeric not null default 0,
  data_necessaria date,
  link text,
  ultimo_valor numeric,
  demanda_ppi numeric,
  estoque numeric,
  reserva numeric,
  saldo_pos numeric,
  projetos jsonb not null default '[]'::jsonb,
  cotacoes jsonb not null default '[]'::jsonb,
  comparativo text,
  status text not null default 'cotar' check (status in ('cotar','cotacao','aprovacao','aprovado','comprado','recebido')),
  aprovado_por text,
  aprovado_em timestamptz,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (ppi_nome, mtr_id)
);
create index if not exists compras_cards_status_idx on public.compras_cards (status);

alter table public.compras_cards enable row level security;

drop policy if exists cc_sel on public.compras_cards;
create policy cc_sel on public.compras_cards for select to authenticated
  using (public.has_perm('compras') or public.is_admin());

drop policy if exists cc_ins on public.compras_cards;
create policy cc_ins on public.compras_cards for insert to authenticated
  with check (public.has_perm('compras') or public.is_admin());

drop policy if exists cc_upd on public.compras_cards;
create policy cc_upd on public.compras_cards for update to authenticated
  using (public.has_perm('compras') or public.is_admin())
  with check (public.has_perm('compras') or public.is_admin());

drop policy if exists cc_del on public.compras_cards;
create policy cc_del on public.compras_cards for delete to authenticated
  using (public.is_admin());

-- Regras: só o gestor aprova; sem aprovação não vai para Aprovado/Comprado/Recebido
create or replace function public.compras_cards_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if (new.aprovado_em is distinct from old.aprovado_em or new.aprovado_por is distinct from old.aprovado_por)
       and not (public.has_perm('comprasAprovar') or public.is_admin()) then
      raise exception 'Só o gestor pode aprovar ou retirar a aprovação da compra';
    end if;
  end if;
  if new.status in ('aprovado','comprado','recebido') and new.aprovado_em is null then
    raise exception 'A compra precisa da aprovação do gestor';
  end if;
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists compras_cards_guarda_trg on public.compras_cards;
create trigger compras_cards_guarda_trg before insert or update on public.compras_cards
  for each row execute function public.compras_cards_guarda();
