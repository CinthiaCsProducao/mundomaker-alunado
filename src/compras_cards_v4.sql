-- Compras v4: pessoa responsável pelo card (como no Trello/Pipefy)
-- Rodar depois do v3. Pode rodar mais de uma vez.
alter table public.compras_cards add column if not exists responsavel_email text;
alter table public.compras_cards add column if not exists responsavel_nome text;

-- lista de quem pode ser responsável: usuários ativos com acesso a Compras (ou admin)
create or replace function public.compras_responsaveis() returns table (email text, nome text)
language sql stable security definer set search_path = public as $$
  select u.email::text, coalesce(nullif(u.nome::text, ''), u.email::text)
    from public.usuarios u
   where coalesce(u.ativo, true) = true
     and (public.has_perm('compras') or public.is_admin())
     and (u.permissoes->>'admin' = 'true' or u.permissoes->>'compras' = 'true')
   order by 2;
$$;
grant execute on function public.compras_responsaveis() to authenticated;
