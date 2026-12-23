-- Etiquetas Mundo Maker dentro do Facilite: histórico de impressões + listas compartilhadas
-- Permissões novas (em Usuários): etiquetas (usar a aba) e etiquetasHistorico (ver o histórico). Admin vê tudo.

create table if not exists public.historico_etiquetas (
  id bigint generated always as identity primary key,
  tipo text not null,
  descricao text not null,
  projeto text,
  linha text,
  escola text,
  itens jsonb not null,
  quantidade_total integer not null,
  copias integer,
  impressora text,
  resultado text not null check (resultado in ('ok','erro')),
  erro text,
  reimpressao boolean not null default false,
  usuario_email text not null,
  usuario_nome text,
  criado_em timestamptz not null,
  unique (usuario_email, criado_em, tipo)
);
create index if not exists historico_etiquetas_criado_idx on public.historico_etiquetas (criado_em desc);
alter table public.historico_etiquetas enable row level security;

drop policy if exists he_ins on public.historico_etiquetas;
create policy he_ins on public.historico_etiquetas for insert to authenticated
  with check ((public.has_perm('etiquetas') or public.is_admin())
              and lower(usuario_email) = lower(auth.jwt()->>'email'));

drop policy if exists he_sel on public.historico_etiquetas;
create policy he_sel on public.historico_etiquetas for select to authenticated
  using (public.has_perm('etiquetasHistorico') or public.is_admin());

-- Listas compartilhadas (projetos e QR codes)
create table if not exists public.etiquetas_dados (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.etiquetas_dados enable row level security;

drop policy if exists ed_all on public.etiquetas_dados;
create policy ed_all on public.etiquetas_dados for all to authenticated
  using (public.has_perm('etiquetas') or public.is_admin())
  with check (public.has_perm('etiquetas') or public.is_admin());
