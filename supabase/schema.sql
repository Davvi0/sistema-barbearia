-- ============================================================
-- NAVALHA BARBEARIA — banco de dados (Supabase / Postgres)
-- Rode inteiro no SQL Editor de um projeto Supabase NOVO.
-- Fuso: America/Sao_Paulo (São Paulo). Datas e horas são locais.
-- ============================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------- configuração ----------
create table if not exists public.navalha_config (
    id                 boolean primary key default true check (id),
    agenda_abre_em     date    not null default '2026-12-18',
    intervalo_min      int     not null default 15,
    antecedencia_min   int     not null default 60,    -- minutos mínimos para marcar
    prazo_alterar_h    int     not null default 2,     -- horas mínimas para cancelar/remarcar
    dias_visiveis      int     not null default 30,
    link_reserva       text    not null default 'https://SEU-DOMINIO/reserva.html?c='
);
insert into public.navalha_config default values on conflict do nothing;

-- Expediente por dia da semana (0 = domingo). Sem linha = fechado.
create table if not exists public.navalha_expediente (
    dia_semana int primary key check (dia_semana between 0 and 6),
    abre time not null,
    fecha time not null
);
insert into public.navalha_expediente values
    (2, '09:00', '20:00'), (3, '09:00', '20:00'), (4, '09:00', '20:00'),
    (5, '09:00', '20:00'), (6, '09:00', '20:00')
on conflict do nothing;

-- Exceções: feriados (abre/fecha nulos = fechado) ou horário especial.
create table if not exists public.navalha_dias_especiais (
    data date primary key,
    abre time,
    fecha time
);
insert into public.navalha_dias_especiais values
    ('2026-12-25', null, null), ('2027-01-01', null, null)
on conflict do nothing;

create table if not exists public.navalha_servicos (
    id       text primary key,
    nome     text not null,
    duracao  int  not null check (duracao > 0),
    preco    numeric(10,2) not null,
    descricao text not null default '',
    destaque boolean not null default false,
    ativo    boolean not null default true,
    ordem    int not null default 0
);
insert into public.navalha_servicos (id, nome, duracao, preco, descricao, destaque, ordem) values
    ('corte', 'Corte', 45, 60, 'Consultoria, corte e finalização.', false, 1),
    ('barba', 'Barba', 30, 45, 'Toalha quente, navalha e hidratação.', false, 2),
    ('corte-barba', 'Corte + barba', 75, 95, 'O ritual completo.', true, 3),
    ('sobrancelha', 'Sobrancelha', 15, 20, 'Alinhamento na navalha.', false, 4),
    ('pigmentacao', 'Pigmentação', 30, 40, 'Preenchimento natural de falhas.', false, 5)
on conflict (id) do nothing;

create table if not exists public.navalha_barbeiros (
    id     text primary key,
    nome   text not null,
    papel  text not null default 'Barbeiro',
    foto   text not null default '',
    ativo  boolean not null default true,
    ordem  int not null default 0
);
insert into public.navalha_barbeiros (id, nome, ordem) values
    ('barbeiro-1', 'Barbeiro 1', 1),
    ('barbeiro-2', 'Barbeiro 2', 2),
    ('barbeiro-3', 'Barbeiro 3', 3)
on conflict (id) do nothing;
-- comissão padrão do barbeiro (%) e se ele segue o horário da casa ou tem o próprio
alter table public.navalha_barbeiros add column if not exists comissao numeric(5,2) not null default 50 check (comissao between 0 and 100);
alter table public.navalha_barbeiros add column if not exists horario_proprio boolean not null default false;

-- Horário próprio do barbeiro (só vale com horario_proprio = true; dia sem linha = folga)
create table if not exists public.navalha_barbeiro_horario (
    barbeiro_id text not null references public.navalha_barbeiros(id) on delete cascade,
    dia_semana  int  not null check (dia_semana between 0 and 6),
    abre        time not null,
    fecha       time not null check (fecha > abre),
    pausa_ini   time,                                   -- almoço/intervalo fixo do dia
    pausa_fim   time,
    primary key (barbeiro_id, dia_semana),
    check ((pausa_ini is null) = (pausa_fim is null) and (pausa_fim is null or pausa_fim > pausa_ini))
);

