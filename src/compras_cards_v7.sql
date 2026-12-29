-- Compras v7: fase "cancelado" fora do dashboard + valor aprovado para compra
-- Rodar depois do v6. Pode rodar mais de uma vez.

-- fase de cancelados (o card fica só como histórico e não conta no dashboard)
alter table public.compras_fases add column if not exists cancelada boolean not null default false;
update public.compras_fases set cancelada = true where label ilike '%cancel%';

-- valor aprovado para compra (total, com frete): só o gestor define
alter table public.compras_cards add column if not exists valor_aprovado numeric;

create or replace function public.compras_cards_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_exige boolean;
begin
  if tg_op = 'UPDATE' then
    if (new.aprovado_em is distinct from old.aprovado_em or new.aprovado_por is distinct from old.aprovado_por)
       and not (public.has_perm('comprasAprovar') or public.is_admin()) then
      raise exception 'Só o gestor pode aprovar ou retirar a aprovação da compra';
    end if;
    if new.valor_aprovado is distinct from old.valor_aprovado
       and not (public.has_perm('comprasAprovar') or public.is_admin()) then
      raise exception 'Só o gestor pode definir o valor aprovado para compra';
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

-- histórico de alterações: quantidade necessária e valor aprovado
create or replace function public.compras_cards_alteracao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.qtd_necessaria is distinct from old.qtd_necessaria then
    insert into public.compras_alteracoes (card_id, campo, de, para, por)
    values (new.id, 'qtd_necessaria', old.qtd_necessaria::text, new.qtd_necessaria::text, auth.jwt()->>'email');
  end if;
  if new.valor_aprovado is distinct from old.valor_aprovado then
    insert into public.compras_alteracoes (card_id, campo, de, para, por)
    values (new.id, 'valor_aprovado', old.valor_aprovado::text, new.valor_aprovado::text, auth.jwt()->>'email');
  end if;
  return null;
end $$;
