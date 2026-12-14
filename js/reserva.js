// ============================================================
// NAVALHA — minha reserva (ver, remarcar, cancelar)
// Aberta pelo link do lembrete: reserva.html?c=CODIGO
// ============================================================
(function () {
    const C = window.NAVALHA;
    const A = window.NavalhaAPI;
    const $ = s => document.querySelector(s);
    let reserva = null, nova = null;

    $("#wa").href = `https://wa.me/${C.whatsapp}?text=${encodeURIComponent("Olá! Quero falar sobre a minha reserva na Navalha.")}`;
    $("#fEnd").textContent = `${C.endereco}, ${C.cidade}`;

    const codigoUrl = new URLSearchParams(location.search).get("c");
    const codigo = (codigoUrl || localStorage.getItem("navalha_ultima") || "").toUpperCase();
    A.pronto.then(() => (codigo ? abrir(codigo) : mostrarBusca()));

    function mostrarBusca(msg) {
        $("#busca").hidden = false; $("#detalhe").hidden = true;
        $("#errBusca").textContent = msg || "";
    }

    $("#formBusca").addEventListener("submit", e => {
        e.preventDefault();
        const c = $("#codigo").value.trim().toUpperCase();
        if (c.length < 6) return mostrarBusca("Confira o código.");
        abrir(c);
    });

    async function abrir(c) {
        try { reserva = await A.buscar(c); } catch (err) { console.error(err); reserva = null; }
        if (!reserva) return mostrarBusca(codigoUrl ? "Não encontramos essa reserva." : "");
        history.replaceState(null, "", `?c=${reserva.codigo}`);
        render();
    }

    function render() {
        const r = reserva;
        $("#busca").hidden = true; $("#detalhe").hidden = false;
        const ativa = r.status === "confirmado";
        const st = $("#status");
        st.textContent = ativa ? "Confirmada" : "Cancelada";
        st.className = "status " + (ativa ? "ok" : "off");
        $("#titulo").textContent = ativa ? `${r.nome.split(" ")[0]}, seu horário` : "Reserva cancelada";
        const dl = A.fmtDataLonga(r.data);
        $("#rServ").textContent = r.servicoNome;
        $("#rBarb").textContent = r.barbeiroNome;
        $("#rQuando").textContent = `${dl.charAt(0).toUpperCase() + dl.slice(1)}, às ${r.hora}`;
        $("#rDur").textContent = A.fmtDur(r.duracao);
        $("#rValor").textContent = A.fmtMoeda(r.valor);
        $("#rEnd").textContent = `${C.endereco}, ${C.cidade}`;
        $("#rMaps").href = C.maps;
        $("#rCod").textContent = r.codigo;

        const pode = A.podeAlterar(r);
        $("#acoes").hidden = !pode;
        $("#sub").textContent = !ativa ? "Quando quiser, é só reservar de novo."
            : pode ? "Precisa mudar? Remarque ou cancele por aqui."
            : `Faltam menos de ${C.antecedenciaCancelarHoras}h. Para alterar, fale conosco no WhatsApp.`;
        $("#sheet").hidden = true; $("#boxCancelar").hidden = true;
    }

    // ---------- cancelar ----------
    $("#btnCancelar").addEventListener("click", () => { $("#boxCancelar").hidden = false; $("#sheet").hidden = true; });
    $("#nao").addEventListener("click", () => { $("#boxCancelar").hidden = true; });
    $("#sim").addEventListener("click", async () => {
        try { reserva = await A.cancelar(reserva.codigo); render(); }
        catch (err) { erro(err, "#errAcao"); }
    });

    // ---------- remarcar ----------
    $("#btnRemarcar").addEventListener("click", () => {
        $("#boxCancelar").hidden = true;
        $("#sheet").hidden = false;
        nova = null; $("#btnSalvar").disabled = true;
        window.NavalhaPicker($("#picker"), {
            servico: () => reserva.servicoId,
            barbeiro: () => reserva.barbeiroId,
            ignorarCodigo: reserva.codigo,
            onPick: sel => { nova = sel; $("#btnSalvar").disabled = !sel; }
        });
        $("#sheet").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("#btnSalvar").addEventListener("click", async () => {
        if (!nova) return;
        const b = $("#btnSalvar");
        b.disabled = true; b.textContent = "Salvando…";
        try {
            reserva = await A.remarcar(reserva.codigo, { data: nova.data, hora: nova.hora, barbeiroId: reserva.barbeiroId });
            render();
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) { erro(err, "#errRemarcar"); }
        finally { b.textContent = "Confirmar novo horário"; b.disabled = !nova; }
    });

    function erro(err, alvo) {
        console.error(err);
        $(alvo).textContent =
            err.message === "ocupado" ? "Esse horário acabou de ser reservado. Escolha outro." :
            err.message === "prazo" ? `Alterações só até ${C.antecedenciaCancelarHoras}h antes. Fale conosco no WhatsApp.` :
            "Não foi possível concluir agora. Tente novamente.";
    }
})();
