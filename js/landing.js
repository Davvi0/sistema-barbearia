// ============================================================
// NAVALHA — landing page (tudo fora do fluxo de reserva)
// ============================================================
(function () {
    const C = window.NAVALHA;
    const A = window.NavalhaAPI;
    const $ = s => document.querySelector(s);
    const waLink = txt => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(txt)}`;
    const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---------- links fixos ----------
    $("#wa").href = waLink("Olá! Tenho uma dúvida sobre a Navalha Barbearia.");
    $("#vWa").href = $("#fWa").href = waLink("Olá! Gostaria de falar com a Navalha Barbearia.");
    $("#vMaps").href = $("#evMaps").href = C.maps;
    $("#igLink").href = $("#fIg").href = C.instagram;
    $("#vCidade").textContent = C.cidade;
    $("#ano").textContent = new Date().getFullYear();
    $("#mapa").src = `https://www.google.com/maps?q=${encodeURIComponent(`${C.endereco}, ${C.cidade}`)}&z=16&output=embed`;
    if (C.fotos?.hero) {
        $("#heroFoto").style.backgroundImage = `url("${C.fotos.hero}")`;
        $("#topo").classList.add("has-photo");
    }

    // ---------- navegação ----------
    // • sólida depois do topo  • some ao descer e volta ao subir (fica sempre durante a reserva)
    // • clara sobre seções claras, escura sobre as escuras  • marca a seção atual e o quanto já se leu
    const nav = $("#nav");
    const raizNav = document.documentElement;
    const linksNav = [...nav.querySelectorAll(".nav-links a")];
    const secoesNav = [...document.querySelectorAll("main > section, body > section, section.sec, section.lapida, section.hero, footer")]
        .filter((s, i, arr) => arr.indexOf(s) === i);
    let yAntes = scrollY, acumulado = 0, pedidoNav = false;
    function navQuadro() {
        pedidoNav = false;
        const y = scrollY, dy = y - yAntes;
        yAntes = y;
        nav.classList.toggle("solid", y > innerHeight * 0.6);

        // seção debaixo da barra (no meio da altura dela)
        const meio = 32;
        const sob = secoesNav.find(s => { const r = s.getBoundingClientRect(); return r.top <= meio && r.bottom > meio; });
        nav.classList.toggle("claro", !!sob && (sob.classList.contains("claro") || sob.classList.contains("lapida")));

        // esconder ao descer: só depois do hero, nunca com menu aberto, foco dentro ou na reserva
        const naReserva = sob && sob.id === "reservar";
        const travada = raizNav.classList.contains("mnav-on") || nav.contains(document.activeElement) || naReserva || y < innerHeight;
        acumulado = Math.sign(dy) === Math.sign(acumulado) ? acumulado + dy : dy;
        if (travada || acumulado < -8) nav.classList.remove("oculta");
        else if (acumulado > 24) nav.classList.add("oculta");

        // link da seção atual (computador) e progresso de leitura
        const atual = secoesNav.filter(s => s.id && s.getBoundingClientRect().top < innerHeight * 0.45).pop();
        linksNav.forEach(a => a.classList.toggle("atual", !!atual && a.getAttribute("href") === "#" + atual.id));
        const total = document.documentElement.scrollHeight - innerHeight;
        nav.style.setProperty("--prog", total > 0 ? (y / total).toFixed(4) : 0);
    }
    const aoRolar = () => { if (!pedidoNav) { pedidoNav = true; requestAnimationFrame(navQuadro); } };
    addEventListener("scroll", aoRolar, { passive: true });
    addEventListener("resize", aoRolar);
    nav.addEventListener("focusin", () => nav.classList.remove("oculta"));
    navQuadro();

    document.addEventListener("click", e => {
        const a = e.target.closest("a[href^='#']");
        if (!a) return;
        const alvo = document.querySelector(a.getAttribute("href"));
        if (!alvo) return;
        e.preventDefault();
        scrollTo({ top: alvo.getBoundingClientRect().top + scrollY - (a.hasAttribute("data-go-reservar") ? 64 : 0), behavior: reduz ? "auto" : "smooth" });
    });

    // ---------- abertura (uma vez por sessão) ----------
    (function () {
        const raiz = document.documentElement, ld = $("#loader");
        if (!raiz.classList.contains("intro") || !ld) return;
        try { sessionStorage.setItem("navalha_intro", "1"); } catch (e) {}
        scrollTo(0, 0);
        const barra = $("#ldBar"), num = $("#ldNum");
        // três colunas de odômetro: centena (0–1), dezena e unidade (0–9)
        num.innerHTML = [2, 10, 10].map((n, k) => `<span class="ld-col zero" style="--k:${k}"><span>${
            Array.from({ length: n }, (_, d) => `<i>${d}</i>`).join("")}</span></span>`).join("");
        const cols = [...num.querySelectorAll(".ld-col")];
        let ultimoN = -1;
        function mostrar(n) {
            if (n === ultimoN) return;
            ultimoN = n;
            const dig = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
            cols.forEach((c, k) => {
                c.firstChild.style.setProperty("--d", dig[k]);
                // zero à esquerda fica apagado (o último dígito nunca)
                c.classList.toggle("zero", k < 2 && dig.slice(0, k + 1).every(x => x === 0));
            });
        }
        mostrar(0);
        const MIN = reduz ? 700 : 2000;
        const t0 = performance.now();
        let pronto = false;
        Promise.all([
            A.pronto.catch(() => {}),
            document.fonts ? document.fonts.ready : null,
            new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r, { once: true })),
        ]).then(() => { pronto = true; });
        setTimeout(() => { pronto = true; }, 5000); // nunca prende o visitante
        // curva com "respiros": acelera, segura um instante e corre para o fim, como um carregamento de verdade
        const curva = x => x < .45 ? .62 * (1 - Math.pow(1 - x / .45, 2.2)) : x < .6 ? .62 + (x - .45) / .15 * .06 : .68 + .32 * (1 - Math.pow(1 - (x - .6) / .4, 2.6));
        let mostrado = 0;
        (function passo(agora) {
            const tempo = Math.min(1, (agora - t0) / MIN);
            const alvo = pronto ? curva(tempo) : Math.min(curva(tempo), 0.9);
            mostrado += (alvo - mostrado) * 0.2;
            if (tempo === 1 && pronto && mostrado > 0.997) mostrado = 1;
            barra.style.transform = `scaleX(${mostrado})`;
            mostrar(Math.round(mostrado * 100));
            if (mostrado < 1) return requestAnimationFrame(passo);
            setTimeout(sair, reduz ? 100 : 380);   // deixa o "100" assentar
        })(t0);
        function sair() {
            ld.classList.add("sai");
            setTimeout(() => {
                ld.classList.add("abre");
                raiz.classList.remove("intro");   // libera o hero para entrar
                raiz.classList.add("intro-saindo");
            }, reduz ? 150 : 520);
            setTimeout(() => { ld.remove(); raiz.classList.remove("intro-saindo"); }, reduz ? 700 : 1800);
        }
    })();

    // ---------- menu (celular) ----------
    (function () {
        const btn = $("#burger"), menu = $("#mnav"), raiz = document.documentElement;
        if (!btn || !menu) return;
        $("#mEnd").textContent = `${C.endereco}, ${C.cidade}`;
        $("#mWa").href = waLink("Olá! Gostaria de falar com a Navalha Barbearia.");
        $("#mIg").href = C.instagram;
        menu.querySelectorAll(".mnav-links a").forEach((a, i) => a.style.setProperty("--i", i));
        const fora = () => [...document.body.children].filter(el => el !== menu && el.id !== "nav" && el.tagName !== "SCRIPT");
        let fechaT;
        function abrir() {
            clearTimeout(fechaT);
            const r = btn.getBoundingClientRect();
            menu.style.setProperty("--mx", `${r.left + r.width / 2}px`);
            menu.style.setProperty("--my", `${r.top + r.height / 2}px`);
            // marca a seção atual
            const secoes = ["topo", "casa", "servicos", "equipe", "visite"].map(id => document.getElementById(id)).filter(Boolean);
            const atual = secoes.filter(s => s.getBoundingClientRect().top < innerHeight * 0.4).pop();
            menu.querySelectorAll(".mnav-links a").forEach(a => a.classList.toggle("atual", !!atual && a.getAttribute("href") === "#" + atual.id));
            menu.hidden = false;
            menu.offsetWidth; // aplica o estado fechado antes de animar
            menu.classList.add("on");
            raiz.classList.add("mnav-on");
            btn.setAttribute("aria-expanded", "true");
            btn.setAttribute("aria-label", "Fechar menu");
            fora().forEach(el => el.inert = true);
            setTimeout(() => menu.querySelector(".mnav-links a").focus({ preventScroll: true }), 350);
        }
        function fechar(focar = true) {
            menu.classList.remove("on");
            raiz.classList.remove("mnav-on");
            btn.setAttribute("aria-expanded", "false");
            btn.setAttribute("aria-label", "Abrir menu");
            fora().forEach(el => el.inert = false);
            fechaT = setTimeout(() => { menu.hidden = true; }, 750);
            if (focar) btn.focus({ preventScroll: true });
        }
        btn.addEventListener("click", () => (menu.classList.contains("on") ? fechar() : abrir()));
        addEventListener("keydown", e => { if (e.key === "Escape" && menu.classList.contains("on")) fechar(); });
        // ao tocar num link, fecha e deixa a rolagem suave (handler abaixo) levar até a seção
        menu.addEventListener("click", e => { if (e.target.closest("a")) fechar(false); });
        matchMedia("(min-width: 960px)").addEventListener("change", e => { if (e.matches && menu.classList.contains("on")) fechar(false); });
    })();

    // ---------- contagem para a inauguração ----------
    (function () {
        const alvo = new Date(C.inauguracao).getTime();
        const box = $("#opening");
        // a seção do evento some no dia seguinte à inauguração
        if (Date.now() > alvo + 864e5) $("#inauguracao").hidden = true;
        const tick = () => {
            const ms = alvo - Date.now();
            if (ms <= 0) {
                $("#count").hidden = true;
                box.classList.add("past");
                box.querySelector(".opening-k").textContent = "Aberta";
                box.querySelector(".opening-d").textContent = C.apoio;
                return false;
            }
            const s = Math.floor(ms / 1000);
            const v = { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
            for (const k in v) {
                const el = box.querySelector(`[data-c="${k}"]`);
                const novo = String(v[k]).padStart(2, "0");
                if (el.textContent === novo) continue;
                const mudou = el.textContent !== "00" || novo !== "00";
                el.textContent = novo;
                // o número novo desce para o lugar (não no primeiro preenchimento)
                if (mudou && el.dataset.pronto && !reduz) {
                    el.animate([{ transform: "translateY(-35%)", opacity: 0 }, { transform: "none", opacity: 1 }],
                        { duration: 420, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
                }
                el.dataset.pronto = "1";
            }
            return true;
        };
        if (tick()) { const id = setInterval(() => tick() || clearInterval(id), 1000); }
    })();

    // ---------- evento na agenda ----------
    (function () {
        const d = new Date(C.inauguracao);
        const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
            .formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {});
        $("#evCal").href = A.linkGoogle({
            data: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, duracao: 180,
            titulo: "Inauguração · Navalha Barbearia", detalhes: C.apoio
        });
    })();

    // ---------- horários de funcionamento ----------
    function renderHoras() {
        const nomes = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
        const h = s => s.replace(":00", "h").replace(":", "h");
        const hoje = A.dataDe(A.agoraLocal().data).getDay();
        $("#horas").innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => {
            const e = C.expediente[d];
            return `<div class="${d === hoje ? "today" : ""}"><dt>${nomes[d]}</dt><dd>${e ? `${h(e.abre)} – ${h(e.fecha)}` : "Fechado"}</dd></div>`;
        }).join("");
        // selo de status: antes da inauguração mostra a data; depois, aberto/fechado agora
        const agora = A.agoraLocal(), st = $("#vStatus");
        if (!st) return;
        const m = x => { const [hh, mm] = x.split(":").map(Number); return hh * 60 + mm; };
        let txt, aberto = false;
        if (C.agendaAbreEm && agora.data < C.agendaAbreEm) txt = "Inauguração · 1º de dezembro, 18h30";
        else {
            const e = C.expediente[hoje];
            aberto = !!e && agora.min >= m(e.abre) && agora.min < m(e.fecha);
            if (aberto) txt = `Aberto agora · até ${h(e.fecha)}`;
            else {
                let d = hoje, k = 0, prox;
                if (e && agora.min < m(e.abre)) prox = `hoje às ${h(e.abre)}`;
                while (!prox && k++ < 7) { d = (d + 1) % 7; if (C.expediente[d]) prox = `${k === 1 ? "amanhã" : nomes[d].toLowerCase()} às ${h(C.expediente[d].abre)}`; }
                txt = `Fechado agora · abre ${prox}`;
            }
        }
        st.innerHTML = `<i class="${aberto ? "on" : ""}"></i>${txt}`;
    }

    // ---------- cardápio de serviços ----------
    function renderMenu() {
        const todos = C.servicos.filter(s => A.barbeirosDo(s.id).length);
        // o serviço em destaque vira o cartão de assinatura; o resto fica na lista
        const sig = todos.find(s => s.destaque), lista = todos.filter(s => s !== sig);
        const alvo = $("#menuSig");
        if (alvo) {
            if (!sig) alvo.remove();
            else {
                const f = A.faixaPreco(sig.id);
                // partes do combo ("Corte + barba" → Corte, Barba) e quanto economiza
                const partes = sig.nome.split("+").map(p => p.trim()).map(p => todos.find(x => x.nome.toLowerCase() === p.toLowerCase())).filter(Boolean);
                const soma = partes.reduce((t, p) => t + A.faixaPreco(p.id).min, 0);
                const eco = partes.length > 1 && soma > f.min ? soma - f.min : 0;
                alvo.innerHTML = `
                    <div class="sig-top">
                        <p class="sig-eyebrow"><i aria-hidden="true"></i>Assinatura da casa</p>
                        ${eco ? `<p class="sig-eco">${A.fmtMoeda(eco).replace(/\s/g, "&nbsp;")} a menos</p>` : ""}
                    </div>
                    <h3 class="sig-n">${sig.nome.replace("+", '<em>+</em>')}</h3>
                    <p class="sig-d">${sig.desc || ""}</p>
                    <ul class="sig-inc">
                        ${partes.map(p => `<li>${p.nome}</li>`).join("")}
                        <li>${A.fmtDur(sig.duracao)}</li>
                    </ul>
                    <div class="sig-foot">
                        <p class="sig-p">${eco ? `<s>${A.fmtMoeda(soma).replace(/\s/g, "&nbsp;")}</s>` : ""}<b>${A.fmtMoeda(f.min).replace(/\s/g, "&nbsp;")}</b></p>
                        <button type="button" class="sig-go" data-serv="${sig.id}">
                            Reservar o ritual
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                        </button>
                    </div>`;
                alvo.onclick = e => { const b = e.target.closest("[data-serv]"); if (b) window.NavalhaBooking.servico(b.dataset.serv); };
            }
        }
        $("#menu").innerHTML = lista.map((s, i) => {
            const f = A.faixaPreco(s.id), varia = f.min !== f.max;
            return `
            <li class="rv${s.destaque ? " destaque" : ""}" style="--i:${i}">
                <button type="button" class="menu-row" data-serv="${s.id}" aria-label="Reservar ${s.nome}, ${A.fmtDur(s.duracao)}, ${varia ? "a partir de " : ""}${A.fmtMoeda(f.min)}">
                    <span class="menu-i" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
                    <span class="menu-c">
                        <span class="menu-n">${s.nome}${s.destaque ? `<em class="tag">Completo</em>` : ""}</span>
                        ${s.desc ? `<span class="menu-d">${s.desc}</span>` : ""}
                        <span class="menu-t">${A.fmtDur(s.duracao)}</span>
                    </span>
                    <span class="menu-p">${varia ? "<small>a partir de</small>" : ""}<b>${A.fmtMoeda(f.min).replace(/\s/g, "&nbsp;")}</b></span>
                    <span class="menu-go" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span>
                </button>
            </li>`;
        }).join("");
    }
    $("#menu").addEventListener("click", e => {
        const b = e.target.closest("[data-serv]");
        if (b) window.NavalhaBooking.servico(b.dataset.serv);
    });

    // ---------- equipe ----------
    function renderEquipe() {
        const iniciais = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();
        const n = C.barbeiros.length;
        $("#equipeGrid").innerHTML = C.barbeiros.map((b, i) => `
            <article class="member rv${b.foto ? " com-foto" : ""}" style="--i:${i}">
                <div class="member-ph stone">
                    ${b.foto ? `<img src="${b.foto}" alt="${b.nome}" loading="lazy">` : `<span class="member-ini" aria-hidden="true">${iniciais(b.nome).charAt(0)}</span>`}
                    <span class="member-no" aria-hidden="true">${String(i + 1).padStart(2, "0")}<i>/${String(n).padStart(2, "0")}</i></span>
                    <div class="member-info">
                        <p>${b.papel || "Barbeiro"}</p>
                        <h3>${b.nome}</h3>
                    </div>
                    <button type="button" class="member-go" data-barb="${b.id}" aria-label="Reservar com ${b.nome}">
                        <span>Reservar</span>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                    </button>
                </div>
            </article>`).join("");
    }
    $("#equipeGrid").addEventListener("click", e => {
        const b = e.target.closest("[data-barb]");
        if (b) window.NavalhaBooking.barbeiro(b.dataset.barb);
    });

    // ---------- galeria (mosaico) ----------
    const fotos = C.fotos?.espaco || [];
    $("#galeria").innerHTML = fotos.map((f, i) => `
        <figure class="shot ${f.src ? "" : "stone"}" style="--i:${i}">
            <div class="shot-img">
                ${f.src ? `<img src="${f.src}" alt="${f.legenda}" loading="lazy">` : ""}
                <figcaption><b>${String(i + 1).padStart(2, "0")}</b><span>${f.legenda}</span></figcaption>
                ${f.src ? "" : `<em class="shot-tag">Fotos na inauguração</em>`}
            </div>
        </figure>`).join("");
    // cada foto se abre como uma cortina ao entrar na tela
    if ("IntersectionObserver" in window && !reduz) {
        const ioF = new IntersectionObserver(ents => ents.forEach(e => {
            if (e.isIntersecting) { e.target.classList.add("aberta"); ioF.unobserve(e.target); }
        }), { rootMargin: "0px 0px -12% 0px" });
        document.querySelectorAll("#galeria .shot").forEach(f => ioF.observe(f));
    } else document.querySelectorAll("#galeria .shot").forEach(f => f.classList.add("aberta"));

    // ---------- ritual: linha do tempo acompanha a rolagem ----------
    (function () {
        const tl = $("#ritualTl");
        if (!tl) return;
        const itens = [...tl.querySelectorAll("li")];
        const linha = tl.querySelector(".tl-line");
        if (reduz) { itens.forEach(li => li.classList.add("on")); return; }
        let pedido = false, ativo = false;
        const medir = () => {
            pedido = false;
            const alvo = innerHeight * 0.58;
            const r = linha.getBoundingClientRect();
            linha.style.setProperty("--p", Math.min(1, Math.max(0, (alvo - r.top) / r.height)).toFixed(4));
            itens.forEach(li => li.classList.toggle("on", li.getBoundingClientRect().top + 14 < alvo));
        };
        const pedir = () => { if (ativo && !pedido) { pedido = true; requestAnimationFrame(medir); } };
        new IntersectionObserver(([e]) => { ativo = e.isIntersecting; pedir(); }, { rootMargin: "20% 0px" }).observe(tl);
        addEventListener("scroll", pedir, { passive: true });
        addEventListener("resize", pedir);
    })();

    // ---------- aparecer ao rolar ----------
    const io = "IntersectionObserver" in window && !reduz ? new IntersectionObserver(ents => {
        ents.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" }) : null;
    const observar = () => document.querySelectorAll(".rv:not(.in)").forEach(el => io ? io.observe(el) : el.classList.add("in"));
    document.documentElement.classList.add("js");

    // roda depois do app.js (mesma promessa, registrada depois)
    A.pronto.then(() => {
        renderMenu();
        renderEquipe();
        renderHoras();
        observar();
    });
    observar();
})();
