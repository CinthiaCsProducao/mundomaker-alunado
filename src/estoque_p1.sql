-- Estoque (Compras Vila Madalena) - PARTE 1: tabelas, regras de acesso e fotos
create table if not exists public.estoque_itens (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text,
  unidade text not null default 'Un',
  local_armazenamento text,
  foto_path text,
  fornecedor text,
  preco_habitual numeric,
  minimo numeric not null default 0,
  saldo numeric not null default 0,
  ativo boolean not null default true,
  card_aberto_id uuid,
  criado_em timestamptz not null default now()
);
create table if not exists public.estoque_movimentos (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.estoque_itens(id) on delete cascade,
  tipo text not null check (tipo in ('retirada','entrada','ajuste')),
  quantidade numeric not null,
  saldo_apos numeric not null,
  pessoa text,
  obs text,
  origem text not null default 'interno',
  por_email text,
  em timestamptz not null default now()
);
create index if not exists estoque_mov_item_idx on public.estoque_movimentos (item_id, em desc);
create table if not exists public.estoque_pessoas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  ativo boolean not null default true
);
create table if not exists public.estoque_config (
  id int primary key default 1 check (id = 1),
  codigo text
);
insert into public.estoque_config (id, codigo) values (1, (floor(random()*900000)+100000)::int::text) on conflict (id) do nothing;
create sequence if not exists public.compras_estoque_seq start 1;

alter table public.estoque_itens enable row level security;
alter table public.estoque_movimentos enable row level security;
alter table public.estoque_pessoas enable row level security;
alter table public.estoque_config enable row level security;

drop policy if exists ei_sel on public.estoque_itens;
create policy ei_sel on public.estoque_itens for select to authenticated using (public.has_perm('comprasVM') or public.is_admin());
drop policy if exists ei_ins on public.estoque_itens;
create policy ei_ins on public.estoque_itens for insert to authenticated with check (public.has_perm('comprasVM') or public.is_admin());
drop policy if exists ei_upd on public.estoque_itens;
create policy ei_upd on public.estoque_itens for update to authenticated using (public.has_perm('comprasVM') or public.is_admin()) with check (public.has_perm('comprasVM') or public.is_admin());
drop policy if exists ei_del on public.estoque_itens;
create policy ei_del on public.estoque_itens for delete to authenticated using (public.is_admin());
drop policy if exists em_sel on public.estoque_movimentos;
create policy em_sel on public.estoque_movimentos for select to authenticated using (public.has_perm('comprasVM') or public.is_admin());
drop policy if exists ep_all on public.estoque_pessoas;
create policy ep_all on public.estoque_pessoas for all to authenticated using (public.has_perm('comprasVM') or public.is_admin()) with check (public.has_perm('comprasVM') or public.is_admin());
drop policy if exists ec_all on public.estoque_config;
create policy ec_all on public.estoque_config for all to authenticated using (public.has_perm('comprasVM') or public.is_admin()) with check (public.has_perm('comprasVM') or public.is_admin());

-- o saldo só muda pelas funções de movimentação (sempre com registro)
create or replace function public.estoque_itens_guarda() returns trigger
language plpgsql as $fn$
begin
  if coalesce(current_setting('app.estoque_rpc', true), '') <> 'on' then
    if tg_op = 'INSERT' then new.saldo := 0; new.card_aberto_id := null;
    elsif new.saldo is distinct from old.saldo or new.card_aberto_id is distinct from old.card_aberto_id then
      raise exception 'O saldo só pode ser alterado por retirada, entrada ou ajuste';
    end if;
  end if;
  return new;
end
$fn$;
drop trigger if exists estoque_itens_guarda_trg on public.estoque_itens;
create trigger estoque_itens_guarda_trg before insert or update on public.estoque_itens
  for each row execute function public.estoque_itens_guarda();

-- fotos dos itens (imagens pequenas, leitura pública para a página de retirada)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estoque-fotos', 'estoque-fotos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists estoque_fotos_ins on storage.objects;
create policy estoque_fotos_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'estoque-fotos' and (public.has_perm('comprasVM') or public.is_admin()));
drop policy if exists estoque_fotos_upd on storage.objects;
create policy estoque_fotos_upd on storage.objects for update to authenticated
  using (bucket_id = 'estoque-fotos' and (public.has_perm('comprasVM') or public.is_admin()));
drop policy if exists estoque_fotos_del on storage.objects;
create policy estoque_fotos_del on storage.objects for delete to authenticated
  using (bucket_id = 'estoque-fotos' and (public.has_perm('comprasVM') or public.is_admin()));
