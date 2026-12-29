-- Compras v5: notificações no sino (responsável, mudança de fase e aprovação pendente)
-- Rodar depois do v4. Pode rodar mais de uma vez.

-- aviso com destinatário (vazio = todos veem, como antes)
alter table public.notificacoes add column if not exists destinatario text;
drop policy if exists notif_destinatario on public.notificacoes;
create policy notif_destinatario on public.notificacoes as restrictive for select to authenticated
  using (destinatario is null or lower(destinatario) = lower(auth.jwt()->>'email'));

create or replace function public.compras_cards_movimento() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ator text := lower(coalesce(auth.jwt()->>'email', ''));
  v_nome text := coalesce(nullif(new.nome_fantasia, ''), new.nome);
  v_fase text;
  v_espera boolean;
begin
  -- histórico de fases
  if tg_op = 'INSERT' then
    insert into public.compras_movimentos (card_id, de, para, por) values (new.id, null, new.status, auth.jwt()->>'email');
  elsif new.status is distinct from old.status then
    insert into public.compras_movimentos (card_id, de, para, por) values (new.id, old.status, new.status, auth.jwt()->>'email');
  end if;

  -- 1) quando alguém é marcado como responsável
  if new.responsavel_email is not null
     and (tg_op = 'INSERT' or new.responsavel_email is distinct from old.responsavel_email)
     and lower(new.responsavel_email) <> v_ator then
    insert into public.notificacoes (tipo, titulo, mensagem, destinatario)
    values ('compras', 'Você é a pessoa responsável: ' || v_nome,
            'Card de compras atribuído a você' || case when v_ator <> '' then ' por ' || v_ator else '' end || '. Abra Compras para ver.',
            new.responsavel_email);
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    select label, espera_aprovacao into v_fase, v_espera from public.compras_fases where id = new.status;

    -- 2) mudança de fase avisa o responsável (se foi outra pessoa que moveu)
    if new.responsavel_email is not null and lower(new.responsavel_email) <> v_ator then
      insert into public.notificacoes (tipo, titulo, mensagem, destinatario)
      values ('compras', 'Card movido: ' || v_nome,
              'Foi para a fase "' || coalesce(v_fase, new.status) || '"' || case when v_ator <> '' then ' (por ' || v_ator || ')' else '' end || '.',
              new.responsavel_email);
    end if;

    -- 3) chegou em fase que espera aprovação: avisa quem pode aprovar
    if coalesce(v_espera, false) then
      insert into public.notificacoes (tipo, titulo, mensagem, destinatario)
      select 'compras', 'Aprovação pendente: ' || v_nome,
             'Card aguardando a aprovação do gestor. Abra Compras para aprovar.', u.email
        from public.usuarios u
       where coalesce(u.ativo, true) = true
         and (u.permissoes->>'comprasAprovar' = 'true' or u.permissoes->>'admin' = 'true')
         and lower(u.email) <> v_ator;
    end if;
  end if;
  return null;
end $$;