-- Exceções por barbeiro e serviço (sem linha = faz o serviço com preço/duração/comissão padrão)
create table if not exists public.navalha_barbeiro_servicos (
    barbeiro_id text not null references public.navalha_barbeiros(id) on delete cascade,
    servico_id  text not null references public.navalha_servicos(id) on delete cascade,
    faz         boolean not null default true,
    preco       numeric(10,2) check (preco >= 0),       -- nulo = preço do serviço
    duracao     int check (duracao between 5 and 480),   -- nulo = duração do serviço
    comissao    numeric(5,2) check (comissao between 0 and 100), -- nulo = comissão do barbeiro
    primary key (barbeiro_id, servico_id)
);

-- Código curto e difícil de adivinhar (é o "segredo" da reserva)
-- (no Supabase o pgcrypto fica no schema "extensions")
create or replace function public.navalha_novo_codigo() returns text
language sql volatile security definer set search_path = public, extensions as $$
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1), '')
      from generate_series(1, 10)
$$;

-- ---------- reservas ----------
create table if not exists public.navalha_reservas (
    id            uuid primary key default gen_random_uuid(),
    codigo        text not null unique default public.navalha_novo_codigo(),
    servico_id    text not null references public.navalha_servicos(id),
    servico_nome  text not null,
    duracao       int  not null,
    valor         numeric(10,2) not null,       -- preço congelado no momento da reserva
    barbeiro_id   text not null references public.navalha_barbeiros(id),
    data          date not null,
    hora          time not null,
    periodo       tsrange generated always as (tsrange(data + hora, data + hora + make_interval(mins => duracao), '[)')) stored,
    nome          text not null,
    whatsapp      text not null,                -- 55 + DDD + número
    status        text not null default 'confirmado' check (status in ('confirmado', 'cancelado', 'concluido', 'faltou')),
    origem        text not null default 'site',  -- site | painel
    lembrete_24h  timestamptz,
    lembrete_1h   timestamptz,
    confirmacao_enviada timestamptz,
    criado_em     timestamptz not null default now(),
    atualizado_em timestamptz not null default now(),
    -- Garantia final: o mesmo barbeiro nunca tem duas reservas que se sobrepõem.
    constraint navalha_sem_sobreposicao exclude using gist (barbeiro_id with =, periodo with &&)
        where (status = 'confirmado')
);
create index if not exists navalha_reservas_data on public.navalha_reservas (data);
-- % de comissão congelado no momento da reserva (mudar a regra depois não altera o passado)
alter table public.navalha_reservas add column if not exists comissao_pct numeric(5,2);
create index if not exists navalha_reservas_whats on public.navalha_reservas (whatsapp);

-- Bloqueios de agenda: almoço, folga, compromisso (por barbeiro)
create table if not exists public.navalha_bloqueios (
    id          uuid primary key default gen_random_uuid(),
    barbeiro_id text not null references public.navalha_barbeiros(id) on delete cascade,
    data        date not null,
    inicio      time not null,
    fim         time not null check (fim > inicio),
    motivo      text not null default '',
    periodo     tsrange generated always as (tsrange(data + inicio, data + fim, '[)')) stored
);
create index if not exists navalha_bloqueios_data on public.navalha_bloqueios (data);

-- Quem pode entrar no painel (Authentication > Users: copie o id do usuário)
create table if not exists public.navalha_admins (
    user_id uuid primary key,
    nome    text not null default ''
);
-- dono: vê e edita tudo · barbeiro: só a própria agenda, clientes e comissão
alter table public.navalha_admins add column if not exists papel text not null default 'dono' check (papel in ('dono', 'barbeiro'));
alter table public.navalha_admins add column if not exists barbeiro_id text references public.navalha_barbeiros(id) on delete set null;

