-- Compras v3: fases editáveis pelo administrador
-- Rodar DEPOIS do compras_cards.sql e do compras_cards_v2.sql. Pode rodar mais de uma vez.

create table if not exists public.compras_fases (
  id text primary key,
  label text not null,
  cor text not null default '#9e9e9e',
  ordem integer not null,
  espera_aprovacao boolean not null default false,  -- o card espera a aprovação do gestor aqui
  libera_aprovacao boolean not null default false,  -- quando o gestor aprova, o card vai para esta fase
  exige_aprovacao boolean not null default false,   -- só entra aqui com a aprovação do gestor
  final boolean not null default false,             -- fase final (compra concluída)
  criado_em timestamptz not null default now()
);

insert into public.compras_fases (id, label, cor, ordem, espera_aprovacao, libera_aprovacao, exige_aprovacao, final) values
  ('cotar',     'A cotar',              '#9e9e9e', 1, false, false, false, false),
  ('cotacao',   'Em cotação',           '#1e88e5', 2, false, false, false, false),
  ('aprovacao', 'Aguardando aprovação', '#FFA300', 3, true,  false, false, false),
  ('aprovado',  'Aprovado',             '#39DF18', 4, false, true,  true,  false),
  ('comprado',  'Comprado',             '#7e57c2', 5, false, false, true,  false),
  ('recebido',  'Recebido',             '#2e7d32', 6, false, false, true,  true)
on conflict (id) do nothing;

alter table public.compras_fases enable row level security;
drop policy if exists cf_sel on public.compras_fases;
create policy cf_sel on public.compras_fases for select to authenticated
  using (public.has_perm('compras') or public.is_admin());
drop policy if exists cf_ins on public.compras_fases;
create policy cf_ins on public.compras_fases for insert to authenticated with check (public.is_admin());
drop policy if exists cf_upd on public.compras_fases;
create policy cf_upd on public.compras_fases for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists cf_del on public.compras_fases;
create policy cf_del on public.compras_fases for delete to authenticated using (public.is_admin());

-- o status do card passa a ser uma fase cadastrada (não dá para apagar fase que ainda tem cards)
alter table public.compras_cards drop constraint if exists compras_cards_status_check;
alter table public.compras_cards drop constraint if exists compras_cards_status_fk;
alter table public.compras_cards add constraint compras_cards_status_fk
  foreign key (status) references public.compras_fases(id) on update cascade;

-- regra de aprovação passa a seguir a configuração das fases
create or replace function public.compras_cards_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_exige boolean;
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
  select exige_aprovacao into v_exige from public.compras_fases where id = new.status;
  if coalesce(v_exige, false) and new.aprovado_em is null then
    raise exception 'A compra precisa da aprovação do gestor';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
