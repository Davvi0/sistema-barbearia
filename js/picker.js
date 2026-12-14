// ============================================================
// NAVALHA — seletor de data e horário (usado no agendamento e na remarcação)
// ============================================================
window.NavalhaPicker = function (el, opts) {
    const A = window.NavalhaAPI;
    const dias = A.diasDaAgenda(opts.barbeiro && opts.barbeiro(), opts.servico && opts.servico());
    let dataSel = opts.data || (dias.find(d => d.aberto) || dias[0]).iso;
    let horaSel = opts.hora || null;
    let pedido = 0;

    const sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    const mesLongo = iso => A.dataDe(iso).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

    el.innerHTML = `
        <div class="month" data-month></div>
        <div class="days" role="radiogroup" aria-label="Dia" data-days>
            ${dias.map(d => {
                const dt = A.dataDe(d.iso);
                return `<button type="button" role="radio" class="day" data-iso="${d.iso}" ${d.aberto ? "" : "disabled"}
                    aria-label="${dt.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}${d.aberto ? "" : ", fechado"}">
                    <small>${sem[dt.getDay()]}</small><b>${dt.getDate()}</b>${d.aberto ? "" : "<em>fechado</em>"}
                </button>`;
            }).join("")}
        </div>
        <div class="slots" data-slots aria-live="polite"></div>`;

    const $days = el.querySelector("[data-days]");
    const $slots = el.querySelector("[data-slots]");
    const $month = el.querySelector("[data-month]");

    $days.addEventListener("click", e => {
        const b = e.target.closest(".day");
        if (!b || b.disabled) return;
        dataSel = b.dataset.iso; horaSel = null;
        opts.onPick(null);
        marcarDia(); carregar();
        $days.scrollTo({ left: b.offsetLeft - ($days.clientWidth - b.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });

    $slots.addEventListener("click", e => {
        const b = e.target.closest(".slot");
        if (b) {
            horaSel = b.dataset.h;
            $slots.querySelectorAll(".slot").forEach(s => s.setAttribute("aria-checked", s === b));
            opts.onPick({ data: dataSel, hora: horaSel, barbeiros: b.dataset.b.split(",") });
            if (navigator.vibrate) { try { navigator.vibrate(6); } catch (err) {} }
        }
        const prox = e.target.closest("[data-next]");
        if (prox) {
            const btn = $days.querySelector(`[data-iso="${prox.dataset.next}"]`);
            btn && btn.click();
            btn && btn.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
        }
    });

    function marcarDia() {
        $days.querySelectorAll(".day").forEach(b => b.setAttribute("aria-checked", b.dataset.iso === dataSel));
        const m = mesLongo(dataSel);
        $month.textContent = m.charAt(0).toUpperCase() + m.slice(1);
    }

    async function carregar() {
        const meu = ++pedido;
        $slots.innerHTML = `<div class="skel">${"<i></i>".repeat(8)}</div>`;
        let livres;
        try {
            livres = await A.disponibilidade(dataSel, opts.servico(), opts.barbeiro(), opts.ignorarCodigo);
        } catch (err) {
            console.error(err);
            if (meu === pedido) $slots.innerHTML = `<p class="empty">Não foi possível carregar os horários. Tente novamente.</p>`;
            return;
        }
        if (meu !== pedido) return;

        if (!livres.length) {
            const prox = dias.find(d => d.aberto && d.iso > dataSel);
            $slots.innerHTML = `<p class="empty">Agenda completa neste dia.</p>
                ${prox ? `<button type="button" class="btn ghost" data-next="${prox.iso}">Ver ${A.fmtDataLonga(prox.iso)}</button>` : ""}`;
            return;
        }

        const grupos = [["Manhã", 0, 720], ["Tarde", 720, 1080], ["Noite", 1080, 1440]];
        $slots.innerHTML = grupos.map(([nome, ini, fim]) => {
            const g = livres.filter(l => { const m = A.paraMin(l.hora); return m >= ini && m < fim; });
            if (!g.length) return "";
            return `<div class="period"><p>${nome} <span>${g.length} ${g.length === 1 ? "horário" : "horários"}</span></p><div class="slot-grid" role="radiogroup" aria-label="${nome}">
                ${g.map(l => `<button type="button" role="radio" class="slot" data-h="${l.hora}" data-b="${l.barbeiros.join(",")}"
                    aria-checked="${l.hora === horaSel}">${l.hora}</button>`).join("")}
            </div></div>`;
        }).join("");

        const sel = livres.find(l => l.hora === horaSel);
        if (sel) opts.onPick({ data: dataSel, hora: horaSel, barbeiros: sel.barbeiros });
        else if (horaSel) { horaSel = null; opts.onPick(null); }
    }

    marcarDia();
    carregar();
    requestAnimationFrame(() => {
        const b = $days.querySelector(`[data-iso="${dataSel}"]`);
        if (b) $days.scrollLeft = b.offsetLeft - 16;
    });

    return { recarregar: carregar };
};
