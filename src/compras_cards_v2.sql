-- Compras v2: histórico de arquivos do PPI, tempo por fase e movimentações dos cards
-- Rodar DEPOIS do compras_cards.sql. Pode rodar mais de uma vez.

-- 1. Arquivos do PPI enviados
create table if not exists public.compras_ppi_uploads (
  id uuid primary key default gen_random_uuid(),
  nome_arquivo text not null,
  ppi_nome text,
  arquivo_path text not null,
  enviado_por_email text,
  enviado_por_nome text,
  enviado_em timestamptz not null default now(),
  total_projetos integer,
  total_insumos integer,
  total_vermelhos integer,
  cards_criados integer not null default 0
);
alter table public.compras_ppi_uploads enable row level security;
drop policy if exists cpu_sel on public.compras_ppi_uploads;
create policy cpu_sel on public.compras_ppi_uploads for select to authenticated
  using (public.has_perm('compras') or public.is_admin());
drop policy if exists cpu_ins on public.compras_ppi_uploads;
create policy cpu_ins on public.compras_ppi_uploads for insert to authenticated
  with check ((public.has_perm('compras') or public.is_admin()) and lower(enviado_por_email) = lower(auth.jwt()->>'email'));
drop policy if exists cpu_upd on public.compras_ppi_uploads;
create policy cpu_upd on public.compras_ppi_uploads for update to authenticated
  using (public.has_perm('compras') or public.is_admin())
  with check (public.has_perm('compras') or public.is_admin());

-- pasta privada para os arquivos
insert into storage.buckets (id, name, public) values ('compras-ppi', 'compras-ppi', false) on conflict (id) do nothing;
drop policy if exists st_compras_ppi on storage.objects;
create policy st_compras_ppi on storage.objects for all to authenticated
  using (bucket_id = 'compras-ppi' and (public.has_perm('compras') or public.is_admin()))
  with check (bucket_id = 'compras-ppi' and (public.has_perm('compras') or public.is_admin()));

-- 2. Cards: de qual arquivo vieram e desde quando estão na fase atual
alter table public.compras_cards add column if not exists ppi_upload_id uuid references public.compras_ppi_uploads(id) on delete set null;
alter table public.compras_cards add column if not exists fase_desde timestamptz not null default now();
update public.compras_cards set fase_desde = coalesce(atualizado_em, criado_em);

-- 3. Movimentações (histórico de fases)
create table if not exists public.compras_movimentos (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.compras_cards(id) on delete cascade,
  de text,
  para text not null,
  por text,
  em timestamptz not null default now()
);
create index if not exists compras_mov_card_idx on public.compras_movimentos (card_id, em);
alter table public.compras_movimentos enable row level security;
drop policy if exists cm_sel on public.compras_movimentos;
create policy cm_sel on public.compras_movimentos for select to authenticated
  using (public.has_perm('compras') or public.is_admin());

-- 4. Regras: guarda (antes) + registro de movimentação (depois)
create or replace function public.compras_cards_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if (new.aprovado_em is distinct from old.aprovado_em or new.aprovado_por is distinct from old.aprovado_por)
       and not (public.has_perm('comprasAprovar') or public.is_admin()) then
      raise exception 'Só o gestor pode aprovar ou retirar a aprovação da compra';
    end if;
    if new.status is distinct from old.status then
      new.fase_desde := now();
    end if;
  end if;
  if new.status in ('aprovado','comprado','recebido') and new.aprovado_em is null then
    raise exception 'A compra precisa da aprovação do gestor';
  end if;
  new.atualizado_em := now();
  return new;
end $$;

create or replace function public.compras_cards_movimento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.compras_movimentos (card_id, de, para, por) values (new.id, null, new.status, auth.jwt()->>'email');
  elsif new.status is distinct from old.status then
    insert into public.compras_movimentos (card_id, de, para, por) values (new.id, old.status, new.status, auth.jwt()->>'email');
  end if;
  return null;
end $$;

drop trigger if exists compras_cards_mov_trg on public.compras_cards;
create trigger compras_cards_mov_trg after insert or update on public.compras_cards
  for each row execute function public.compras_cards_movimento();
