-- Compras v6: histórico de alterações da quantidade necessária (quem mudou, de quanto para quanto, quando)
-- Rodar depois do v5. Pode rodar mais de uma vez.
create table if not exists public.compras_alteracoes (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.compras_cards(id) on delete cascade,
  campo text not null,
  de text,
  para text,
  por text,
  em timestamptz not null default now()
);
create index if not exists compras_alt_card_idx on public.compras_alteracoes (card_id, em);
alter table public.compras_alteracoes enable row level security;
drop policy if exists ca_sel on public.compras_alteracoes;
create policy ca_sel on public.compras_alteracoes for select to authenticated
  using (public.has_perm('compras') or public.is_admin());

create or replace function public.compras_cards_alteracao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.qtd_necessaria is distinct from old.qtd_necessaria then
    insert into public.compras_alteracoes (card_id, campo, de, para, por)
    values (new.id, 'qtd_necessaria', old.qtd_necessaria::text, new.qtd_necessaria::text, auth.jwt()->>'email');
  end if;
  return null;
end $$;

drop trigger if exists compras_cards_alt_trg on public.compras_cards;
create trigger compras_cards_alt_trg after update on public.compras_cards
  for each row execute function public.compras_cards_alteracao();
