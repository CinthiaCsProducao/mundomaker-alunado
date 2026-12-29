-- Compras v8: valor aprovado detalhado (valor unitário, quantidade, frete e total)
-- Rodar depois do v7. Pode rodar mais de uma vez.
alter table public.compras_cards add column if not exists valor_unit_aprovado numeric;
alter table public.compras_cards add column if not exists qtd_aprovada numeric;
alter table public.compras_cards add column if not exists frete_aprovado numeric;

create or replace function public.compras_cards_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_exige boolean;
begin
  if tg_op = 'UPDATE' then
    if (new.aprovado_em is distinct from old.aprovado_em or new.aprovado_por is distinct from old.aprovado_por)
       and not (public.has_perm('comprasAprovar') or public.is_admin()) then
      raise exception 'Só o gestor pode aprovar ou retirar a aprovação da compra';
    end if;
    if (new.valor_aprovado is distinct from old.valor_aprovado
        or new.valor_unit_aprovado is distinct from old.valor_unit_aprovado
        or new.qtd_aprovada is distinct from old.qtd_aprovada
        or new.frete_aprovado is distinct from old.frete_aprovado)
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