-- Ninguém acessa as tabelas direto pelo navegador: só pelas funções abaixo.
alter table public.navalha_config         enable row level security;
alter table public.navalha_expediente     enable row level security;
alter table public.navalha_dias_especiais enable row level security;
alter table public.navalha_servicos       enable row level security;
alter table public.navalha_barbeiros      enable row level security;
alter table public.navalha_barbeiro_horario  enable row level security;
alter table public.navalha_barbeiro_servicos enable row level security;
alter table public.navalha_reservas       enable row level security;
alter table public.navalha_bloqueios      enable row level security;
alter table public.navalha_admins         enable row level security;

-- ============================================================
-- FUNÇÕES PÚBLICAS (chamadas pela página)
-- ============================================================

create or replace function public.navalha_agora() returns timestamp
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo') $$;

-- Janela de funcionamento de um dia (nulos = fechado)
create or replace function public.navalha_janela(p_data date, out abre time, out fecha time)
language plpgsql stable security definer set search_path = public as $$
declare e record;
begin
    select * into e from navalha_dias_especiais where data = p_data;
    if found then abre := e.abre; fecha := e.fecha; return; end if;
    select x.abre, x.fecha into abre, fecha from navalha_expediente x where dia_semana = extract(dow from p_data);
end $$;

-- Janela de trabalho de um barbeiro num dia (nulos = não trabalha).
-- Feriado fechado vale para todos; horário especial da casa limita o do barbeiro.
create or replace function public.navalha_janela_barbeiro(p_barbeiro text, p_data date,
    out abre time, out fecha time, out pausa_ini time, out pausa_fim time)
language plpgsql stable security definer set search_path = public as $$
declare b navalha_barbeiros; esp navalha_dias_especiais; h navalha_barbeiro_horario; casa record;
begin
    select * into b from navalha_barbeiros where id = p_barbeiro;
    if not found then return; end if;
    select * into esp from navalha_dias_especiais where data = p_data;
    if found and esp.abre is null then return; end if;
    if not b.horario_proprio then
        select * into casa from navalha_janela(p_data);
        abre := casa.abre; fecha := casa.fecha; return;
    end if;
    select * into h from navalha_barbeiro_horario where barbeiro_id = p_barbeiro and dia_semana = extract(dow from p_data);
    if not found then return; end if;
    abre := h.abre; fecha := h.fecha; pausa_ini := h.pausa_ini; pausa_fim := h.pausa_fim;
    if esp.data is not null then
        abre := greatest(abre, esp.abre); fecha := least(fecha, esp.fecha);
        if fecha <= abre then abre := null; fecha := null; end if;
    end if;
end $$;

-- O que um barbeiro cobra por um serviço (faz?, preço, duração, comissão %)
create or replace function public.navalha_oferta(p_barbeiro text, p_servico text,
    out faz boolean, out preco numeric, out duracao int, out comissao numeric)
language sql stable security definer set search_path = public as $$
    select coalesce(x.faz, true), coalesce(x.preco, s.preco), coalesce(x.duracao, s.duracao), coalesce(x.comissao, b.comissao)
      from navalha_servicos s
      join navalha_barbeiros b on b.id = p_barbeiro
      left join navalha_barbeiro_servicos x on x.barbeiro_id = b.id and x.servico_id = s.id
     where s.id = p_servico
$$;

