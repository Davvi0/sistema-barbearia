// ============================================================
// NAVALHA — dados do painel
// Supabase: acesso às tabelas liberado só para usuários em navalha_admins (RLS).
// Demonstração: mesmos dados fictícios da página pública (localStorage).
// ============================================================
(function () {
    const C = window.NAVALHA;
    const A = window.NavalhaAPI;

    const nomeBarb = id => (A.barbeiro(id) || {}).nome || "—";

    // ============================================================
    // SUPABASE
    // ============================================================
    function supa() {
        const sb = A.sb;
        const ok = ({ data, error }) => {
            if (error) {
                if (error.code === "23P01" || /sobreposicao/.test(error.message)) throw new Error("ocupado");
                throw error;
            }
            return data;
        };
        const CAMPOS = "id,codigo,servico_id,servico_nome,duracao,valor,comissao_pct,barbeiro_id,data,hora,nome,whatsapp,status,origem,criado_em";
        const mapa = r => ({
            id: r.id, codigo: r.codigo, servicoId: r.servico_id, servicoNome: r.servico_nome, duracao: r.duracao,
            valor: Number(r.valor), comissaoPct: r.comissao_pct == null ? null : Number(r.comissao_pct), barbeiroId: r.barbeiro_id, barbeiroNome: nomeBarb(r.barbeiro_id),
            data: r.data, hora: r.hora.slice(0, 5), nome: r.nome, whatsapp: r.whatsapp, status: r.status,
            origem: r.origem, criadoEm: r.criado_em
        });
        const hhmm = t => t ? t.slice(0, 5) : null;

        return {
            modo: "supabase",
            async sessao() {
                const { data } = await sb.auth.getSession();
                if (!data.session) return null;
                const { data: eu } = await sb.rpc("navalha_eu");
                if (!eu || (eu.papel === "barbeiro" && !eu.barbeiro_id)) { await sb.auth.signOut(); throw new Error("sem_acesso"); }
                return { email: data.session.user.email, papel: eu.papel, barbeiroId: eu.barbeiro_id, nome: eu.nome };
            },
            async entrar(email, senha) {
                const { error } = await sb.auth.signInWithPassword({ email, password: senha });
                if (error) throw new Error("credenciais");
                return this.sessao();
            },
            async sair() { await sb.auth.signOut(); },

            async reservas(ini, fim) {
                return ok(await sb.from("navalha_reservas").select(CAMPOS).gte("data", ini).lte("data", fim)
                    .order("data").order("hora")).map(mapa);
            },
            async todasReservas() {
                return ok(await sb.from("navalha_reservas").select(CAMPOS).order("data", { ascending: false }).limit(10000)).map(mapa);
            },
            async status(r, status) {
                ok(await sb.from("navalha_reservas").update({ status, atualizado_em: new Date().toISOString() }).eq("id", r.id));
            },
            async criar(d) {
                const s = A.servico(d.servicoId), o = A.oferta(d.barbeiroId, s.id);
                ok(await sb.from("navalha_reservas").insert({
                    servico_id: s.id, servico_nome: s.nome, duracao: o.duracao, valor: o.preco, comissao_pct: o.comissao,
                    barbeiro_id: d.barbeiroId, data: d.data, hora: d.hora, nome: d.nome, whatsapp: d.whatsapp,
                    origem: "painel", confirmacao_enviada: d.avisar ? null : new Date().toISOString()
                }));
            },
            async bloqueios(ini, fim) {
                return ok(await sb.from("navalha_bloqueios").select("id,barbeiro_id,data,inicio,fim,motivo").gte("data", ini).lte("data", fim))
                    .map(b => ({ id: b.id, barbeiroId: b.barbeiro_id, data: b.data, inicio: hhmm(b.inicio), fim: hhmm(b.fim), motivo: b.motivo }));
            },
            async bloquear(b) {
                ok(await sb.from("navalha_bloqueios").insert({ barbeiro_id: b.barbeiroId, data: b.data, inicio: b.inicio, fim: b.fim, motivo: b.motivo }));
            },
            async desbloquear(id) { ok(await sb.from("navalha_bloqueios").delete().eq("id", id)); },

            async catalogo() {
                const [s, b, e, d, bh, bs] = await Promise.all([
                    sb.from("navalha_servicos").select("*").order("ordem"),
                    sb.from("navalha_barbeiros").select("*").order("ordem"),
                    sb.from("navalha_expediente").select("*"),
                    sb.from("navalha_dias_especiais").select("*").gte("data", A.agoraLocal().data).order("data"),
                    sb.from("navalha_barbeiro_horario").select("*"),
                    sb.from("navalha_barbeiro_servicos").select("*")
                ]).then(r => r.map(ok));
                const num = v => v == null ? null : Number(v);
                return {
                    servicos: s.map(x => ({ id: x.id, nome: x.nome, duracao: x.duracao, preco: Number(x.preco), desc: x.descricao, destaque: x.destaque, ativo: x.ativo })),
                    barbeiros: b.map(x => ({
                        id: x.id, nome: x.nome, papel: x.papel, foto: x.foto, ativo: x.ativo,
                        comissao: Number(x.comissao), horarioProprio: x.horario_proprio,
                        horario: Object.fromEntries(bh.filter(h => h.barbeiro_id === x.id).map(h => [h.dia_semana, {
                            abre: hhmm(h.abre), fecha: hhmm(h.fecha), ...(h.pausa_ini ? { pausaIni: hhmm(h.pausa_ini), pausaFim: hhmm(h.pausa_fim) } : {})
                        }])),
                        servicos: Object.fromEntries(bs.filter(v => v.barbeiro_id === x.id).map(v => [v.servico_id, {
                            faz: v.faz, preco: num(v.preco), duracao: v.duracao, comissao: num(v.comissao)
                        }]))
                    })),
                    expediente: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(n => {
                        const r = e.find(x => x.dia_semana === n);
                        return [n, r ? { abre: hhmm(r.abre), fecha: hhmm(r.fecha) } : null];
                    })),
                    diasEspeciais: Object.fromEntries(d.map(x => [x.data, x.abre ? { abre: hhmm(x.abre), fecha: hhmm(x.fecha) } : null]))
                };
            },
            async salvarCatalogo(c) {
                ok(await sb.from("navalha_servicos").upsert(c.servicos.map((s, i) => ({
                    id: s.id, nome: s.nome, duracao: s.duracao, preco: s.preco, descricao: s.desc || "", destaque: !!s.destaque, ativo: s.ativo !== false, ordem: i
                }))));
                ok(await sb.from("navalha_barbeiros").upsert(c.barbeiros.map((b, i) => ({
                    id: b.id, nome: b.nome, papel: b.papel || "Barbeiro", foto: b.foto || "", ativo: b.ativo !== false, ordem: i,
                    comissao: b.comissao ?? 50, horario_proprio: !!b.horarioProprio
                }))));
                // horários próprios e exceções de serviço: regrava tudo
                ok(await sb.from("navalha_barbeiro_horario").delete().gte("dia_semana", 0));
                const bh = c.barbeiros.flatMap(b => Object.entries(b.horario || {}).filter(([, h]) => h).map(([d, h]) => ({
                    barbeiro_id: b.id, dia_semana: Number(d), abre: h.abre, fecha: h.fecha, pausa_ini: h.pausaIni || null, pausa_fim: h.pausaIni ? h.pausaFim : null
                })));
                if (bh.length) ok(await sb.from("navalha_barbeiro_horario").insert(bh));
                ok(await sb.from("navalha_barbeiro_servicos").delete().neq("servico_id", ""));
                const bs = c.barbeiros.flatMap(b => Object.entries(b.servicos || {})
                    .filter(([sid, x]) => c.servicos.some(s => s.id === sid) && (x.faz === false || x.preco != null || x.duracao != null || x.comissao != null))
                    .map(([sid, x]) => ({ barbeiro_id: b.id, servico_id: sid, faz: x.faz !== false, preco: x.preco ?? null, duracao: x.duracao ?? null, comissao: x.comissao ?? null })));
                if (bs.length) ok(await sb.from("navalha_barbeiro_servicos").insert(bs));
                ok(await sb.from("navalha_expediente").delete().gte("dia_semana", 0));
                const exp = Object.entries(c.expediente).filter(([, v]) => v).map(([k, v]) => ({ dia_semana: Number(k), abre: v.abre, fecha: v.fecha }));
                if (exp.length) ok(await sb.from("navalha_expediente").insert(exp));
                ok(await sb.from("navalha_dias_especiais").delete().gte("data", A.agoraLocal().data));
                const esp = Object.entries(c.diasEspeciais).map(([data, v]) => ({ data, abre: v ? v.abre : null, fecha: v ? v.fecha : null }));
                if (esp.length) ok(await sb.from("navalha_dias_especiais").insert(esp));
            }
        };
    }

    // ============================================================
    // DEMONSTRAÇÃO
    // ============================================================
    function demo() {
        const { K, lerK, gravarK, codigoNovo } = A._demo;
        const lerR = () => lerK(K.res, []).map(r => ({ ...r, id: r.id || r.codigo, barbeiroNome: nomeBarb(r.barbeiroId) }));
        const gravarR = l => gravarK(K.res, l.map(({ barbeiroNome, ...r }) => ({ ...r, barbeiroNome })));
        const sobrepoe = (lista, d, ignorarId) => lista.some(r => r.status === "confirmado" && r.id !== ignorarId &&
            r.barbeiroId === d.barbeiroId && r.data === d.data &&
            A.paraMin(d.hora) < A.paraMin(r.hora) + r.duracao && A.paraMin(r.hora) < A.paraMin(d.hora) + d.duracao);

        return {
            modo: "demo",
            async sessao() {
                const v = sessionStorage.getItem("navalha_demo_admin");
                if (!v) return null;
                if (v === "1") return { email: "Demonstração · dono", papel: "dono" };
                const b = A.barbeiro(v);
                return b ? { email: `Demonstração · ${b.nome}`, papel: "barbeiro", barbeiroId: b.id, nome: b.nome } : null;
            },
            // papel: "dono" ou o id de um barbeiro (para ver o painel como ele)
            async entrar(papel = "dono") { sessionStorage.setItem("navalha_demo_admin", papel === "dono" ? "1" : papel); return this.sessao(); },
            async sair() { sessionStorage.removeItem("navalha_demo_admin"); },

            async reservas(ini, fim) {
                return lerR().filter(r => r.data >= ini && r.data <= fim && this._meu(r)).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
            },
            async todasReservas() { return lerR().filter(r => this._meu(r)); },
            // como no banco: o barbeiro logado só enxerga o que é dele
            _meu(r) { const v = sessionStorage.getItem("navalha_demo_admin"); return !v || v === "1" || r.barbeiroId === v; },
            async status(r, status) {
                const l = lerR(); const x = l.find(y => y.id === r.id);
                if (status === "confirmado" && sobrepoe(l, x, x.id)) throw new Error("ocupado");
                x.status = status; gravarR(l);
            },
            async criar(d) {
                const s = A.servico(d.servicoId), o = A.oferta(d.barbeiroId, s.id);
                const l = lerR();
                const novo = { codigo: codigoNovo(), servicoId: s.id, servicoNome: s.nome, duracao: o.duracao, valor: o.preco, comissaoPct: o.comissao,
                    barbeiroId: d.barbeiroId, data: d.data, hora: d.hora, nome: d.nome, whatsapp: d.whatsapp,
                    status: "confirmado", origem: "painel", criadoEm: new Date().toISOString() };
                novo.id = novo.codigo;
                if (sobrepoe(l, novo)) throw new Error("ocupado");
                l.push(novo); gravarR(l);
            },
            async bloqueios(ini, fim) { return lerK(K.bloq, []).filter(b => b.data >= ini && b.data <= fim && this._meu(b)); },
            async bloquear(b) { const l = lerK(K.bloq, []); l.push({ ...b, id: codigoNovo() }); gravarK(K.bloq, l); },
            async desbloquear(id) { gravarK(K.bloq, lerK(K.bloq, []).filter(b => b.id !== id)); },

            async catalogo() {
                const salvo = lerK(K.cat, null);
                if (salvo) return JSON.parse(JSON.stringify(salvo));
                return JSON.parse(JSON.stringify({
                    servicos: (C.todosServicos || C.servicos).map(s => ({ ...s, ativo: s.ativo !== false })),
                    barbeiros: (C.todosBarbeiros || C.barbeiros).map(b => ({ ...b, ativo: b.ativo !== false })),
                    expediente: C.expediente, diasEspeciais: C.diasEspeciais || {}
                }));
            },
            async salvarCatalogo(c) { gravarK(K.cat, c); },
            recomecar() { [K.res, K.bloq, K.cat].forEach(k => localStorage.removeItem(k)); }
        };
    }

    window.NavalhaAdmin = A.modo === "supabase" ? supa() : demo();
})();
