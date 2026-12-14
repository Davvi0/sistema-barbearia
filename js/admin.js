// ============================================================
// NAVALHA — painel da equipe
// ============================================================
(function () {
    const C = window.NAVALHA;
    const A = window.NavalhaAPI;
    const P = window.NavalhaAdmin;
    const $ = s => document.querySelector(s);
    const $$ = s => Array.from(document.querySelectorAll(s));
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    const st = {
        pagina: "agenda", dia: A.agoraLocal().data, barb: "todos",
        periodo: "mes", filtroCli: "todos", busca: "",
        cat: null, rascunho: null, sujo: false, clientes: [], abertos: new Set()
    };
    const celular = matchMedia("(max-width: 959px)");
    try { st.vista = localStorage.getItem("navalha_vista") || "lista"; } catch (e) { st.vista = "lista"; }

    // ---------- formatação ----------
    const hoje = () => A.agoraLocal().data;
    const fmtTel = w => { const d = String(w).replace(/^55/, ""); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : w; };
    const wa = (num, txt) => `https://wa.me/${num}${txt ? `?text=${encodeURIComponent(txt)}` : ""}`;
    const iniciais = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();
    const primeiro = n => String(n).split(" ")[0];
    // primeiro nome do barbeiro, ou o nome completo se outro tiver o mesmo primeiro nome
    const apelido = nome => C.barbeiros.filter(x => primeiro(x.nome) === primeiro(nome)).length > 1 ? nome : primeiro(nome);
    const fimDe = r => A.hm(A.paraMin(r.hora) + r.duracao);
    const dataCurta = iso => A.dataDe(iso).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "");
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const diasEntre = (a, b) => Math.round((A.dataDe(b) - A.dataDe(a)) / 864e5);
    const STATUS = { confirmado: "Confirmado", concluido: "Concluído", faltou: "Faltou", cancelado: "Cancelado" };

    // Já aconteceu e não foi marcado como falta/cancelado → conta como atendido
    function realizado(r) {
        if (r.status === "concluido") return true;
        if (r.status !== "confirmado") return false;
        const a = A.agoraLocal();
        return r.data < a.data || (r.data === a.data && A.paraMin(r.hora) + r.duracao <= a.min);
    }

    function toast(msg) {
        const t = $("#toast");
        t.textContent = msg; t.classList.add("on");
        clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 2600);
    }

    // ============================================================
    // SHEET
    // ============================================================
    let aoFechar = null;
    function abrirSheet(titulo, html, montar) {
        $("#sheetT").textContent = titulo;
        $("#sheetB").innerHTML = html;
        $("#sheet").hidden = $("#sheetBg").hidden = false;
        requestAnimationFrame(() => document.body.classList.add("sheet-on"));
        montar && montar($("#sheetB"));
        setTimeout(() => ($("#sheetB").querySelector("[autofocus]") || $("#sheetX")).focus({ preventScroll: true }), 50);
    }
    function fecharSheet() {
        document.body.classList.remove("sheet-on");
        setTimeout(() => { $("#sheet").hidden = $("#sheetBg").hidden = true; $("#sheetB").innerHTML = ""; }, 260);
        aoFechar && aoFechar(); aoFechar = null;
    }
    // arrastar a alça (ou o título) para baixo fecha a janela no celular
    (function () {
        const sh = $("#sheet");
        let y0 = 0, dy = 0, t0 = 0, arrastando = false;
        sh.addEventListener("pointerdown", e => {
            if (!celular.matches || e.button !== 0) return;
            if (e.target.closest("button, input, select, textarea, a")) return;
            const topo = e.clientY - sh.getBoundingClientRect().top;
            if (!e.target.closest(".sheet-grip, .sheet-h") && topo > 72) return;
            arrastando = true; y0 = e.clientY; dy = 0; t0 = performance.now();
            sh.style.transition = "none";
            sh.setPointerCapture(e.pointerId);
        });
        sh.addEventListener("pointermove", e => {
            if (!arrastando) return;
            dy = e.clientY - y0;
            // para cima resiste (efeito elástico); para baixo segue o dedo
            const y = dy < 0 ? -Math.sqrt(-dy) * 2 : dy;
            sh.style.transform = `translateY(${y}px)`;
        });
        const soltar = () => {
            if (!arrastando) return;
            arrastando = false;
            const vel = dy / Math.max(1, performance.now() - t0);
            sh.style.transition = "";
            sh.style.transform = "";
            if (dy > 110 || (dy > 30 && vel > 0.5)) fecharSheet();
        };
        sh.addEventListener("pointerup", soltar);
        sh.addEventListener("pointercancel", soltar);
    })();
    $("#sheetX").addEventListener("click", fecharSheet);
    $("#sheetBg").addEventListener("click", fecharSheet);
    addEventListener("keydown", e => { if (e.key === "Escape" && !$("#sheet").hidden) fecharSheet(); });

    // ============================================================
    // LOGIN
    // ============================================================
    async function iniciar() {
        await A.pronto;
        if (P.modo === "demo") {
            $("#formLogin").hidden = true;
            $("#loginDemo").hidden = false;
            $("#demoBar").hidden = false;
        }
        let s = null;
        try { s = await P.sessao(); } catch (e) { $("#lErr").textContent = e.message === "sem_acesso" ? "Esta conta não tem acesso ao painel." : ""; }
        s ? entrarNoApp(s) : ($("#login").hidden = false);
    }

    $("#formLogin").addEventListener("submit", async e => {
        e.preventDefault();
        const b = $("#lBtn");
        b.disabled = true; b.textContent = "Entrando…"; $("#lErr").textContent = "";
        try { entrarNoApp(await P.entrar($("#lEmail").value.trim(), $("#lSenha").value)); }
        catch (err) { $("#lErr").textContent = err.message === "sem_acesso" ? "Esta conta não tem acesso ao painel." : "E-mail ou senha incorretos."; }
        finally { b.disabled = false; b.textContent = "Entrar"; }
    });
    $("#lDemo").addEventListener("click", async () => entrarNoApp(await P.entrar()));
    $("#lDemoBarb").addEventListener("click", async () => entrarNoApp(await P.entrar(C.barbeiros[0].id)));
    $$("[data-sair]").forEach(b => b.addEventListener("click", async () => { await P.sair(); location.reload(); }));
    $("#resetDemo").addEventListener("click", () => { P.recomecar(); location.reload(); });

    const ehBarbeiro = () => st.eu && st.eu.papel === "barbeiro";
    async function entrarNoApp(s) {
        st.eu = s;
        $("#login").hidden = true;
        $("#app").hidden = false;
        $("#usuario").textContent = s.email;
        st.cat = await P.catalogo();
        A.aplicarCatalogo(st.cat);
        // barbeiro: só a própria agenda, clientes e comissão; sem Ajustes
        document.body.classList.toggle("papel-barbeiro", ehBarbeiro());
        if (ehBarbeiro()) {
            st.barb = s.barbeiroId;
            $("#tabs [data-page=ajustes]").hidden = true;
            if (location.hash === "#ajustes") location.hash = "#agenda";
        }
        irPagina(location.hash.slice(1) || "agenda");
    }

    // ============================================================
    // NAVEGAÇÃO
    // ============================================================
    const PAGINAS = { agenda: renderAgenda, resumo: renderResumo, clientes: renderClientes, ajustes: renderAjustes };
    function irPagina(p) {
        if (!PAGINAS[p] || (p === "ajustes" && ehBarbeiro())) p = "agenda";
        if (st.pagina === "ajustes" && p !== "ajustes" && st.sujo && !confirm("Descartar as alterações não salvas?")) return;
        if (p !== "ajustes") { st.sujo = false; $("#saveBar").hidden = true; }
        st.pagina = p;
        history.replaceState(null, "", "#" + p);
        $$(".page").forEach(s => { s.hidden = s.dataset.page !== p; });
        $$("#tabs button").forEach(b => b.setAttribute("aria-current", b.dataset.page === p ? "page" : "false"));
        scrollTo(0, 0);
        PAGINAS[p]();
    }
    $("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-page]"); if (b) irPagina(b.dataset.page); });

    // ============================================================
    // AGENDA
    // ============================================================
    const PX = 1.5;  // pixels por minuto na linha do tempo
    let agCache = { reservas: [], bloqueios: [] };

    function inicioSemana(iso) { const d = A.dataDe(iso).getDay(); return A.somaDias(iso, d === 0 ? -6 : 1 - d); }

    async function renderAgenda() {
        const ini = inicioSemana(st.dia), fim = A.somaDias(ini, 6);
        const [reservas, bloqueios] = await Promise.all([P.reservas(ini, fim), P.bloqueios(ini, fim)]);
        agCache = { reservas, bloqueios };

        // título
        const h = hoje(), dt = A.dataDe(st.dia);
        $("#agTitulo").textContent = st.dia === h ? "Hoje" : st.dia === A.somaDias(h, 1) ? "Amanhã" : st.dia === A.somaDias(h, -1) ? "Ontem"
            : cap(dt.toLocaleDateString("pt-BR", { weekday: "long" }));
        $("#agTituloK").textContent = cap(dt.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }));

        // semana
        const sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
        $("#semana").innerHTML = Array.from({ length: 7 }, (_, i) => {
            const iso = A.somaDias(ini, i), d = A.dataDe(iso);
            const n = reservas.filter(r => r.data === iso && r.status !== "cancelado").length;
            const fechado = !A.expedienteDe(iso);
            return `<button type="button" role="tab" class="wd ${iso === h ? "is-today" : ""} ${fechado ? "closed" : ""}" data-iso="${iso}" aria-selected="${iso === st.dia}">
                <small>${sem[d.getDay()]}</small><b>${d.getDate()}</b><i>${n ? n : fechado ? "—" : "·"}</i></button>`;
        }).join("");

        // filtro de barbeiros
        const barbs = ehBarbeiro() ? C.barbeiros.filter(b => b.id === st.eu.barbeiroId) : C.barbeiros;
        if (ehBarbeiro()) st.barb = st.eu.barbeiroId;
        else if (st.barb !== "todos" && !barbs.some(b => b.id === st.barb)) st.barb = "todos";
        $("#filtroBarb").innerHTML = [`<button type="button" data-b="todos" aria-pressed="${st.barb === "todos"}">Todos</button>`]
            .concat(barbs.map(b => {
                const repetido = barbs.filter(x => primeiro(x.nome) === primeiro(b.nome)).length > 1;
                return `<button type="button" data-b="${b.id}" aria-pressed="${st.barb === b.id}">${esc(repetido ? b.nome : primeiro(b.nome))}</button>`;
            })).join("");

        renderDia();
    }

    function renderDia() {
        const doDia = agCache.reservas.filter(r => r.data === st.dia);
        const ativos = doDia.filter(r => r.status !== "cancelado");
        const visiveis = st.barb === "todos" ? ativos : ativos.filter(r => r.barbeiroId === st.barb);
        const canceladas = doDia.filter(r => r.status === "cancelado" && (st.barb === "todos" || r.barbeiroId === st.barb));
        const soma = visiveis.filter(r => r.status !== "faltou").reduce((s, r) => s + r.valor, 0);
        $("#agStats").innerHTML = `
            <span><b>${visiveis.length}</b> ${visiveis.length === 1 ? "atendimento" : "atendimentos"}</span>
            <span><b>${A.fmtMoeda(soma)}</b> no dia</span>
            ${canceladas.length ? `<button type="button" class="link-btn" id="verCanc">${canceladas.length} ${canceladas.length === 1 ? "cancelada" : "canceladas"}</button>` : ""}`;
        const vc = $("#verCanc");
        if (vc) vc.onclick = () => abrirSheet("Canceladas", `<ul class="mini-list">${canceladas.map(r => `
            <li><button type="button" data-cod="${r.id}"><b>${r.hora}</b> ${esc(r.nome)}<span>${esc(r.servicoNome)} · ${esc(r.barbeiroNome)}</span></button></li>`).join("")}</ul>`,
            el => el.addEventListener("click", e => { const b = e.target.closest("[data-cod]"); if (b) detalhe(canceladas.find(r => r.id === b.dataset.cod)); }));

        const exp = A.expedienteDe(st.dia);
        const bloqsDia = agCache.bloqueios.filter(b => b.data === st.dia && (st.barb === "todos" || b.barbeiroId === st.barb));
        const emLista = celular.matches && st.vista === "lista";
        $$("#vista button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === (emLista ? "lista" : "grade")));
        $("#agLista").hidden = !emLista;
        $(".timeline-wrap").hidden = emLista;
        if (emLista) return renderLista(visiveis, bloqsDia, exp);

        // faixa de horas
        const cols = st.barb === "todos" ? C.barbeiros : C.barbeiros.filter(b => b.id === st.barb);
        const jan = Object.fromEntries(cols.map(b => [b.id, A.janelaBarbeiro(b.id, st.dia)]));
        const js = Object.values(jan).filter(Boolean);
        let ini = js.length ? Math.min(...js.map(j => A.paraMin(j.abre))) : exp ? A.paraMin(exp.abre) : 9 * 60;
        let fim = js.length ? Math.max(...js.map(j => A.paraMin(j.fecha))) : exp ? A.paraMin(exp.fecha) : 19 * 60;
        ativos.forEach(r => { ini = Math.min(ini, A.paraMin(r.hora)); fim = Math.max(fim, A.paraMin(r.hora) + r.duracao); });
        ini = Math.floor(ini / 60) * 60; fim = Math.ceil(fim / 60) * 60;
        const alt = (fim - ini) * PX;

        const bloqs = agCache.bloqueios.filter(b => b.data === st.dia);
        const a = A.agoraLocal();
        const linhaAgora = st.dia === a.data && a.min >= ini && a.min <= fim ? `<div class="now" style="top:${(a.min - ini) * PX}px"><i></i></div>` : "";

        const horas = [];
        for (let m = ini; m <= fim; m += 60) horas.push(`<span style="top:${(m - ini) * PX}px">${A.hm(m)}</span>`);

        $("#timeline").style.setProperty("--cols", cols.length);
        $("#timeline").style.setProperty("--hora", `${60 * PX}px`);
        $("#timeline").innerHTML = `
            <div class="tl-head">
                <div class="tl-gut"></div>
                ${cols.map(b => {
                    const n = ativos.filter(r => r.barbeiroId === b.id).length;
                    return `<div class="tl-col-h"><span class="av">${iniciais(b.nome)}</span><span><b>${esc(b.nome)}</b><small>${n} ${n === 1 ? "horário" : "horários"}</small></span></div>`;
                }).join("")}
            </div>
            <div class="tl-body" style="height:${alt}px">
                <div class="tl-gut">${horas.join("")}</div>
                ${cols.map(b => `
                    <div class="tl-col" data-barb="${b.id}" data-ini="${ini}">
                        ${!jan[b.id] ? `<div class="closed-day">${exp ? "Folga" : "Fechado"}</div>` : ""}
                        ${jan[b.id] ? faixaFora(ini, A.paraMin(jan[b.id].abre), fim, A.paraMin(jan[b.id].fecha)) : ""}
                        ${jan[b.id]?.pausaIni ? `<div class="off pausa" style="top:${(A.paraMin(jan[b.id].pausaIni) - ini) * PX}px;height:${(A.paraMin(jan[b.id].pausaFim) - A.paraMin(jan[b.id].pausaIni)) * PX}px"><span>Pausa</span></div>` : ""}
                        ${bloqs.filter(k => k.barbeiroId === b.id).map(k => {
                            const t = A.paraMin(k.inicio), d = A.paraMin(k.fim) - t;
                            return `<button type="button" class="blk" data-bloq="${k.id}" style="top:${(t - ini) * PX}px;height:${d * PX}px"><span>${esc(k.motivo || "Bloqueado")}</span><small>${k.inicio}–${k.fim}</small></button>`;
                        }).join("")}
                        ${ativos.filter(r => r.barbeiroId === b.id).map(r => {
                            const t = A.paraMin(r.hora), h = r.duracao * PX;
                            return `<button type="button" class="ev st-${r.status} ${h < 46 ? "tiny" : ""}" data-cod="${r.id}" style="top:${(t - ini) * PX}px;height:${h - 2}px">
                                <span class="ev-t">${r.hora}<i> – ${fimDe(r)}</i></span>
                                <span class="ev-n">${esc(r.nome)}</span>
                                <span class="ev-s">${esc(r.servicoNome)}</span>
                            </button>`;
                        }).join("")}
                    </div>`).join("")}
                ${linhaAgora}
            </div>`;

        if (linhaAgora && !renderDia._rolou) {
            renderDia._rolou = true;
            const y = $("#timeline .now").getBoundingClientRect().top + scrollY - innerHeight / 3;
            scrollTo({ top: Math.max(0, y) });
        }
    }

    // ---------- lista do dia (celular) ----------
    function renderLista(reservas, bloqs, exp) {
        const a = A.agoraLocal(), ehHoje = st.dia === a.data, passado = st.dia < a.data;
        const umBarb = st.barb !== "todos" || C.barbeiros.length === 1;
        const barbDe = id => C.barbeiros.find(b => b.id === id);
        const itens = [
            ...reservas.map(r => ({ t: A.paraMin(r.hora), f: A.paraMin(r.hora) + r.duracao, r })),
            ...bloqs.map(b => ({ t: A.paraMin(b.inicio), f: A.paraMin(b.fim), b })),
        ].sort((x, y) => x.t - y.t || (x.b ? 1 : -1));

        // pausa fixa e horários livres (só quando um barbeiro está selecionado)
        const bSel = st.barb !== "todos" ? st.barb : C.barbeiros[0]?.id;
        const bj = umBarb ? A.janelaBarbeiro(bSel, st.dia) : null;
        if (bj && bj.pausaIni) {
            itens.push({ t: A.paraMin(bj.pausaIni), f: A.paraMin(bj.pausaFim), pausa: true });
            itens.sort((x, y) => x.t - y.t);
        }
        if (umBarb && bj) {
            const abre = A.paraMin(bj.abre), fecha = A.paraMin(bj.fecha);
            let cursor = ehHoje ? Math.max(abre, Math.ceil((a.min + 1) / 15) * 15) : abre;
            if (!passado) {
                const livres = [];
                for (const it of itens) {
                    if (it.t - cursor >= 30) livres.push({ t: cursor, f: it.t, livre: true });
                    cursor = Math.max(cursor, it.f);
                }
                if (fecha - cursor >= 30) livres.push({ t: cursor, f: fecha, livre: true });
                itens.push(...livres);
                itens.sort((x, y) => x.t - y.t || (x.livre ? -1 : 1));
            }
        }

        if (!reservas.length && (umBarb ? !bj : !exp)) {
            $("#agLista").innerHTML = exp
                ? `<div class="li-vazio"><b>Folga</b><p>${esc(A.barbeiro(bSel)?.nome || "")} não atende neste dia.</p></div>`
                : `<div class="li-vazio"><b>Fechado</b><p>A casa não abre neste dia.</p></div>`;
            return;
        }
        if (!reservas.length && !itens.some(i => i.livre) && !bloqs.length) {
            $("#agLista").innerHTML = `<div class="li-vazio"><b>Agenda livre</b><p>Nenhum atendimento ${passado ? "neste dia" : "marcado ainda"}.</p>
                ${passado ? "" : `<button type="button" class="btn ghost sm" data-novo>Novo agendamento</button>`}</div>`;
            return;
        }

        // destaque: quem está na cadeira agora / próximo cliente
        let topo = "";
        if (ehHoje) {
            const confirmadas = reservas.filter(r => r.status === "confirmado");
            const agora = confirmadas.find(r => A.paraMin(r.hora) <= a.min && A.paraMin(r.hora) + r.duracao > a.min);
            const prox = confirmadas.find(r => A.paraMin(r.hora) > a.min);
            const r = agora || prox;
            if (r) {
                const falta = A.paraMin(r.hora) - a.min;
                const quando = agora ? `Em atendimento · até ${fimDe(r)}` : falta < 60 ? `Próximo · em ${falta} min` : `Próximo · às ${r.hora}`;
                topo = `<button type="button" class="li-prox" data-cod="${r.id}">
                    <span class="li-prox-k">${quando}</span>
                    <span class="li-prox-n">${esc(r.nome)}</span>
                    <span class="li-prox-s">${esc(r.servicoNome)} · ${esc(apelido(r.barbeiroNome))} · ${A.fmtMoeda(r.valor)}</span>
                    <span class="li-prox-wa" data-wa="${r.whatsapp}" role="link" aria-label="WhatsApp de ${esc(r.nome)}">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.8z"/></svg></span>
                </button>`;
            }
        }

        let linhaAgora = ehHoje ? false : true;
        const linhas = itens.map(it => {
            let pre = "";
            if (!linhaAgora && it.f > a.min) {
                linhaAgora = true;
                pre = `<div class="li-now"><i></i><span>Agora · ${A.hm(a.min)}</span></div>`;
            }
            const foi = passado || (ehHoje && it.f <= a.min);
            if (it.pausa) {
                return pre + `<div class="li li-blk li-pausa ${foi ? "foi" : ""}">
                    <span class="li-t"><b>${A.hm(it.t)}</b><small>${A.hm(it.f)}</small></span>
                    <span class="li-m"><b>Pausa</b><small>Intervalo fixo</small></span><span></span></div>`;
            }
            if (it.livre) {
                return pre + `<button type="button" class="li li-livre" data-livre="${A.hm(it.t)}" data-barb="${bSel}">
                    <span class="li-t"><b>${A.hm(it.t)}</b><small>${A.hm(it.f)}</small></span>
                    <span class="li-m"><b>Livre</b><small>${A.fmtDur(it.f - it.t)} · toque para encaixar</small></span>
                    <span class="li-plus" aria-hidden="true">+</span></button>`;
            }
            if (it.b) {
                const b = it.b;
                return pre + `<button type="button" class="li li-blk ${foi ? "foi" : ""}" data-bloq="${b.id}">
                    <span class="li-t"><b>${b.inicio}</b><small>${b.fim}</small></span>
                    <span class="li-m"><b>${esc(b.motivo || "Bloqueado")}</b><small>${umBarb ? "Horário fechado" : esc(barbDe(b.barbeiroId)?.nome || "")}</small></span>
                    <span class="li-r"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/></svg></span></button>`;
            }
            const r = it.r, barb = barbDe(r.barbeiroId);
            const marca = r.status === "concluido" ? `<em class="ok">Concluído</em>` : r.status === "faltou" ? `<em class="no">Faltou</em>`
                : foi ? `<em class="pend">Marcar</em>` : "";
            return pre + `<button type="button" class="li st-${r.status} ${foi ? "foi" : ""}" data-cod="${r.id}">
                <span class="li-t"><b>${r.hora}</b><small>${fimDe(r)}</small></span>
                <span class="li-m"><b>${esc(r.nome)}</b><small>${esc(r.servicoNome)}${umBarb ? "" : ` · ${esc(apelido(barb?.nome || r.barbeiroNome))}`}</small></span>
                <span class="li-r"><span class="li-v">${A.fmtMoeda(r.valor)}</span>${marca}</span>
            </button>`;
        }).join("");
        $("#agLista").innerHTML = topo + `<div class="li-wrap">${linhas}</div>`;

        if (ehHoje && !renderLista._rolou) {
            renderLista._rolou = true;
            const alvo = $("#agLista .li-now");
            if (alvo) scrollTo({ top: Math.max(0, alvo.getBoundingClientRect().top + scrollY - innerHeight * 0.42) });
        }
    }

    $("#agLista").addEventListener("click", e => {
        const w = e.target.closest("[data-wa]");
        if (w) { e.stopPropagation(); return open(wa(w.dataset.wa), "_blank", "noopener"); }
        const r = e.target.closest("[data-cod]");
        if (r) return detalhe(agCache.reservas.find(x => x.id === r.dataset.cod));
        const b = e.target.closest("[data-bloq]");
        if (b) return detalheBloqueio(agCache.bloqueios.find(x => x.id === b.dataset.bloq));
        const l = e.target.closest("[data-livre]");
        if (l) return formNovo({ barbeiroId: l.dataset.barb, data: st.dia, hora: l.dataset.livre });
        if (e.target.closest("[data-novo]")) formNovo({ data: st.dia });
    });
    $("#vista").addEventListener("click", e => {
        const b = e.target.closest("[data-v]"); if (!b) return;
        st.vista = b.dataset.v;
        try { localStorage.setItem("navalha_vista", st.vista); } catch (er) {}
        renderDia();
    });
    celular.addEventListener("change", () => { if (st.pagina === "agenda") renderDia(); });

    function faixaFora(ini, abre, fim, fecha) {
        let h = "";
        if (abre > ini) h += `<div class="off" style="top:0;height:${(abre - ini) * PX}px"></div>`;
        if (fecha < fim) h += `<div class="off" style="top:${(fecha - ini) * PX}px;height:${(fim - fecha) * PX}px"></div>`;
        return h;
    }

    $("#semana").addEventListener("click", e => {
        const b = e.target.closest("[data-iso]"); if (!b) return;
        st.dia = b.dataset.iso;
        $$("#semana .wd").forEach(x => x.setAttribute("aria-selected", x === b));
        renderAgenda();
    });
    $("#diaAnt").addEventListener("click", () => { st.dia = A.somaDias(st.dia, -7); renderAgenda(); });
    $("#diaProx").addEventListener("click", () => { st.dia = A.somaDias(st.dia, 7); renderAgenda(); });
    $("#agTitulo").addEventListener("click", () => { st.dia = hoje(); renderAgenda(); });
    $("#filtroBarb").addEventListener("click", e => {
        const b = e.target.closest("[data-b]"); if (!b) return;
        st.barb = b.dataset.b;
        $$("#filtroBarb button").forEach(x => x.setAttribute("aria-pressed", x === b));
        renderDia();
    });

    $("#timeline").addEventListener("click", e => {
        const ev = e.target.closest(".ev");
        if (ev) return detalhe(agCache.reservas.find(r => r.id === ev.dataset.cod));
        const bk = e.target.closest(".blk");
        if (bk) return detalheBloqueio(agCache.bloqueios.find(b => b.id === bk.dataset.bloq));
        const col = e.target.closest(".tl-col");
        if (col) {
            const y = e.clientY - col.getBoundingClientRect().top;
            const min = Number(col.dataset.ini) + Math.floor(y / PX / 15) * 15;
            formNovo({ barbeiroId: col.dataset.barb, data: st.dia, hora: A.hm(min) });
        }
    });

    $("#btnNovo").addEventListener("click", () => formNovo({ data: st.dia }));
    $("#fab").addEventListener("click", () => formNovo({ data: st.dia }));
    $("#btnBloq").addEventListener("click", () => formBloqueio({ data: st.dia }));
    $("#btnBloqM").addEventListener("click", () => formBloqueio({ data: st.dia, barbeiroId: st.barb !== "todos" ? st.barb : undefined }));

    // ---------- detalhe da reserva ----------
    function detalhe(r) {
        if (!r) return;
        const quando = `${cap(A.fmtDataLonga(r.data))}, ${r.hora}–${fimDe(r)}`;
        const acoes = r.status === "confirmado"
            ? `<button type="button" class="btn solid" data-st="concluido">Concluído</button>
               <button type="button" class="btn ghost" data-st="faltou">Faltou</button>
               <button type="button" class="btn ghost danger" data-st="cancelado">Cancelar</button>`
            : `<button type="button" class="btn ghost" data-st="confirmado">${r.status === "cancelado" ? "Reativar reserva" : "Desfazer (voltar para confirmado)"}</button>`;
        abrirSheet(r.nome, `
            <p class="pill st-${r.status}">${STATUS[r.status]}</p>
            <dl class="dl">
                <div><dt>Serviço</dt><dd>${esc(r.servicoNome)} · ${A.fmtDur(r.duracao)}</dd></div>
                <div><dt>Quando</dt><dd>${quando}</dd></div>
                <div><dt>Barbeiro</dt><dd>${esc(r.barbeiroNome)}</dd></div>
                <div><dt>Valor</dt><dd>${A.fmtMoeda(r.valor)}</dd></div>
                <div><dt>WhatsApp</dt><dd><a href="${wa(r.whatsapp)}" target="_blank" rel="noopener">${fmtTel(r.whatsapp)}</a></dd></div>
                <div><dt>Código</dt><dd class="mono">${r.codigo} · ${r.origem === "painel" ? "feita no painel" : "feita no site"}</dd></div>
            </dl>
            <div class="acts" id="acts">${acoes}</div>
            <div class="confirm-inline" id="confCanc" hidden>
                <p>Cancelar o horário de ${esc(primeiro(r.nome))}? O horário fica livre no site.</p>
                <div class="row2"><button type="button" class="btn ghost" id="ccNao">Manter</button><button type="button" class="btn solid danger" id="ccSim">Cancelar reserva</button></div>
            </div>
            <a class="btn ghost wide wa-btn" target="_blank" rel="noopener"
               href="${wa(r.whatsapp, `Olá, ${primeiro(r.nome)}! Aqui é da Navalha Barbearia, sobre o seu horário de ${A.fmtDataLonga(r.data)} às ${r.hora}.`)}">Mensagem no WhatsApp</a>
            <p class="err" id="detErr" role="alert"></p>`,
        el => {
            el.querySelector("#acts").addEventListener("click", async e => {
                const b = e.target.closest("[data-st]"); if (!b) return;
                if (b.dataset.st === "cancelado") { el.querySelector("#confCanc").hidden = false; return; }
                await mudarStatus(r, b.dataset.st);
            });
            el.querySelector("#ccNao").onclick = () => { el.querySelector("#confCanc").hidden = true; };
            el.querySelector("#ccSim").onclick = () => mudarStatus(r, "cancelado");
        });
    }

    async function mudarStatus(r, status) {
        try {
            await P.status(r, status);
            fecharSheet();
            toast({ concluido: "Atendimento concluído.", faltou: "Marcado como falta.", cancelado: "Reserva cancelada.", confirmado: "Reserva confirmada." }[status]);
            renderAgenda();
        } catch (err) {
            console.error(err);
            $("#detErr").textContent = err.message === "ocupado" ? "Esse horário já foi ocupado por outra reserva." : "Não foi possível salvar. Tente de novo.";
        }
    }

    // ---------- novo agendamento (encaixe) ----------
    const opcoesHora = sel => {
        let h = "";
        for (let m = 6 * 60; m <= 23 * 60; m += 15) h += `<option ${A.hm(m) === sel ? "selected" : ""}>${A.hm(m)}</option>`;
        return h;
    };

    async function formNovo(pre) {
        if (!st.clientes.length) st.clientes = agruparClientes(await P.todasReservas());
        abrirSheet("Novo agendamento", `
            <form class="form adm-form" id="fNovo" novalidate>
                <label class="lab">Cliente<input type="text" id="nNome" list="dlCli" autocomplete="off" required autofocus placeholder="Nome"></label>
                <datalist id="dlCli">${st.clientes.slice(0, 400).map(c => `<option value="${esc(c.nome)}">${fmtTel(c.whatsapp)}</option>`).join("")}</datalist>
                <label class="lab">WhatsApp<input type="tel" id="nWa" inputmode="numeric" placeholder="(34) 99999-9999" required></label>
                <label class="lab">Serviço<select id="nServ">${C.servicos.map(s => `<option value="${s.id}">${esc(s.nome)} · ${A.fmtDur(s.duracao)} · ${A.fmtMoeda(s.preco)}</option>`).join("")}</select></label>
                <label class="lab">Barbeiro<select id="nBarb">${(ehBarbeiro() ? C.barbeiros.filter(b => b.id === st.eu.barbeiroId) : C.barbeiros).map(b => `<option value="${b.id}" ${b.id === pre.barbeiroId ? "selected" : ""}>${esc(b.nome)}</option>`).join("")}</select></label>
                <div class="row2">
                    <label class="lab">Data<input type="date" id="nData" value="${pre.data}" required></label>
                    <label class="lab">Horário<select id="nHora">${opcoesHora(pre.hora || "09:00")}</select></label>
                </div>
                <label class="check"><input type="checkbox" id="nAvisar" checked> Enviar confirmação no WhatsApp</label>
                <p class="warn" id="nAviso"></p>
                <p class="err" id="nErr" role="alert"></p>
                <button class="btn solid wide" type="submit">Agendar</button>
            </form>`,
        el => {
            const nome = el.querySelector("#nNome"), tel = el.querySelector("#nWa");
            nome.addEventListener("change", () => {
                const c = st.clientes.find(x => x.nome.toLowerCase() === nome.value.trim().toLowerCase());
                if (c && !tel.value) tel.value = fmtTel(c.whatsapp);
            });
            tel.addEventListener("input", () => { tel.value = mascara(tel.value); });
            const avisar = () => {
                const d = el.querySelector("#nData").value, h = el.querySelector("#nHora").value;
                const s = A.servico(el.querySelector("#nServ").value);
                const exp = d && A.expedienteDe(d);
                el.querySelector("#nAviso").textContent = !d ? "" : !exp ? "Atenção: a casa está fechada neste dia."
                    : (A.paraMin(h) < A.paraMin(exp.abre) || A.paraMin(h) + s.duracao > A.paraMin(exp.fecha)) ? "Atenção: fora do horário de funcionamento." : "";
            };
            el.querySelectorAll("select, input[type=date]").forEach(x => x.addEventListener("change", avisar));
            avisar();
            el.querySelector("#fNovo").addEventListener("submit", async e => {
                e.preventDefault();
                const dig = tel.value.replace(/\D/g, "");
                const err = el.querySelector("#nErr");
                if (nome.value.trim().length < 2 || !/^\d{10,11}$/.test(dig)) { err.textContent = "Informe o nome e um WhatsApp com DDD."; return; }
                const d = {
                    nome: nome.value.trim().replace(/\s+/g, " "), whatsapp: "55" + dig,
                    servicoId: el.querySelector("#nServ").value, barbeiroId: el.querySelector("#nBarb").value,
                    data: el.querySelector("#nData").value, hora: el.querySelector("#nHora").value,
                    avisar: el.querySelector("#nAvisar").checked
                };
                const btn = e.submitter; btn.disabled = true;
                try {
                    await P.criar(d);
                    st.clientes = [];
                    fecharSheet(); toast("Agendamento criado.");
                    st.dia = d.data; renderAgenda();
                } catch (x) {
                    console.error(x);
                    err.textContent = x.message === "ocupado" ? "Esse barbeiro já tem atendimento nesse horário." : "Não foi possível salvar. Tente de novo.";
                    btn.disabled = false;
                }
            });
        });
    }

    const mascara = v => {
        v = v.replace(/\D/g, "").slice(0, 11);
        return v.length <= 2 ? (v ? `(${v}` : "") : v.length <= 6 ? `(${v.slice(0, 2)}) ${v.slice(2)}`
            : v.length <= 10 ? `(${v.slice(0, 2)}) ${v.slice(2, 6)}-${v.slice(6)}` : `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
    };

    // ---------- bloqueios ----------
    function formBloqueio(pre) {
        abrirSheet("Bloquear horário", `
            <form class="form adm-form" id="fBloq" novalidate>
                <label class="lab">Barbeiro<select id="bBarb">${ehBarbeiro() ? "" : `<option value="todos">Todos os barbeiros</option>`}${(ehBarbeiro() ? C.barbeiros.filter(b => b.id === st.eu.barbeiroId) : C.barbeiros).map(b => `<option value="${b.id}" ${b.id === st.barb ? "selected" : ""}>${esc(b.nome)}</option>`).join("")}</select></label>
                <label class="lab">Data<input type="date" id="bData" value="${pre.data}" required></label>
                <label class="check"><input type="checkbox" id="bDia"> Dia inteiro</label>
                <div class="row2" id="bHoras">
                    <label class="lab">De<select id="bIni">${opcoesHora("12:00")}</select></label>
                    <label class="lab">Até<select id="bFim">${opcoesHora("13:00")}</select></label>
                </div>
                <div class="chips-sel" id="bMot">
                    ${["Almoço", "Folga", "Compromisso", "Curso"].map((m, i) => `<button type="button" aria-pressed="${i === 0}">${m}</button>`).join("")}
                </div>
                <p class="hint">Horários bloqueados não aparecem para reserva no site.</p>
                <p class="err" id="bErr" role="alert"></p>
                <button class="btn solid wide" type="submit">Bloquear</button>
            </form>`,
        el => {
            el.querySelector("#bDia").addEventListener("change", e => { el.querySelector("#bHoras").hidden = e.target.checked; });
            el.querySelector("#bMot").addEventListener("click", e => {
                const b = e.target.closest("button"); if (!b) return;
                el.querySelectorAll("#bMot button").forEach(x => x.setAttribute("aria-pressed", x === b));
            });
            el.querySelector("#fBloq").addEventListener("submit", async e => {
                e.preventDefault();
                const data = el.querySelector("#bData").value;
                let ini = el.querySelector("#bIni").value, fim = el.querySelector("#bFim").value;
                if (el.querySelector("#bDia").checked) { ini = "06:00"; fim = "23:45"; }
                if (!data || A.paraMin(fim) <= A.paraMin(ini)) { el.querySelector("#bErr").textContent = "Confira a data e os horários."; return; }
                const motivo = el.querySelector("#bMot [aria-pressed=true]").textContent;
                const alvo = el.querySelector("#bBarb").value;
                const ids = alvo === "todos" ? C.barbeiros.map(b => b.id) : [alvo];
                try {
                    for (const id of ids) await P.bloquear({ barbeiroId: id, data, inicio: ini, fim, motivo });
                    fecharSheet(); toast("Horário bloqueado.");
                    st.dia = data; renderAgenda();
                } catch (x) { console.error(x); el.querySelector("#bErr").textContent = "Não foi possível salvar. Tente de novo."; }
            });
        });
    }

    function detalheBloqueio(b) {
        if (!b) return;
        abrirSheet(b.motivo || "Bloqueio", `
            <dl class="dl">
                <div><dt>Barbeiro</dt><dd>${esc(A.barbeiro(b.barbeiroId)?.nome || "")}</dd></div>
                <div><dt>Quando</dt><dd>${cap(A.fmtDataLonga(b.data))}, ${b.inicio}–${b.fim}</dd></div>
            </dl>
            <button type="button" class="btn ghost wide danger" id="rmBloq">Remover bloqueio</button>`,
        el => el.querySelector("#rmBloq").addEventListener("click", async () => {
            await P.desbloquear(b.id); fecharSheet(); toast("Bloqueio removido."); renderAgenda();
        }));
    }

    // ============================================================
    // RESUMO
    // ============================================================
    function intervalo(p) {
        const h = hoje(), d = A.dataDe(h);
        if (p === "hoje") return [h, h, "Hoje"];
        if (p === "7") return [A.somaDias(h, -6), h, "Últimos 7 dias"];
        const mes = p === "mesAnt" ? new Date(d.getFullYear(), d.getMonth() - 1, 1) : new Date(d.getFullYear(), d.getMonth(), 1);
        const fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
        return [A.isoData(mes), A.isoData(fim), cap(mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }))];
    }

    async function renderResumo() {
        const [ini, fim, rotulo] = intervalo(st.periodo);
        $("#rsTitulo").textContent = rotulo;
        $$("#periodo button").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === st.periodo));
        const lista = await P.reservas(ini, fim);

        const feitos = lista.filter(realizado);
        const agendados = lista.filter(r => r.status === "confirmado" && !realizado(r));
        const faltas = lista.filter(r => r.status === "faltou");
        const canc = lista.filter(r => r.status === "cancelado");
        const soma = l => l.reduce((s, r) => s + r.valor, 0);
        const fat = soma(feitos);
        const pctFalta = feitos.length + faltas.length ? Math.round(faltas.length / (feitos.length + faltas.length) * 100) : 0;
        const site = lista.filter(r => r.status !== "cancelado");
        const pctSite = site.length ? Math.round(site.filter(r => r.origem !== "painel").length / site.length * 100) : 0;

        $("#kpis").innerHTML = [
            ["Faturamento", A.fmtMoeda(fat), `${feitos.length} ${feitos.length === 1 ? "atendimento" : "atendimentos"} · ${pctSite}% das reservas pelo site`, "main"],
            ["Agendado", A.fmtMoeda(soma(agendados)), `${agendados.length} por vir`],
            ["Ticket médio", feitos.length ? A.fmtMoeda(fat / feitos.length) : "—", "por atendimento"],
            ["Faltas", `${pctFalta}%`, `${faltas.length} no período`],
            ["Cancelamentos", String(canc.length), "liberaram horário"]
        ].map(([k, v, s, c]) => `<div class="kpi ${c || ""}"><p>${k}</p><b>${v}</b><small>${s}</small></div>`).join("");

        // faturamento por dia
        const dias = diasEntre(ini, fim) + 1;
        const porDia = Array.from({ length: dias }, (_, i) => {
            const iso = A.somaDias(ini, i);
            return { iso, feito: soma(feitos.filter(r => r.data === iso)), prev: soma(agendados.filter(r => r.data === iso)) };
        });
        const max = Math.max(1, ...porDia.map(d => d.feito + d.prev));
        const passo = dias > 20 ? 5 : dias > 7 ? 2 : 1;
        $("#graf").setAttribute("aria-label", `Faturamento por dia: total ${A.fmtMoeda(fat)}`);
        $("#graf").innerHTML = `<div class="cols">${porDia.map((d, i) => {
            const dt = A.dataDe(d.iso);
            return `<div class="col" title="${dataCurta(d.iso)}: ${A.fmtMoeda(d.feito)}${d.prev ? ` + ${A.fmtMoeda(d.prev)} agendado` : ""}">
                <div class="stack"><i class="prev" style="height:${d.prev / max * 100}%"></i><i class="done" style="height:${d.feito / max * 100}%"></i></div>
                <span>${(i % passo === 0 || dias <= 7) ? (dias <= 7 ? dataCurta(d.iso).split(",")[0] + " " + dt.getDate() : dt.getDate()) : ""}</span>
            </div>`;
        }).join("")}</div>
        <p class="legend"><span><i class="done"></i>Realizado</span><span><i class="prev"></i>Agendado</span><span class="max">Pico ${A.fmtMoeda(max)}</span></p>`;

        const barras = (grupos) => {
            const m = Math.max(1, ...grupos.map(g => g.v));
            return grupos.sort((a, b) => b.v - a.v).map(g => `
                <div class="bar-row"><span class="bar-l">${esc(g.k)}</span><span class="bar-v">${A.fmtMoeda(g.v)} <small>· ${g.n}</small></span>
                <span class="bar-t"><i style="width:${g.v / m * 100}%"></i></span></div>`).join("") || `<p class="hint">Sem atendimentos no período.</p>`;
        };
        const agrupar = (campo, nome) => Object.values(feitos.reduce((o, r) => {
            const k = r[campo]; o[k] = o[k] || { k: nome(r), v: 0, n: 0 }; o[k].v += r.valor; o[k].n++; return o;
        }, {}));
        $("#porBarb").innerHTML = barras(agrupar("barbeiroId", r => r.barbeiroNome));
        renderComissoes(feitos);
        $("#porServ").innerHTML = barras(agrupar("servicoId", r => r.servicoNome));
    }
    // % de comissão: o congelado na reserva; se não houver, a regra atual do barbeiro
    const pctDe = r => r.comissaoPct ?? A.oferta(r.barbeiroId, r.servicoId)?.comissao ?? A.barbeiro(r.barbeiroId)?.comissao ?? 50;

    function renderComissoes(feitos) {
        const grupos = {};
        for (const r of feitos) {
            const g = grupos[r.barbeiroId] = grupos[r.barbeiroId] || { id: r.barbeiroId, nome: r.barbeiroNome, n: 0, fat: 0, com: 0 };
            g.n++; g.fat += r.valor; g.com += r.valor * pctDe(r) / 100;
        }
        const lista = Object.values(grupos).sort((a, b) => b.com - a.com);
        const totFat = lista.reduce((s, g) => s + g.fat, 0), totCom = lista.reduce((s, g) => s + g.com, 0);
        if (ehBarbeiro()) {
            const g = lista[0] || { n: 0, fat: 0, com: 0 };
            $("#comTit").textContent = "Sua comissão";
            $("#comissoes").innerHTML = `<div class="com-eu"><b>${A.fmtMoeda(g.com)}</b>
                <span>${g.n} ${g.n === 1 ? "atendimento" : "atendimentos"} · ${A.fmtMoeda(g.fat)} faturados${g.fat ? ` · ${Math.round(g.com / g.fat * 100)}% em média` : ""}</span></div>`;
            return;
        }
        $("#comTit").textContent = "Comissões";
        $("#comissoes").innerHTML = lista.length ? `
            <div class="com-row com-h"><span>Barbeiro</span><span>Faturado</span><span>Comissão</span></div>
            ${lista.map(g => `<div class="com-row"><span><b>${esc(g.nome)}</b><small>${g.n} ${g.n === 1 ? "atendimento" : "atendimentos"} · ${Math.round(g.com / g.fat * 100)}%</small></span>
                <span>${A.fmtMoeda(g.fat)}</span><span class="com-v">${A.fmtMoeda(g.com)}</span></div>`).join("")}
            <div class="com-row com-t"><span>Total</span><span>${A.fmtMoeda(totFat)}</span><span class="com-v">${A.fmtMoeda(totCom)}</span></div>
            <p class="com-casa">Fica na casa: <b>${A.fmtMoeda(totFat - totCom)}</b></p>`
            : `<p class="hint">Sem atendimentos realizados no período.</p>`;
    }

    $("#periodo").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (b) { st.periodo = b.dataset.p; renderResumo(); } });

    // ============================================================
    // CLIENTES
    // ============================================================
    function agruparClientes(lista) {
        const h = hoje(), mapa = {};
        lista.forEach(r => {
            const c = mapa[r.whatsapp] = mapa[r.whatsapp] || { whatsapp: r.whatsapp, nome: r.nome, visitas: 0, total: 0, faltas: 0, ultima: null, proxima: null, hist: [], recente: "" };
            if (r.data >= c.recente) { c.recente = r.data; c.nome = r.nome; }
            c.hist.push(r);
            if (realizado(r)) { c.visitas++; c.total += r.valor; if (!c.ultima || r.data > c.ultima) c.ultima = r.data; }
            if (r.status === "faltou") c.faltas++;
            if (r.status === "confirmado" && !realizado(r) && (!c.proxima || r.data + r.hora < c.proxima.data + c.proxima.hora)) c.proxima = r;
        });
        return Object.values(mapa).map(c => ({ ...c, dias: c.ultima ? diasEntre(c.ultima, h) : null,
            hist: c.hist.sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora)) }));
    }

    async function renderClientes() {
        st.clientes = agruparClientes(await P.todasReservas());
        listarClientes();
    }

    function listarClientes() {
        const q = st.busca.toLowerCase().replace(/[()\s-]/g, "");
        const f = st.filtroCli;
        let l = st.clientes.filter(c =>
            (!q || c.nome.toLowerCase().replace(/\s/g, "").includes(q) || c.whatsapp.includes(q)) &&
            (f === "todos" || (f === "sumidos" && c.dias >= 30 && !c.proxima) || (f === "frequentes" && c.visitas >= 4) || (f === "novos" && c.visitas <= 1)));
        l.sort(f === "sumidos" ? (a, b) => b.dias - a.dias : f === "frequentes" ? (a, b) => b.visitas - a.visitas
            : (a, b) => (b.proxima ? 1 : 0) - (a.proxima ? 1 : 0) || String(b.ultima || "").localeCompare(String(a.ultima || "")));
        $("#clTitulo").textContent = `${st.clientes.length} ${st.clientes.length === 1 ? "cliente" : "clientes"}`;
        $("#clHint").textContent = f === "sumidos" ? "Clientes sem visita há mais de 30 dias e sem horário marcado. Um convite no WhatsApp costuma trazer de volta." : "";
        $("#listaCli").innerHTML = l.slice(0, 300).map(c => `
            <li><button type="button" data-wa="${c.whatsapp}">
                <span class="av">${iniciais(c.nome)}</span>
                <span class="cl-main"><b>${esc(c.nome)}</b>
                    <small>${c.proxima ? `<em>Próximo: ${dataCurta(c.proxima.data)} ${c.proxima.hora}</em>` : c.ultima ? `Última visita há ${c.dias} ${c.dias === 1 ? "dia" : "dias"}` : "Ainda não veio"} · ${c.visitas} ${c.visitas === 1 ? "visita" : "visitas"}</small>
                </span>
                <span class="cl-v">${A.fmtMoeda(c.total)}</span>
            </button></li>`).join("") || `<li class="empty-li">Nenhum cliente encontrado.</li>`;
    }

    $("#busca").addEventListener("input", e => { st.busca = e.target.value; listarClientes(); });
    $("#filtroCli").addEventListener("click", e => {
        const b = e.target.closest("[data-f]"); if (!b) return;
        st.filtroCli = b.dataset.f;
        $$("#filtroCli button").forEach(x => x.setAttribute("aria-pressed", x === b));
        listarClientes();
    });
    $("#listaCli").addEventListener("click", e => {
        const b = e.target.closest("[data-wa]"); if (!b) return;
        const c = st.clientes.find(x => x.whatsapp === b.dataset.wa);
        const site = location.href.replace(/admin\.html.*$/, "index.html#reservar");
        const sumido = c.dias >= 30 && !c.proxima;
        abrirSheet(c.nome, `
            <div class="cl-kpis">
                <div><b>${c.visitas}</b><small>visitas</small></div>
                <div><b>${A.fmtMoeda(c.total)}</b><small>total</small></div>
                <div><b>${c.visitas ? A.fmtMoeda(c.total / c.visitas) : "—"}</b><small>ticket</small></div>
                <div><b>${c.faltas}</b><small>faltas</small></div>
            </div>
            <p class="cl-tel"><a href="${wa(c.whatsapp)}" target="_blank" rel="noopener">${fmtTel(c.whatsapp)}</a></p>
            ${sumido ? `<a class="btn solid wide" target="_blank" rel="noopener" href="${wa(c.whatsapp, `Olá, ${primeiro(c.nome)}! Aqui é da Navalha Barbearia. Faz um tempo desde a sua última visita: que tal reservar o próximo horário? ${site}`)}">Convidar de volta no WhatsApp</a>`
                : `<a class="btn ghost wide" target="_blank" rel="noopener" href="${wa(c.whatsapp, `Olá, ${primeiro(c.nome)}! Aqui é da Navalha Barbearia.`)}">Mensagem no WhatsApp</a>`}
            <h3 class="sub">Histórico</h3>
            <ul class="hist">${c.hist.map(r => `
                <li><span><b>${dataCurta(r.data)} · ${r.hora}</b><small>${esc(r.servicoNome)} · ${esc(r.barbeiroNome)}</small></span>
                <span class="hist-r"><em class="pill sm st-${realizado(r) ? "concluido" : r.status}">${realizado(r) ? "Atendido" : STATUS[r.status]}</em>${A.fmtMoeda(r.valor)}</span></li>`).join("")}
            </ul>`);
    });

    // ============================================================
    // AJUSTES
    // ============================================================
    const DUR = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180];
    const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
    const toggle = (campo, on, rot) => `<label class="sw"><input type="checkbox" data-k="${campo}" ${on ? "checked" : ""}><i></i>${rot}</label>`;

    function renderAjustes() {
        if (!st.sujo) st.rascunho = JSON.parse(JSON.stringify(st.cat));
        const c = st.rascunho;
        $("#cfgServ").innerHTML = c.servicos.map((s, i) => `
            <div class="cfg ${s.ativo === false ? "off" : ""}" data-tipo="servicos" data-i="${i}">
                <div class="cfg-grid">
                    <label class="lab span2">Nome<input data-k="nome" value="${esc(s.nome)}"></label>
                    <label class="lab">Preço (R$)<input data-k="preco" type="number" min="0" step="1" inputmode="decimal" value="${s.preco}"></label>
                    <label class="lab">Duração<select data-k="duracao">${DUR.concat(DUR.includes(s.duracao) ? [] : [s.duracao]).map(d => `<option value="${d}" ${d === s.duracao ? "selected" : ""}>${A.fmtDur(d)}</option>`).join("")}</select></label>
                    <label class="lab span4">Descrição<input data-k="desc" value="${esc(s.desc || "")}" placeholder="Aparece no site"></label>
                </div>
                <div class="cfg-sw">${toggle("destaque", s.destaque, "Destaque")}${toggle("ativo", s.ativo !== false, "No site")}</div>
            </div>`).join("");

        $("#cfgBarb").innerHTML = c.barbeiros.map((b, i) => {
            const com = b.comissao ?? 50;
            const nServ = c.servicos.filter(sv => sv.ativo !== false && (b.servicos?.[sv.id]?.faz !== false)).length;
            const nAtivos = c.servicos.filter(sv => sv.ativo !== false).length;
            const diasTrab = b.horarioProprio ? [1, 2, 3, 4, 5, 6, 0].filter(d => b.horario?.[d]).map(d => DIAS[d].slice(0, 3)).join(", ") || "nenhum dia" : "segue a casa";
            return `
            <div class="cfg cfg-barb ${b.ativo === false ? "off" : ""}" data-tipo="barbeiros" data-i="${i}">
                <div class="cfg-grid">
                    <label class="lab span2">Nome<input data-k="nome" value="${esc(b.nome)}"></label>
                    <label class="lab">Função<input data-k="papel" value="${esc(b.papel || "")}" placeholder="Barbeiro"></label>
                    <label class="lab">Comissão (%)<input data-k="comissao" type="number" min="0" max="100" step="1" inputmode="numeric" value="${com}"></label>
                    <label class="lab span4">Foto (caminho do arquivo)<input data-k="foto" value="${esc(b.foto || "")}" placeholder="assets/nome.jpg"></label>
                </div>
                <div class="cfg-sw">${toggle("ativo", b.ativo !== false, "Atendendo")}</div>

                <details class="cfg-sub" data-sub="h-${b.id}" ${st.abertos.has("h-" + b.id) ? "open" : ""}>
                    <summary><span>Horário</span><small>${esc(diasTrab)}</small></summary>
                    <div class="cfg-sub-in">
                        ${toggle("horarioProprio", !!b.horarioProprio, "Horário próprio")}
                        ${b.horarioProprio ? `<div class="bh">${[1, 2, 3, 4, 5, 6, 0].map(d => {
                            const h = b.horario?.[d];
                            return `<div class="bh-row ${h ? "" : "folga"}" data-hd="${d}">
                                <label class="sw"><input type="checkbox" data-hk="on" ${h ? "checked" : ""}><i></i>${DIAS[d].slice(0, 3)}</label>
                                ${h ? `<span class="bh-t"><select data-hk="abre" aria-label="Entrada">${opcoesHora(h.abre)}</select><span>às</span><select data-hk="fecha" aria-label="Saída">${opcoesHora(h.fecha)}</select></span>
                                <span class="bh-p"><span>Pausa</span><select data-hk="pausaIni" aria-label="Início da pausa"><option value="">Sem pausa</option>${opcoesHora(h.pausaIni || "")}</select>
                                    ${h.pausaIni ? `<span>às</span><select data-hk="pausaFim" aria-label="Fim da pausa">${opcoesHora(h.pausaFim)}</select>` : ""}</span>`
                                : `<em>Folga</em>`}
                            </div>`;
                        }).join("")}</div>` : `<p class="hint">Atende em todo o horário de funcionamento da casa.</p>`}
                    </div>
                </details>

                <details class="cfg-sub" data-sub="s-${b.id}" ${st.abertos.has("s-" + b.id) ? "open" : ""}>
                    <summary><span>Serviços, preços e comissão</span><small>${nServ} de ${nAtivos}</small></summary>
                    <div class="cfg-sub-in">
                        <p class="hint">Em branco = padrão do serviço (preço e duração) e do barbeiro (comissão).</p>
                        <div class="bs">${c.servicos.filter(sv => sv.ativo !== false).map(sv => {
                            const x = b.servicos?.[sv.id] || {}, faz = x.faz !== false;
                            return `<div class="bs-row ${faz ? "" : "folga"}" data-sv="${sv.id}">
                                <label class="sw"><input type="checkbox" data-sk="faz" ${faz ? "checked" : ""}><i></i>${esc(sv.nome)}</label>
                                ${faz ? `<span class="bs-f">
                                    <label>R$<input data-sk="preco" type="number" min="0" step="1" inputmode="decimal" value="${x.preco ?? ""}" placeholder="${sv.preco}" aria-label="Preço de ${esc(sv.nome)}"></label>
                                    <label><select data-sk="duracao" aria-label="Duração de ${esc(sv.nome)}"><option value="">${A.fmtDur(sv.duracao)}</option>${DUR.filter(d => d !== sv.duracao).map(d => `<option value="${d}" ${x.duracao === d ? "selected" : ""}>${A.fmtDur(d)}</option>`).join("")}</select></label>
                                    <label><input data-sk="comissao" type="number" min="0" max="100" step="1" inputmode="numeric" value="${x.comissao ?? ""}" placeholder="${com}" aria-label="Comissão de ${esc(sv.nome)}">%</label>
                                </span>` : `<em>Não faz</em>`}
                            </div>`;
                        }).join("")}</div>
                    </div>
                </details>
            </div>`;
        }).join("");

        $("#cfgExp").innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => {
            const e = c.expediente[d];
            return `<div class="hrow ${e ? "" : "off"}" data-dia="${d}">
                <label class="sw"><input type="checkbox" data-k="aberto" ${e ? "checked" : ""}><i></i>${DIAS[d]}</label>
                <span class="hrow-t">${e ? `<select data-k="abre">${opcoesHora(e.abre)}</select><span>às</span><select data-k="fecha">${opcoesHora(e.fecha)}</select>` : `<em>Fechado</em>`}</span>
            </div>`;
        }).join("");

        const esp = Object.entries(c.diasEspeciais).sort(([a], [b]) => a.localeCompare(b));
        $("#cfgEsp").innerHTML = esp.map(([data, v]) => `
            <div class="erow" data-data="${data}">
                <input type="date" data-k="data" value="${data}" aria-label="Data">
                <select data-k="modo" aria-label="Tipo"><option value="fechado" ${!v ? "selected" : ""}>Fechado</option><option value="especial" ${v ? "selected" : ""}>Horário especial</option></select>
                ${v ? `<select data-k="abre">${opcoesHora(v.abre)}</select><select data-k="fecha">${opcoesHora(v.fecha)}</select>` : ""}
                <button type="button" class="icon-btn" data-rm aria-label="Remover data"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
            </div>`).join("") || `<p class="hint">Nenhuma data cadastrada.</p>`;
    }

    function sujar() { st.sujo = true; $("#saveBar").hidden = false; }

    $(".page[data-page=ajustes]").addEventListener("toggle", e => {
        const d = e.target.closest && e.target.closest("details[data-sub]"); if (!d) return;
        d.open ? st.abertos.add(d.dataset.sub) : st.abertos.delete(d.dataset.sub);
    }, true);
    $(".page[data-page=ajustes]").addEventListener("input", e => editar(e, false));
    $(".page[data-page=ajustes]").addEventListener("change", e => editar(e, true));
    function editar(e, mudanca) {
        const el = e.target, c = st.rascunho;
        // horário próprio do barbeiro
        if (el.dataset.hk) {
            if (!mudanca) return;
            const b = c.barbeiros[el.closest(".cfg").dataset.i], d = el.closest("[data-hd]").dataset.hd, hk = el.dataset.hk;
            b.horario = b.horario || {};
            if (hk === "on") b.horario[d] = el.checked ? { ...(c.expediente[d] || { abre: "09:00", fecha: "20:00" }) } : null;
            else if (hk === "pausaIni") {
                if (!el.value) { delete b.horario[d].pausaIni; delete b.horario[d].pausaFim; }
                else { b.horario[d].pausaIni = el.value; if (!b.horario[d].pausaFim || b.horario[d].pausaFim <= el.value) b.horario[d].pausaFim = A.hm(A.paraMin(el.value) + 60); }
            } else b.horario[d][hk] = el.value;
            sujar(); return renderAjustes();
        }
        // serviços do barbeiro
        if (el.dataset.sk) {
            const b = c.barbeiros[el.closest(".cfg").dataset.i], sid = el.closest("[data-sv]").dataset.sv, sk = el.dataset.sk;
            b.servicos = b.servicos || {};
            const x = b.servicos[sid] = b.servicos[sid] || {};
            if (sk === "faz") { if (!mudanca) return; x.faz = el.checked; sujar(); return renderAjustes(); }
            x[sk] = el.value === "" ? null : Number(el.value);
            return sujar();
        }
        const k = el.dataset.k; if (!k) return;
        const item = el.closest(".cfg");
        if (item) {
            const obj = c[item.dataset.tipo][item.dataset.i];
            obj[k] = el.type === "checkbox" ? el.checked : (k === "preco" || k === "duracao" || k === "comissao") ? Number(el.value) : el.value;
            if (k === "ativo") item.classList.toggle("off", !el.checked);
            if (k === "horarioProprio") {
                // ao ligar, começa com o horário da casa
                if (el.checked && !obj.horario) obj.horario = JSON.parse(JSON.stringify(c.expediente));
                st.abertos.add("h-" + obj.id);
                sujar(); return renderAjustes();
            }
            return sujar();
        }
        if (!mudanca) return;
        const hrow = el.closest(".hrow");
        if (hrow) {
            const d = hrow.dataset.dia;
            if (k === "aberto") c.expediente[d] = el.checked ? { abre: "09:00", fecha: "20:00" } : null;
            else c.expediente[d][k] = el.value;
            sujar(); return renderAjustes();
        }
        const erow = el.closest(".erow");
        if (erow) {
            const data = erow.dataset.data, v = c.diasEspeciais[data];
            if (k === "data") { delete c.diasEspeciais[data]; c.diasEspeciais[el.value] = v; }
            else if (k === "modo") c.diasEspeciais[data] = el.value === "fechado" ? null : { abre: "09:00", fecha: "14:00" };
            else c.diasEspeciais[data][k] = el.value;
            sujar(); renderAjustes();
        }
    }
    $("#cfgEsp").addEventListener("click", e => {
        const rm = e.target.closest("[data-rm]"); if (!rm) return;
        delete st.rascunho.diasEspeciais[rm.closest(".erow").dataset.data];
        sujar(); renderAjustes();
    });
    $("#addServ").addEventListener("click", () => {
        st.rascunho.servicos.push({ id: "serv-" + Date.now().toString(36), nome: "Novo serviço", duracao: 30, preco: 0, desc: "", destaque: false, ativo: true });
        sujar(); renderAjustes();
        $("#cfgServ .cfg:last-child input").select();
    });
    $("#addBarb").addEventListener("click", () => {
        st.rascunho.barbeiros.push({ id: "barb-" + Date.now().toString(36), nome: "Novo barbeiro", papel: "Barbeiro", foto: "", ativo: true, comissao: 50, horarioProprio: false, horario: null, servicos: {} });
        sujar(); renderAjustes();
        $("#cfgBarb .cfg:last-child input").select();
    });
    $("#addEsp").addEventListener("click", () => {
        let d = A.somaDias(hoje(), 1);
        while (d in st.rascunho.diasEspeciais) d = A.somaDias(d, 1);
        st.rascunho.diasEspeciais[d] = null;
        sujar(); renderAjustes();
    });
    $("#descartar").addEventListener("click", () => { st.sujo = false; $("#saveBar").hidden = true; renderAjustes(); });
    $("#salvar").addEventListener("click", async () => {
        const c = st.rascunho;
        const erro = c.servicos.some(s => !s.nome.trim() || !(s.preco >= 0)) ? "Todo serviço precisa de nome e preço."
            : c.barbeiros.some(b => !b.nome.trim()) ? "Todo barbeiro precisa de nome."
            : Object.values(c.expediente).concat(Object.values(c.diasEspeciais)).some(v => v && A.paraMin(v.fecha) <= A.paraMin(v.abre)) ? "O horário de fechamento precisa ser depois da abertura."
            : !c.servicos.some(s => s.ativo !== false) ? "Deixe pelo menos um serviço no site."
            : !c.barbeiros.some(b => b.ativo !== false) ? "Deixe pelo menos um barbeiro atendendo."
            : c.barbeiros.some(b => !(b.comissao >= 0 && b.comissao <= 100) && b.comissao !== undefined) ? "A comissão precisa ficar entre 0 e 100%."
            : c.barbeiros.some(b => b.horarioProprio && Object.values(b.horario || {}).some(h => h && (h.fecha <= h.abre || (h.pausaIni && (h.pausaFim <= h.pausaIni || h.pausaIni < h.abre || h.pausaFim > h.fecha)))))
                ? "Confira os horários dos barbeiros: a saída vem depois da entrada, e a pausa fica dentro do expediente."
            : c.barbeiros.some(b => Object.values(b.servicos || {}).some(x => x.comissao != null && (x.comissao < 0 || x.comissao > 100))) ? "A comissão precisa ficar entre 0 e 100%." : "";
        if (erro) return toast(erro);
        const b = $("#salvar"); b.disabled = true; b.textContent = "Salvando…";
        try {
            await P.salvarCatalogo(c);
            st.cat = JSON.parse(JSON.stringify(c));
            A.aplicarCatalogo(st.cat);
            st.sujo = false; $("#saveBar").hidden = true;
            toast("Alterações salvas. O site já mostra os novos dados.");
        } catch (x) { console.error(x); toast("Não foi possível salvar. Tente de novo."); }
        finally { b.disabled = false; b.textContent = "Salvar"; }
    });
    addEventListener("beforeunload", e => { if (st.sujo) e.preventDefault(); });

    iniciar();
})();