-- Horários livres: devolve cada hora e quais barbeiros estão livres nela.
create or replace function public.navalha_disponibilidade(
    p_data date, p_servico text, p_barbeiro text default null, p_ignorar_codigo text default null
) returns table (hora text, barbeiros text[])
language plpgsql stable security definer set search_path = public as $$
declare cfg navalha_config; limite timestamp;
begin
    select * into cfg from navalha_config;
    if p_data < cfg.agenda_abre_em or p_data > (navalha_agora()::date + cfg.dias_visiveis) then return; end if;
    if not exists (select 1 from navalha_servicos where id = p_servico and ativo) then return; end if;
    limite := navalha_agora() + make_interval(mins => cfg.antecedencia_min);

    return query
    with bb as (       -- barbeiros que trabalham no dia e fazem o serviço, com a duração deles
        select b.id, b.ordem, o.duracao as dur, w.abre, w.fecha, w.pausa_ini, w.pausa_fim
          from navalha_barbeiros b
         cross join lateral navalha_oferta(b.id, p_servico) o
         cross join lateral navalha_janela_barbeiro(b.id, p_data) w
         where b.ativo and o.faz and w.abre is not null and (p_barbeiro is null or b.id = p_barbeiro)
    ), slots as (
        select bb.id, bb.ordem, tsrange(p_data + bb.abre + make_interval(mins => n * cfg.intervalo_min),
                                        p_data + bb.abre + make_interval(mins => n * cfg.intervalo_min + bb.dur), '[)') as faixa,
               bb.pausa_ini, bb.pausa_fim
          from bb, generate_series(0, 24 * 60 / cfg.intervalo_min) n
         where bb.abre + make_interval(mins => n * cfg.intervalo_min + bb.dur) <= bb.fecha
           and n * cfg.intervalo_min + bb.dur <= extract(epoch from bb.fecha - bb.abre) / 60
    )
    select to_char(lower(sl.faixa), 'HH24:MI'), array_agg(sl.id order by sl.ordem, sl.id)
      from slots sl
     where lower(sl.faixa) >= limite
       and (sl.pausa_ini is null or not (sl.faixa && tsrange(p_data + sl.pausa_ini, p_data + sl.pausa_fim, '[)')))
       and not exists (select 1 from navalha_reservas r
                        where r.barbeiro_id = sl.id and r.status = 'confirmado'
                          and r.codigo is distinct from p_ignorar_codigo and r.periodo && sl.faixa)
       and not exists (select 1 from navalha_bloqueios k where k.barbeiro_id = sl.id and k.periodo && sl.faixa)
     group by lower(sl.faixa)
     order by lower(sl.faixa);
end $$;

create or replace function public.navalha_json(r navalha_reservas) returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
        'codigo', r.codigo, 'servico_id', r.servico_id, 'servico_nome', r.servico_nome,
        'duracao', r.duracao, 'valor', r.valor, 'barbeiro_id', r.barbeiro_id,
        'barbeiro_nome', (select nome from navalha_barbeiros where id = r.barbeiro_id),
        'data', r.data, 'hora', to_char(r.hora, 'HH24:MI'), 'nome', r.nome,
        'whatsapp', r.whatsapp, 'status', r.status)
$$;

-- Criar reserva. Com p_barbeiro nulo ("qualquer disponível"), escolhe o barbeiro livre com menos reservas no dia.
create or replace function public.navalha_criar_reserva(
    p_servico text, p_barbeiro text, p_data date, p_hora text, p_nome text, p_whatsapp text
) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
    s navalha_servicos; o record; livres text[]; escolhido text; r navalha_reservas; tentativa int := 0;
begin
    if length(trim(coalesce(p_nome, ''))) < 2 or p_whatsapp !~ '^55\d{10,11}$' then
        raise exception 'dados_invalidos';
    end if;
    select * into s from navalha_servicos where id = p_servico and ativo;
    if not found then raise exception 'servico_invalido'; end if;

    select d.barbeiros into livres from navalha_disponibilidade(p_data, p_servico, p_barbeiro) d where d.hora = p_hora;
    if livres is null then raise exception 'ocupado'; end if;

    select b into escolhido from unnest(livres) b
     order by (select count(*) from navalha_reservas x where x.barbeiro_id = b and x.data = p_data and x.status = 'confirmado'), b
     limit 1;
    select * into o from navalha_oferta(escolhido, s.id);

    loop
        begin
            insert into navalha_reservas (codigo, servico_id, servico_nome, duracao, valor, comissao_pct, barbeiro_id, data, hora, nome, whatsapp)
            values (
                navalha_novo_codigo(),
                s.id, s.nome, o.duracao, o.preco, o.comissao, escolhido, p_data, p_hora::time,
                trim(regexp_replace(p_nome, '\s+', ' ', 'g')), p_whatsapp)
            returning * into r;
            exit;
        exception
            when exclusion_violation then raise exception 'ocupado';
            when unique_violation then tentativa := tentativa + 1; if tentativa > 3 then raise; end if;
        end;
    end loop;
    return navalha_json(r);
end $$;

