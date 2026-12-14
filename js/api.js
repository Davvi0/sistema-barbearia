// ============================================================
// NAVALHA — dados e disponibilidade
// Dois modos com a mesma interface:
//   • Supabase (produção): quando supabaseUrl/supabaseKey estão no config.
//   • Demonstração: guarda tudo no navegador (localStorage), com uma agenda fictícia.
// Serviços, barbeiros e horários vêm do banco (editados no painel).
// O config.js serve de padrão e para o modo demonstração.
// ============================================================
(function () {
    const C = window.NAVALHA;
    const TZ = "America/Sao_Paulo";
    const usaSupabase = !!(C.supabaseUrl && C.supabaseKey);

    // ---------- utilidades de tempo ----------
    const pad = n => String(n).padStart(2, "0");
    const hm = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
    const paraMin = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
    const isoData = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dataDe = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
    const somaDias = (iso, n) => { const d = dataDe(iso); d.setDate(d.getDate() + n); return isoData(d); };

    // "Agora" sempre no horário de São Paulo, independente do fuso do aparelho.
    function agoraLocal() {
        const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
            timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).formatToParts(new Date()).map(x => [x.type, x.value]));
        return { data: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
    }

    function expedienteDe(iso) {
        if (Object.prototype.hasOwnProperty.call(C.diasEspeciais || {}, iso)) return C.diasEspeciais[iso];
        return C.expediente[dataDe(iso).getDay()] || null;
    }

    // Janela de trabalho do barbeiro no dia (null = não trabalha). Mesma regra do banco.
    function janelaBarbeiro(bid, iso) {
        const b = barbeiro(bid);
        const esp = Object.prototype.hasOwnProperty.call(C.diasEspeciais || {}, iso) ? C.diasEspeciais[iso] : undefined;
        if (esp === null) return null;
        if (!b || !b.horarioProprio) { const e = expedienteDe(iso); return e ? { abre: e.abre, fecha: e.fecha } : null; }
        const h = (b.horario || {})[dataDe(iso).getDay()];
        if (!h) return null;
        let abre = h.abre, fecha = h.fecha;
        if (esp) { abre = abre > esp.abre ? abre : esp.abre; fecha = fecha < esp.fecha ? fecha : esp.fecha; if (fecha <= abre) return null; }
        return { abre, fecha, pausaIni: h.pausaIni || null, pausaFim: h.pausaFim || null };
    }

    // O que o barbeiro cobra por um serviço: { faz, preco, duracao, comissao }
    function oferta(bid, sid) {
        const s = servico(sid), b = barbeiro(bid);
        if (!s) return null;
        const x = (b && b.servicos && b.servicos[sid]) || {};
        const num = v => v === null || v === undefined || v === "" ? null : Number(v);
        return {
            faz: x.faz !== false,
            preco: num(x.preco) ?? s.preco,
            duracao: num(x.duracao) ?? s.duracao,
            comissao: num(x.comissao) ?? num(b && b.comissao) ?? 50,
        };
    }
    // Barbeiros ativos que fazem o serviço
    const barbeirosDo = sid => C.barbeiros.filter(b => oferta(b.id, sid)?.faz);
    // Faixa de preço do serviço entre os barbeiros que o fazem
    function faixaPreco(sid) {
        const p = barbeirosDo(sid).map(b => oferta(b.id, sid).preco);
        const s = servico(sid);
        if (!p.length) return { min: s.preco, max: s.preco };
        return { min: Math.min(...p), max: Math.max(...p) };
    }

    // Dias da agenda; "aberto" considera quem atende (barbeiro escolhido, ou qualquer um que faça o serviço)
    function diasDaAgenda(barbeiroId, servicoId) {
        const hoje = agoraLocal().data;
        const inicio = hoje > C.agendaAbreEm ? hoje : C.agendaAbreEm;
        const quem = (barbeiroId && barbeiroId !== "qualquer" ? C.barbeiros.filter(b => b.id === barbeiroId) : C.barbeiros)
            .filter(b => !servicoId || oferta(b.id, servicoId)?.faz);
        return Array.from({ length: C.diasVisiveis }, (_, i) => {
            const iso = somaDias(inicio, i);
            return { iso, aberto: quem.some(b => janelaBarbeiro(b.id, iso)) };
        });
    }

    // Núcleo: horários livres a partir das ocupações do dia. ocup: [{ barbeiroId, hora, duracao }]
    // Cada barbeiro tem a própria janela, pausa e duração para o serviço.
    function calcularLivres(iso, servicoId, barbeiroId, ocup) {
        if (!expedienteDe(iso) && !C.barbeiros.some(b => b.horarioProprio)) return [];
        const agora = agoraLocal();
        if (iso < agora.data) return [];
        const limite = iso === agora.data ? agora.min + C.antecedenciaMinMin : -1;
        const alvo = (barbeiroId && barbeiroId !== "qualquer" ? C.barbeiros.filter(b => b.id === barbeiroId) : C.barbeiros)
            .filter(b => oferta(b.id, servicoId)?.faz);
        const ocupado = (bid, ini, fim) => ocup.some(r =>
            r.barbeiroId === bid && ini < paraMin(r.hora) + r.duracao && paraMin(r.hora) < fim);
        const porHora = new Map();
        for (const b of alvo) {
            const j = janelaBarbeiro(b.id, iso);
            if (!j) continue;
            const dur = oferta(b.id, servicoId).duracao;
            const abre = paraMin(j.abre), fecha = paraMin(j.fecha);
            const pI = j.pausaIni ? paraMin(j.pausaIni) : null, pF = j.pausaFim ? paraMin(j.pausaFim) : null;
            for (let t = abre; t + dur <= fecha; t += C.intervaloMin) {
                if (t < limite) continue;
                if (pI !== null && t < pF && pI < t + dur) continue;
                if (ocupado(b.id, t, t + dur)) continue;
                if (!porHora.has(t)) porHora.set(t, []);
                porHora.get(t).push(b.id);
            }
        }
        return [...porHora.keys()].sort((x, y) => x - y).map(t => ({ hora: hm(t), barbeiros: porHora.get(t) }));
    }

    function codigoNovo() {
        const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        return Array.from(crypto.getRandomValues(new Uint8Array(10)), n => abc[n % abc.length]).join("");
    }

    const servico = id => C.servicos.find(s => s.id === id) || C.todosServicos?.find(s => s.id === id);
    const barbeiro = id => C.barbeiros.find(b => b.id === id) || C.todosBarbeiros?.find(b => b.id === id);

    function podeAlterar(r) {
        if (r.status !== "confirmado") return false;
        const a = agoraLocal();
        const dias = Math.round((dataDe(r.data) - dataDe(a.data)) / 864e5);
        return dias * 1440 + paraMin(r.hora) - a.min >= C.antecedenciaCancelarHoras * 60;
    }

    // ============================================================
    // MODO DEMONSTRAÇÃO
    // ============================================================
    const K = { res: "navalha_reservas_demo_v3", bloq: "navalha_bloqueios_demo", cat: "navalha_catalogo_demo" };
    const lerK = (k, pad) => { try { return JSON.parse(localStorage.getItem(k)) ?? pad; } catch { return pad; } };
    const gravarK = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const ler = () => lerK(K.res, []);
    const gravar = l => gravarK(K.res, l);

    // Agenda fictícia (passado e futuro) para a demonstração parecer real.
    function semearDemo() {
        if (localStorage.getItem(K.res)) return;
        const nomes = ["Rafael Moura", "Lucas Andrade", "Gustavo Prado", "Thiago Rezende", "Bruno Carvalho", "Pedro Henrique Lima",
            "Mateus Ribeiro", "Felipe Arantes", "João Vitor Souza", "Diego Fontes", "André Queiroz", "Caio Martins", "Leonardo Borges",
            "Vinícius Teles", "Eduardo Paiva", "Henrique Damasceno", "Marcelo Tavares", "Ricardo Assis", "Daniel Cunha", "Otávio Brandão"];
        let s = 20261218;
        const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
        const hoje = agoraLocal().data;
        const lista = [];
        for (let i = -75; i <= 21; i++) {
            const iso = somaDias(hoje, i);
            const exp = C.expediente[dataDe(iso).getDay()];
            if (!exp) continue;
            C.barbeiros.forEach(b => {
                let t = paraMin(exp.abre);
                while (t < paraMin(exp.fecha) - 30) {
                    const sv = C.servicos[Math.floor(rnd() * C.servicos.length)];
                    if (t + sv.duracao > paraMin(exp.fecha)) break;
                    if (rnd() < (i < 0 ? 0.62 : i < 7 ? 0.38 : 0.16)) {
                        // os últimos nomes só vieram há mais de 30 dias: aparecem como "sumidos" no painel
                        const n = Math.floor(rnd() * (i < -30 ? nomes.length : nomes.length - 5));
                        const pass = i < 0 || (i === 0 && t < agoraLocal().min);
                        const x = rnd();
                        lista.push({
                            codigo: codigoNovo(), servicoId: sv.id, servicoNome: sv.nome, duracao: sv.duracao, valor: sv.preco,
                            barbeiroId: b.id, barbeiroNome: b.nome, data: iso, hora: hm(t),
                            nome: nomes[n], whatsapp: "5534991" + String(100000 + n * 7919).slice(-6),
                            status: pass ? (x < 0.06 ? "faltou" : x < 0.13 ? "cancelado" : "concluido") : (x < 0.06 ? "cancelado" : "confirmado"),
                            origem: rnd() < 0.8 ? "site" : "painel", criadoEm: new Date().toISOString()
                        });
                        t += sv.duracao;
                    } else t += 15 * (1 + Math.floor(rnd() * 3));
                }
            });
        }
        gravar(lista);
    }

    function ocupacoesDemo(iso, ignorar) {
        const res = ler().filter(r => r.data === iso && r.status === "confirmado" && r.codigo !== ignorar)
            .map(r => ({ barbeiroId: r.barbeiroId, hora: r.hora, duracao: r.duracao }));
        const bloq = lerK(K.bloq, []).filter(b => b.data === iso)
            .map(b => ({ barbeiroId: b.barbeiroId, hora: b.inicio, duracao: paraMin(b.fim) - paraMin(b.inicio) }));
        return res.concat(bloq);
    }

    const demo = {
        modo: "demo",
        async carregarCatalogo() {
            const cat = lerK(K.cat, null);
            if (cat) aplicarCatalogo(cat);
            semearDemo();
        },
        async disponibilidade(iso, servicoId, barbeiroId, ignorarCodigo) {
            return calcularLivres(iso, servicoId, barbeiroId, ocupacoesDemo(iso, ignorarCodigo));
        },
        async criar({ servicoId, barbeiroId, data, hora, nome, whatsapp }) {
            const s = servico(servicoId);
            const slot = (await this.disponibilidade(data, servicoId, barbeiroId)).find(l => l.hora === hora);
            if (!slot) throw new Error("ocupado");
            const lista = ler();
            const carga = id => lista.filter(r => r.data === data && r.barbeiroId === id && r.status === "confirmado").length;
            const bid = barbeiroId !== "qualquer" ? barbeiroId : [...slot.barbeiros].sort((a, b) => carga(a) - carga(b))[0];
            const o = oferta(bid, servicoId);
            const r = {
                codigo: codigoNovo(), servicoId, servicoNome: s.nome, duracao: o.duracao, valor: o.preco, comissaoPct: o.comissao,
                barbeiroId: bid, barbeiroNome: barbeiro(bid).nome, data, hora, nome, whatsapp,
                status: "confirmado", origem: "site", criadoEm: new Date().toISOString()
            };
            lista.push(r); gravar(lista);
            return r;
        },
        async buscar(codigo) { return ler().find(r => r.codigo === codigo) || null; },
        async cancelar(codigo) {
            const lista = ler(); const r = lista.find(x => x.codigo === codigo);
            if (!r) throw new Error("nao_encontrado");
            if (!podeAlterar(r)) throw new Error("prazo");
            r.status = "cancelado"; gravar(lista); return r;
        },
        async remarcar(codigo, { data, hora, barbeiroId }) {
            const lista = ler(); const r = lista.find(x => x.codigo === codigo);
            if (!r) throw new Error("nao_encontrado");
            if (!podeAlterar(r)) throw new Error("prazo");
            const slot = (await this.disponibilidade(data, r.servicoId, barbeiroId, codigo)).find(l => l.hora === hora);
            if (!slot) throw new Error("ocupado");
            const bid = barbeiroId !== "qualquer" ? barbeiroId : slot.barbeiros[0];
            Object.assign(r, { data, hora, barbeiroId: bid, barbeiroNome: barbeiro(bid).nome });
            gravar(lista); return r;
        }
    };

    // ============================================================
    // MODO SUPABASE (funções em supabase/schema.sql)
    // ============================================================
    function supa() {
        const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey);
        const rpc = async (fn, args) => {
            const { data, error } = await sb.rpc(fn, args);
            if (error) {
                const m = error.message || "";
                for (const k of ["ocupado", "prazo", "nao_encontrado"]) if (m.includes(k)) throw new Error(k);
                throw error;
            }
            return data;
        };
        const mapa = r => r && ({
            codigo: r.codigo, servicoId: r.servico_id, servicoNome: r.servico_nome, duracao: r.duracao,
            valor: Number(r.valor), barbeiroId: r.barbeiro_id, barbeiroNome: r.barbeiro_nome,
            data: r.data, hora: (r.hora || "").slice(0, 5), nome: r.nome, whatsapp: r.whatsapp, status: r.status
        });
        return {
            modo: "supabase", sb,
            async carregarCatalogo() {
                try { aplicarCatalogo(await rpc("navalha_catalogo")); }
                catch (e) { console.error("Catálogo do banco indisponível; usando config.js", e); }
            },
            async disponibilidade(iso, servicoId, barbeiroId, ignorarCodigo) {
                const linhas = await rpc("navalha_disponibilidade", {
                    p_data: iso, p_servico: servicoId, p_barbeiro: barbeiroId === "qualquer" ? null : barbeiroId,
                    p_ignorar_codigo: ignorarCodigo || null
                });
                return (linhas || []).map(l => ({ hora: l.hora.slice(0, 5), barbeiros: l.barbeiros }));
            },
            async criar(d) {
                return mapa(await rpc("navalha_criar_reserva", {
                    p_servico: d.servicoId, p_barbeiro: d.barbeiroId === "qualquer" ? null : d.barbeiroId,
                    p_data: d.data, p_hora: d.hora, p_nome: d.nome, p_whatsapp: d.whatsapp
                }));
            },
            async buscar(codigo) { return mapa(await rpc("navalha_reserva", { p_codigo: codigo })); },
            async cancelar(codigo) { return mapa(await rpc("navalha_cancelar", { p_codigo: codigo })); },
            async remarcar(codigo, d) {
                return mapa(await rpc("navalha_remarcar", {
                    p_codigo: codigo, p_data: d.data, p_hora: d.hora, p_barbeiro: d.barbeiroId === "qualquer" ? null : d.barbeiroId
                }));
            }
        };
    }

    // Catálogo vindo do banco (ou do painel em modo demo) substitui o do config.js
    function aplicarCatalogo(cat) {
        if (!cat) return;
        if (cat.servicos?.length) C.servicos = cat.servicos.filter(s => s.ativo !== false).map(s => ({ ...s, preco: Number(s.preco) }));
        if (cat.barbeiros?.length) C.barbeiros = cat.barbeiros.filter(b => b.ativo !== false);
        if (cat.servicos) C.todosServicos = cat.servicos;
        if (cat.barbeiros) C.todosBarbeiros = cat.barbeiros;
        if (cat.expediente) C.expediente = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, cat.expediente[d] || null]));
        if (cat.diasEspeciais) C.diasEspeciais = cat.diasEspeciais;
        if (cat.config) Object.assign(C, cat.config);
    }

    // ---------- formatação ----------
    const fmtMoeda = v => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: Number(v) % 1 ? 2 : 0 }).format(v);
    const fmtDur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ""}`;
    const fmtDataLonga = iso => dataDe(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

    // ---------- agenda do celular ----------
    function linkGoogle(r) {
        const ini = r.data.replace(/-/g, "") + "T" + r.hora.replace(":", "") + "00";
        const fimMin = paraMin(r.hora) + r.duracao;
        const fim = (fimMin >= 1440 ? somaDias(r.data, 1) : r.data).replace(/-/g, "") + "T" + hm(fimMin % 1440).replace(":", "") + "00";
        const p = new URLSearchParams({
            action: "TEMPLATE", text: r.titulo || `${r.servicoNome} · Navalha Barbearia`, dates: `${ini}/${fim}`, ctz: TZ,
            details: r.detalhes || `Com ${r.barbeiroNome}. Código da reserva: ${r.codigo}`, location: `${C.endereco}, ${C.cidade}`
        });
        return "https://calendar.google.com/calendar/render?" + p.toString();
    }

    function arquivoIcs(r) {
        const f = (iso, min) => iso.replace(/-/g, "") + "T" + hm(min).replace(":", "") + "00";
        const ini = paraMin(r.hora), fim = ini + r.duracao;
        const linhas = [
            "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Navalha Barbearia//Agenda//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
            "BEGIN:VEVENT", `UID:${r.codigo}@navalhabarbearia`,
            `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
            `DTSTART;TZID=${TZ}:${f(r.data, ini)}`, `DTEND;TZID=${TZ}:${f(r.data, Math.min(fim, 1439))}`,
            `SUMMARY:${r.titulo || `${r.servicoNome} · Navalha Barbearia`}`,
            `DESCRIPTION:${r.detalhes || `Com ${r.barbeiroNome}. Código: ${r.codigo}`}`,
            `LOCATION:${C.endereco}\\, ${C.cidade}`,
            "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Navalha Barbearia", "END:VALARM",
            "END:VEVENT", "END:VCALENDAR"
        ];
        return new Blob([linhas.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    }

    const api = usaSupabase ? supa() : demo;
    window.NavalhaAPI = Object.assign(api, {
        pronto: api.carregarCatalogo(),
        aplicarCatalogo, diasDaAgenda, expedienteDe, agoraLocal, podeAlterar, servico, barbeiro, calcularLivres,
        janelaBarbeiro, oferta, barbeirosDo, faixaPreco,
        fmtMoeda, fmtDur, fmtDataLonga, dataDe, isoData, somaDias, paraMin, hm, linkGoogle, arquivoIcs,
        _demo: { K, lerK, gravarK, codigoNovo }
    });
})();
