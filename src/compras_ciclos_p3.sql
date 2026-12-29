-- Fecha o dashboard de cada mês já terminado (Compras Vila Madalena). Chamado ao abrir o quadro; só cria o que falta.
create or replace function public.compras_fechar_meses_pendentes()
returns int language plpgsql security definer set search_path = public as $fn$
declare
  v_tz text := 'America/Sao_Paulo';
  v_atual timestamptz := (date_trunc('month', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo';
  v_m timestamptz; v_fim timestamptz; v_n int := 0;
  v_cards jsonb; v_mov jsonb; v_fases jsonb;
  v_total int; v_fin int; v_canc int; v_abertos int;
  v_meses text[] := array['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  v_fim_ids text[];
begin
  if not (public.has_perm('comprasVM') or public.is_admin()) then return 0; end if;
  select (date_trunc('month', min(criado_em) at time zone v_tz)) at time zone v_tz into v_m
    from public.compras_cards where quadro = 'vila_madalena';
  if v_m is null then return 0; end if;
  select array_agg(id) into v_fim_ids from public.compras_fases where quadro = 'vila_madalena' and (final or cancelada or label ilike '%cancel%');
  v_fim_ids := coalesce(v_fim_ids, array[]::text[]);
  select jsonb_agg(to_jsonb(f) order by f.ordem) into v_fases from public.compras_fases f where f.quadro = 'vila_madalena';

  while v_m < v_atual loop
    v_fim := ((v_m at time zone v_tz) + interval '1 month') at time zone v_tz;
    if not exists (select 1 from public.compras_ciclos_hist where quadro = 'vila_madalena' and tipo = 'mes' and periodo_inicio = v_m) then
      create temp table if not exists _cvm_sel (id uuid, j jsonb, st text) on commit drop;
      truncate _cvm_sel;
      insert into _cvm_sel
      select c.id, (to_jsonb(c) - 'ciclo_hist_id') || jsonb_build_object('status', coalesce(x.para, c.status)), coalesce(x.para, c.status)
        from public.compras_cards c
        left join lateral (select m.para, m.em from public.compras_movimentos m where m.card_id = c.id and m.em < v_fim order by m.em desc limit 1) x on true
       where c.quadro = 'vila_madalena' and c.criado_em < v_fim
         and (c.criado_em >= v_m or coalesce(x.para, c.status) <> all (v_fim_ids) or coalesce(x.em, c.criado_em) >= v_m);
      select count(*) into v_total from _cvm_sel;
      if v_total > 0 then
        select jsonb_agg(j order by (j->>'criado_em')), count(*) filter (where st = any (v_fim_ids)) into v_cards, v_fin from _cvm_sel;
        select count(*) into v_canc from _cvm_sel s where s.st in (select id from public.compras_fases where quadro = 'vila_madalena' and (cancelada or label ilike '%cancel%'));
        v_abertos := v_total - v_fin;
        select jsonb_agg(to_jsonb(m) order by m.em) into v_mov from public.compras_movimentos m where m.card_id in (select id from _cvm_sel) and m.em < v_fim;
        insert into public.compras_ciclos_hist (quadro, tipo, nome, periodo_inicio, periodo_fim, encerrado_por, resumo, snapshot)
        values ('vila_madalena', 'mes', v_meses[extract(month from (v_m at time zone v_tz))::int] || '/' || extract(year from (v_m at time zone v_tz))::int,
                v_m, v_fim, 'automático', jsonb_build_object('total', v_total, 'finalizados', v_fin - v_canc, 'cancelados', v_canc, 'em_andamento', v_abertos),
                jsonb_build_object('cards', v_cards, 'movimentos', coalesce(v_mov, '[]'::jsonb), 'fases', coalesce(v_fases, '[]'::jsonb)))
        on conflict do nothing;
        v_n := v_n + 1;
      end if;
    end if;
    v_m := v_fim;
  end loop;
  return v_n;
end
$fn$;
revoke all on function public.compras_fechar_meses_pendentes() from public, anon;
grant execute on function public.compras_fechar_meses_pendentes() to authenticated;