-- Consultar pelo código (o código é o "segredo" enviado ao cliente)
create or replace function public.navalha_reserva(p_codigo text) returns jsonb
language sql stable security definer set search_path = public as $$
    select navalha_json(r) from navalha_reservas r where r.codigo = upper(p_codigo)
$$;

create or replace function public.navalha_pode_alterar(r navalha_reservas) returns boolean
language sql stable security definer set search_path = public as $$
    select r.status = 'confirmado'
       and (r.data + r.hora) - navalha_agora() >= make_interval(hours => (select prazo_alterar_h from navalha_config))
$$;

create or replace function public.navalha_cancelar(p_codigo text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r navalha_reservas;
begin
    select * into r from navalha_reservas where codigo = upper(p_codigo) for update;
    if not found then raise exception 'nao_encontrado'; end if;
    if not navalha_pode_alterar(r) then raise exception 'prazo'; end if;
    update navalha_reservas set status = 'cancelado', atualizado_em = now() where id = r.id returning * into r;
    return navalha_json(r);
end $$;

create or replace function public.navalha_remarcar(p_codigo text, p_data date, p_hora text, p_barbeiro text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r navalha_reservas; livres text[];
begin
    select * into r from navalha_reservas where codigo = upper(p_codigo) for update;
    if not found then raise exception 'nao_encontrado'; end if;
    if not navalha_pode_alterar(r) then raise exception 'prazo'; end if;
    select d.barbeiros into livres from navalha_disponibilidade(p_data, r.servico_id, p_barbeiro, r.codigo) d where d.hora = p_hora;
    if livres is null then raise exception 'ocupado'; end if;
    begin
        update navalha_reservas
           set data = p_data, hora = p_hora::time, barbeiro_id = livres[1],
               lembrete_24h = null, lembrete_1h = null, atualizado_em = now()
         where id = r.id returning * into r;
    exception when exclusion_violation then raise exception 'ocupado';
    end;
    return navalha_json(r);
end $$;

-- Catálogo público: serviços, barbeiros e horários (a página lê daqui; o painel edita)
create or replace function public.navalha_catalogo() returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
        'servicos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'duracao', duracao, 'preco', preco,
                        'desc', descricao, 'destaque', destaque) order by ordem, nome) from navalha_servicos where ativo), '[]'),
        'barbeiros', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome, 'papel', b.papel, 'foto', b.foto,
                        'horarioProprio', b.horario_proprio,
                        'horario', (select jsonb_object_agg(h.dia_semana::text, jsonb_build_object('abre', to_char(h.abre, 'HH24:MI'), 'fecha', to_char(h.fecha, 'HH24:MI'),
                                        'pausaIni', to_char(h.pausa_ini, 'HH24:MI'), 'pausaFim', to_char(h.pausa_fim, 'HH24:MI')))
                                      from navalha_barbeiro_horario h where h.barbeiro_id = b.id),
                        'servicos', (select jsonb_object_agg(x.servico_id, jsonb_build_object('faz', x.faz, 'preco', x.preco, 'duracao', x.duracao))
                                      from navalha_barbeiro_servicos x where x.barbeiro_id = b.id))
                        order by b.ordem, b.nome) from navalha_barbeiros b where b.ativo), '[]'),
        'expediente', coalesce((select jsonb_object_agg(dia_semana::text, jsonb_build_object('abre', to_char(abre, 'HH24:MI'), 'fecha', to_char(fecha, 'HH24:MI')))
                        from navalha_expediente), '{}'),
        'diasEspeciais', coalesce((select jsonb_object_agg(data::text, case when abre is null then 'null'::jsonb
                        else jsonb_build_object('abre', to_char(abre, 'HH24:MI'), 'fecha', to_char(fecha, 'HH24:MI')) end)
                        from navalha_dias_especiais where data >= navalha_agora()::date), '{}'),
        'config', (select jsonb_build_object('agendaAbreEm', agenda_abre_em, 'intervaloMin', intervalo_min,
                        'antecedenciaMinMin', antecedencia_min, 'antecedenciaCancelarHoras', prazo_alterar_h,
                        'diasVisiveis', dias_visiveis) from navalha_config))
$$;

