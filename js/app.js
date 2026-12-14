// ============================================================
// NAVALHA — fluxo de agendamento (seção #reservar)
// Expõe window.NavalhaBooking para a landing pré-selecionar serviço ou barbeiro.
// ============================================================
(function () {
    const C = window.NAVALHA;
    const A = window.NavalhaAPI;
    const $ = s => document.querySelector(s);

    const TITULOS = { 1: "Escolha o serviço", 2: "Escolha o barbeiro", 3: "Dia e horário", 4: "Seus dados" };
    const st = { passo: 1, servicoId: null, barbeiroId: null, data: null, hora: null, livres: [] };
    let picker = null;
    let naReserva = false;  // a seção de reserva está visível?
    let enviando = false;

    if (A.modo === "demo") $("#demoAviso").hidden = false;

    const gem = `<svg class="chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 8-8 10-8-10 8-8Z"/></svg>`;
    const iniciais = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();

    // preço e duração conforme o barbeiro escolhido (ou a faixa entre a equipe)
    function precoDe(sid, bid) {
        if (bid && bid !== "qualquer") { const o = A.oferta(bid, sid); return { txt: A.fmtMoeda(o.preco), dur: o.duracao }; }
        const f = A.faixaPreco(sid), s = A.servico(sid);
        return { txt: f.min === f.max ? A.fmtMoeda(f.min) : `${A.fmtMoeda(f.min)}–${f.max.toLocaleString("pt-BR")}`, dur: s.duracao, desde: f.min !== f.max };
    }

    function renderListas() { renderServicos(); renderBarbeiros(); }

    function renderServicos() {
        const bid = st.barbeiroId;
        const lista = C.servicos.filter(s => !bid || bid === "qualquer" ? A.barbeirosDo(s.id).length : A.oferta(bid, s.id).faz);
        $("#listServ").innerHTML = lista.map(s => { const p = precoDe(s.id, bid); return `
            <button type="button" role="radio" aria-checked="false" class="opt" data-id="${s.id}">
                <span class="opt-main">
                    <span class="opt-t">${s.nome}${s.destaque ? `<em class="tag">Completo</em>` : ""}</span>
                    ${s.desc ? `<span class="opt-d">${s.desc}</span>` : ""}
                </span>
                <span class="opt-side"><b>${p.txt}</b><small>${A.fmtDur(p.dur)}</small></span>
                ${gem}
            </button>`; }).join("");
        marcar("#listServ", st.servicoId);
    }

    function renderBarbeiros() {
        const sid = st.servicoId;
        const lista = sid ? A.barbeirosDo(sid) : C.barbeiros;
        const varia = sid && new Set(lista.map(b => A.oferta(b.id, sid).preco)).size > 1;
        $("#listBarb").innerHTML = `
            <button type="button" role="radio" aria-checked="false" class="opt any" data-id="qualquer">
                <span class="avatar any-av" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l8 8-8 10-8-10 8-8Z"/><path d="M4 11h16"/></svg></span>
                <span class="opt-main">
                    <span class="opt-t">Qualquer disponível</span>
                    <span class="opt-d">Mais horários livres entre a equipe</span>
                </span>
                ${gem}
            </button>
            <div class="barbers">
            ${lista.map(b => `
                <button type="button" role="radio" aria-checked="false" class="barber" data-id="${b.id}">
                    <span class="avatar" aria-hidden="true">${b.foto ? `<img src="${b.foto}" alt="">` : `<span>${iniciais(b.nome)}</span>`}</span>
                    <span class="barber-n">${b.nome}</span>
                    <span class="barber-p">${varia ? A.fmtMoeda(A.oferta(b.id, sid).preco) : b.papel || ""}</span>
                </button>`).join("")}
            </div>`;
        marcar("#listBarb", st.barbeiroId);
    }

    // ---------- seleção ----------
    function escolherServico(id, auto = true) {
        if (st.servicoId !== id) { st.hora = null; picker = null; }
        st.servicoId = id;
        marcar("#listServ", id);
        // barbeiro já escolhido que não faz este serviço volta para a escolha
        if (st.barbeiroId && st.barbeiroId !== "qualquer" && !A.oferta(st.barbeiroId, id).faz) st.barbeiroId = null;
        renderBarbeiros();
        atualizar();
        if (auto) avancarEm(260);
    }
    function escolherBarbeiro(id, auto = true) {
        if (st.barbeiroId !== id) { st.hora = null; picker = null; }
        st.barbeiroId = id;
        marcar("#listBarb", id);
        renderServicos();
        atualizar();
        if (auto) avancarEm(260);
    }
    $("#listServ").addEventListener("click", e => { const b = e.target.closest(".opt"); if (b) escolherServico(b.dataset.id); });
    $("#listBarb").addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) escolherBarbeiro(b.dataset.id); });

    function marcar(lista, id) {
        document.querySelectorAll(`${lista} [data-id]`).forEach(b => b.setAttribute("aria-checked", b.dataset.id === id));
    }

    function montarPicker() {
        if (picker) return;
        picker = window.NavalhaPicker($("#picker"), {
            data: st.data, hora: st.hora,
            servico: () => st.servicoId,
            barbeiro: () => st.barbeiroId,
            onPick: sel => {
                if (sel) Object.assign(st, { data: sel.data, hora: sel.hora, livres: sel.barbeiros });
                else st.hora = null;
                atualizar();
            }
        });
    }

    // ---------- dados ----------
    const cli = (() => { try { return JSON.parse(localStorage.getItem("navalha_cliente")) || {}; } catch { return {}; } })();
    const $nome = $("#nome"), $whats = $("#whats");
    $nome.value = cli.nome || "";
    $whats.value = cli.whats || "";
    $whats.addEventListener("input", () => {
        const v = $whats.value.replace(/\D/g, "").slice(0, 11);
        $whats.value = v.length <= 2 ? (v ? `(${v}` : "")
            : v.length <= 6 ? `(${v.slice(0, 2)}) ${v.slice(2)}`
            : v.length <= 10 ? `(${v.slice(0, 2)}) ${v.slice(2, 6)}-${v.slice(6)}`
            : `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
        atualizar();
    });
    $nome.addEventListener("input", atualizar);
    $nome.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $whats.focus(); } });
    $("#formDados").addEventListener("submit", e => { e.preventDefault(); proximo(); });
    const dadosOk = () => $nome.value.trim().length >= 2 && /^\d{10,11}$/.test($whats.value.replace(/\D/g, ""));

    // ---------- navegação ----------
    const pronto = p => p === 1 ? !!st.servicoId : p === 2 ? !!st.barbeiroId : p === 3 ? !!st.hora : dadosOk();
    let tAvanco;
    function avancarEm(ms) { clearTimeout(tAvanco); tAvanco = setTimeout(proximo, ms); }

    function irPara(p, rolar = true) {
        clearTimeout(tAvanco);
        $("#flow").classList.toggle("volta", p < st.passo);
        st.passo = p;
        document.querySelectorAll(".step").forEach(s => { s.hidden = Number(s.dataset.step) !== p; });
        $("#stepN").textContent = String(p).padStart(2, "0");
        $("#stepT").textContent = TITULOS[p];
        $("#voltar").hidden = p === 1;
        document.querySelectorAll(".facets li").forEach((li, i) => li.className = i + 1 < p ? "on" : i + 1 === p ? "cur" : "");
        if (p === 3) montarPicker();
        if (p === 4 && !$nome.value) setTimeout(() => $nome.focus({ preventScroll: true }), 300);
        $("#errDados").textContent = "";
        atualizar();
        if (rolar) rolarPara($("#flow"));
    }

    function rolarPara(el) {
        const top = el.getBoundingClientRect().top + scrollY - 76;   // abaixo da barra de navegação
        scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }

    function proximo() {
        if (!pronto(st.passo)) {
            if (st.passo === 4) $("#errDados").textContent = "Informe seu nome e um WhatsApp com DDD.";
            return;
        }
        if (st.passo === 1 && st.barbeiroId) return irPara(3);   // barbeiro já escolhido pela landing
        if (st.passo < 4) irPara(st.passo + 1);
        else confirmar();
    }
    $("#prox").addEventListener("click", proximo);
    $("#voltar").addEventListener("click", () => irPara(st.passo === 3 && !$("#listBarb [aria-checked=true]") ? 1 : st.passo - 1));

    // ---------- chips e barra ----------
    function atualizar() {
        const s = st.servicoId && A.servico(st.servicoId);
        const b = st.barbeiroId && (st.barbeiroId === "qualquer" ? { nome: "Qualquer disponível" } : A.barbeiro(st.barbeiroId));
        const chips = [];
        if (s && st.passo > 1) chips.push([1, s.nome]);
        if (b && st.passo !== 2) chips.push([2, b.nome]);
        if (st.hora && st.passo > 3) chips.push([3, `${A.dataDe(st.data).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")} · ${st.hora}`]);
        $("#chips").innerHTML = chips.map(([p, t]) => `<button type="button" class="chip" data-go="${p}">${t}<span aria-hidden="true">Alterar</span></button>`).join("");

        const ativo = !!s && $("#done").hidden && naReserva;
        $("#bar").hidden = !ativo;
        document.body.classList.toggle("has-bar", ativo);
        if (s) {
            // com "qualquer", o preço final é o do barbeiro sorteado (mostra a faixa até lá)
            const unico = st.barbeiroId === "qualquer" && st.livres && st.livres.length === 1 ? st.livres[0] : st.barbeiroId;
            const p = precoDe(s.id, unico);
            const quando = st.hora ? `${A.dataDe(st.data).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric" }).replace(/\./g, "")} · ${st.hora}` : "";
            $("#barSum").innerHTML = `<b>${p.txt}</b><span>${quando ? `<em>${quando}</em> · ` : ""}${s.nome} · ${A.fmtDur(p.dur)}</span>`;
            const btn = $("#prox");
            if (!enviando) btn.textContent = st.passo === 4 ? "Confirmar reserva" : "Continuar";
            const antes = btn.disabled;
            btn.disabled = enviando || (!pronto(st.passo) && st.passo !== 4);
            // o botão "acorda" quando a escolha do passo fica pronta
            if (antes && !btn.disabled && !enviando && btn.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
                btn.animate([{ transform: "scale(.94)" }, { transform: "scale(1.03)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
        }
    }
    $("#chips").addEventListener("click", e => { const c = e.target.closest("[data-go]"); if (c) irPara(Number(c.dataset.go)); });

    // A barra só aparece enquanto a seção de reserva está na tela
    new IntersectionObserver(([e]) => { naReserva = e.isIntersecting; atualizar(); }, { rootMargin: "-20% 0px -10% 0px" })
        .observe($("#reservar"));

    // ---------- confirmar ----------
    async function confirmar() {
        if (enviando) return;
        enviando = true;
        $("#prox").textContent = "Reservando…";
        atualizar();
        const nome = $nome.value.trim().replace(/\s+/g, " ");
        const whats = $whats.value.replace(/\D/g, "");
        try {
            const r = await A.criar({ servicoId: st.servicoId, barbeiroId: st.barbeiroId, data: st.data, hora: st.hora, nome, whatsapp: "55" + whats });
            localStorage.setItem("navalha_cliente", JSON.stringify({ nome, whats: $whats.value }));
            localStorage.setItem("navalha_ultima", r.codigo);
            enviando = false;
            mostrarConfirmacao(r);
        } catch (err) {
            console.error(err);
            enviando = false;
            if (err.message === "ocupado") {
                st.hora = null; picker = null;
                irPara(3);
                setTimeout(() => {
                    const p = $("#picker .slots");
                    p && p.insertAdjacentHTML("afterbegin", `<p class="err">Esse horário acabou de ser reservado. Escolha outro.</p>`);
                }, 400);
            } else {
                $("#errDados").textContent = "Não foi possível concluir agora. Tente novamente ou fale conosco no WhatsApp.";
            }
        } finally {
            atualizar();
        }
    }

    function mostrarConfirmacao(r) {
        $("#flow").hidden = true;
        const primeiro = r.nome.split(" ")[0];
        $("#dTitulo").textContent = `Até breve, ${primeiro}.`;
        $("#dServ").textContent = r.servicoNome;
        $("#dBarb").textContent = r.barbeiroNome;
        const dl = A.fmtDataLonga(r.data);
        $("#dQuando").textContent = `${dl.charAt(0).toUpperCase() + dl.slice(1)}, às ${r.hora}`;
        $("#dDur").textContent = A.fmtDur(r.duracao);
        $("#dValor").textContent = A.fmtMoeda(r.valor);
        $("#dEnd").textContent = `${C.endereco}, ${C.cidade}`;
        $("#dMaps").href = C.maps;
        $("#dCod").textContent = r.codigo;
        $("#dGerenciar").href = `reserva.html?c=${r.codigo}`;
        $("#calGoogle").href = A.linkGoogle(r);
        const ics = $("#calIcs");
        if (ics.href) URL.revokeObjectURL(ics.href);
        ics.href = URL.createObjectURL(A.arquivoIcs(r));
        ics.download = `navalha-${r.data}.ics`;
        $("#calOpts").hidden = true;
        $("#done").hidden = false;
        atualizar();
        rolarPara($("#done"));
    }

    $("#addCal").addEventListener("click", () => { $("#calOpts").hidden = !$("#calOpts").hidden; });
    $("#novaReserva").addEventListener("click", () => {
        Object.assign(st, { servicoId: null, barbeiroId: null, data: null, hora: null });
        picker = null;
        marcar("#listServ", null); marcar("#listBarb", null);
        $("#done").hidden = true;
        $("#flow").hidden = false;
        irPara(1);
    });

    // ---------- API para a landing ----------
    window.NavalhaBooking = {
        // serviço escolhido no cardápio → já abre no passo do barbeiro (ou no horário, se o barbeiro já foi escolhido)
        servico(id) {
            if (!$("#done").hidden) $("#novaReserva").click();
            escolherServico(id, false);
            irPara(st.barbeiroId ? 3 : 2);
        },
        // "Reservar com fulano" → barbeiro fica escolhido e o cliente só escolhe o serviço
        barbeiro(id) {
            if (!$("#done").hidden) $("#novaReserva").click();
            escolherBarbeiro(id, false);
            irPara(st.servicoId ? 3 : 1);
        },
        abrir() { rolarPara($("#reservar")); }
    };

    A.pronto.then(() => {
        renderListas();
        irPara(1, false);
        document.dispatchEvent(new Event("navalha:pronto"));
    });
})();