-- Permissões: a página (anon) só executa as funções públicas.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.navalha_catalogo() to anon, authenticated;
grant execute on function public.navalha_disponibilidade(date, text, text, text) to anon, authenticated;
grant execute on function public.navalha_criar_reserva(text, text, date, text, text, text) to anon, authenticated;
grant execute on function public.navalha_reserva(text) to anon, authenticated;
grant execute on function public.navalha_cancelar(text) to anon, authenticated;
grant execute on function public.navalha_remarcar(text, date, text, text) to anon, authenticated;

-- ============================================================
-- LEMBRETES (usados pela Edge Function "lembretes")
-- ============================================================
create or replace function public.navalha_lembretes_pendentes()
returns table (id uuid, tipo text, codigo text, nome text, whatsapp text, servico text, barbeiro text, data date, hora text)
language sql stable security definer set search_path = public as $$
    select r.id, t.tipo, r.codigo, r.nome, r.whatsapp, r.servico_nome,
           (select nome from navalha_barbeiros where id = r.barbeiro_id), r.data, to_char(r.hora, 'HH24:MI')
      from navalha_reservas r
      cross join lateral (values
          ('24h', r.lembrete_24h is null and (r.data + r.hora) - navalha_agora() between interval '1 hour 30 minutes' and interval '24 hours'),
          ('1h',  r.lembrete_1h  is null and (r.data + r.hora) - navalha_agora() between interval '0 minutes' and interval '1 hour'),
          ('confirmacao', r.confirmacao_enviada is null and r.criado_em > now() - interval '1 day' and (r.data + r.hora) > navalha_agora())
      ) as t(tipo, devido)
     where r.status = 'confirmado' and t.devido
       -- não manda o de 24h para quem reservou há poucas horas
       -- não manda o de 24h para quem reservou há poucas horas; a confirmação vai sempre antes
       and not (t.tipo = '24h' and r.criado_em > now() - interval '2 hours')
       and (t.tipo = 'confirmacao' or r.confirmacao_enviada is not null or r.criado_em < now() - interval '1 day')
$$;

create or replace function public.navalha_marcar_lembrete(p_id uuid, p_tipo text) returns void
language sql volatile security definer set search_path = public as $$
    update navalha_reservas
       set lembrete_24h = case when p_tipo = '24h' then now() else lembrete_24h end,
           lembrete_1h  = case when p_tipo = '1h'  then now() else lembrete_1h  end,
           confirmacao_enviada = case when p_tipo = 'confirmacao' then now() else confirmacao_enviada end
     where id = p_id
$$;
-- Só o servidor (service_role) pode ler a fila: ela contém nomes e telefones.
revoke execute on function public.navalha_lembretes_pendentes() from public, anon, authenticated;
revoke execute on function public.navalha_marcar_lembrete(uuid, text) from public, anon, authenticated;
grant execute on function public.navalha_lembretes_pendentes() to service_role;
grant execute on function public.navalha_marcar_lembrete(uuid, text) to service_role;

-- Agendador: chama a Edge Function a cada minuto (confirmação chega em até 1 min).
-- Ative as extensões pg_cron e pg_net (Database > Extensions) e troque SEU-PROJETO e a CHAVE.
-- select cron.schedule('navalha-lembretes', '* * * * *', $$
--     select net.http_post(
--         url := 'https://SEU-PROJETO.supabase.co/functions/v1/lembretes',
--         headers := jsonb_build_object('Authorization', 'Bearer SUA_CHAVE_SERVICE_ROLE', 'Content-Type', 'application/json'),
--         body := '{}'::jsonb)
-- $$);

-- ============================================================
-- PAINEL (admin.html) — acesso direto às tabelas só para quem está em navalha_admins
-- ============================================================
create or replace function public.navalha_sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
    select exists (select 1 from navalha_admins where user_id = auth.uid())
$$;
create or replace function public.navalha_sou_dono() returns boolean
language sql stable security definer set search_path = public as $$
    select exists (select 1 from navalha_admins where user_id = auth.uid() and papel = 'dono')
$$;
create or replace function public.navalha_meu_barbeiro() returns text
language sql stable security definer set search_path = public as $$
    select barbeiro_id from navalha_admins where user_id = auth.uid() and papel = 'barbeiro'
$$;
-- Quem está logado: { papel, barbeiro_id, nome } (nulo = sem acesso)
create or replace function public.navalha_eu() returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('papel', papel, 'barbeiro_id', barbeiro_id, 'nome', nome) from navalha_admins where user_id = auth.uid()
$$;
grant execute on function public.navalha_sou_admin(), public.navalha_sou_dono(), public.navalha_meu_barbeiro(), public.navalha_eu() to authenticated;
grant execute on function public.navalha_novo_codigo() to authenticated;
grant execute on function public.navalha_agora() to authenticated;

-- Encaixes feitos pelo painel: preço, duração e comissão seguem a regra do barbeiro.
-- O dono pode informar outro valor; o barbeiro não.
create or replace function public.navalha_reserva_regras() returns trigger
language plpgsql security definer set search_path = public as $$
declare o record;
begin
    select * into o from navalha_oferta(new.barbeiro_id, new.servico_id);
    if new.comissao_pct is null then new.comissao_pct := o.comissao; end if;
    if auth.uid() is not null and not navalha_sou_dono() then
        new.valor := o.preco; new.duracao := o.duracao; new.comissao_pct := o.comissao;
    end if;
    return new;
end $$;
drop trigger if exists navalha_reserva_regras on public.navalha_reservas;
create trigger navalha_reserva_regras before insert on public.navalha_reservas
    for each row execute function public.navalha_reserva_regras();

do $$
declare t text;
begin
    -- catálogo: toda a equipe lê; só o dono altera
    foreach t in array array['navalha_config', 'navalha_expediente', 'navalha_dias_especiais', 'navalha_servicos',
                             'navalha_barbeiros', 'navalha_barbeiro_horario', 'navalha_barbeiro_servicos'] loop
        execute format('drop policy if exists admin_tudo on public.%I', t);
        execute format('drop policy if exists equipe_le on public.%I', t);
        execute format('drop policy if exists dono_edita on public.%I', t);
        execute format('create policy equipe_le on public.%I for select to authenticated using (public.navalha_sou_admin())', t);
        execute format('create policy dono_edita on public.%I for all to authenticated using (public.navalha_sou_dono()) with check (public.navalha_sou_dono())', t);
        execute format('grant select, insert, update, delete on public.%I to authenticated', t);
        execute format('revoke all on public.%I from anon', t);
    end loop;
    -- agenda: o dono vê tudo; o barbeiro só o que é dele
    foreach t in array array['navalha_reservas', 'navalha_bloqueios'] loop
        execute format('drop policy if exists admin_tudo on public.%I', t);
        execute format('drop policy if exists dono_tudo on public.%I', t);
        execute format('drop policy if exists barbeiro_proprio on public.%I', t);
        execute format('create policy dono_tudo on public.%I for all to authenticated using (public.navalha_sou_dono()) with check (public.navalha_sou_dono())', t);
        execute format('create policy barbeiro_proprio on public.%I for all to authenticated using (barbeiro_id = public.navalha_meu_barbeiro()) with check (barbeiro_id = public.navalha_meu_barbeiro())', t);
        execute format('revoke all on public.%I from anon', t);
    end loop;
end $$;
-- reservas: pelo painel só se cria e se muda o status (nada de editar valor ou apagar)
revoke all on public.navalha_reservas from authenticated;
grant select, insert on public.navalha_reservas to authenticated;
grant update (status, atualizado_em) on public.navalha_reservas to authenticated;
grant select, insert, delete on public.navalha_bloqueios to authenticated;
revoke all on public.navalha_admins from anon, authenticated;

-- Depois de criar o usuário do dono em Authentication > Users, rode (com o id dele):
-- insert into public.navalha_admins (user_id, nome) values ('COLE-O-UUID-AQUI', 'Dono');
-- Para cada barbeiro com login próprio (vê só a agenda e a comissão dele):
-- insert into public.navalha_admins (user_id, nome, papel, barbeiro_id) values ('UUID-DO-USUARIO', 'Nome', 'barbeiro', 'barbeiro-1');
