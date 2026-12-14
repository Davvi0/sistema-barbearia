// ============================================================
// NAVALHA — a palavra "bruto" começa como pedra
// Uma pedra cobre a palavra. Conforme a pessoa rola, ela trinca e as lascas
// se soltam uma a uma (com gravidade, giro e pó) até sobrar só a palavra.
// Rolar para cima remonta a pedra. Movimento reduzido: só a palavra.
// ============================================================
(function () {
    const sec = document.getElementById("casa");
    const palavra = document.getElementById("bruto");
    const canvas = document.getElementById("lapCanvas");
    if (!sec || !palavra || !canvas) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { canvas.remove(); return; }
    const ctx = canvas.getContext("2d");

    // ---------- utilidades ----------
    let semente = 11;
    const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const easeOut = t => 1 - Math.pow(1 - t, 3);

    // corta um polígono convexo pelo semiplano (p - m)·d <= 0
    function cortar(poli, mx, my, dx, dy) {
        const out = [];
        for (let i = 0; i < poli.length; i++) {
            const a = poli[i], b = poli[(i + 1) % poli.length];
            const da = (a[0] - mx) * dx + (a[1] - my) * dy, db = (b[0] - mx) * dx + (b[1] - my) * dy;
            if (da <= 0) out.push(a);
            if ((da < 0) !== (db < 0) && da !== db) {
                const t = da / (da - db);
                out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
        }
        return out;
    }
    function envoltoria(pts) {   // fecho convexo (cadeia monótona)
        pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        const lo = [], hi = [];
        for (const p of pts) { while (lo.length > 1 && cruz(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
        for (const p of pts.reverse()) { while (hi.length > 1 && cruz(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
        return lo.slice(0, -1).concat(hi.slice(0, -1));
    }

    // ---------- textura de granito ----------
    const granito = (function () {
        const c = document.createElement("canvas");
        c.width = c.height = 128;
        const g = c.getContext("2d");
        const img = g.createImageData(128, 128);
        for (let i = 0; i < img.data.length; i += 4) {
            const v = 128 + (Math.random() - .5) * 60;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        for (let i = 0; i < 180; i++) {
            g.fillStyle = Math.random() < .6 ? `rgba(15,20,17,${.25 + Math.random() * .4})` : `rgba(255,255,255,${.2 + Math.random() * .35})`;
            g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, .4 + Math.random() * 1.2, 0, 7); g.fill();
        }
        return ctx.createPattern(c, "repeat");
    })();

    // ---------- geometria (unidade = altura da palavra) ----------
    const TRINCA = 380;   // ms de trinca antes da primeira lasca cair
    const LUZ = (() => { const v = [-.5, -.72, .6], n = Math.hypot(...v); return v.map(x => x / n); })();
    let aspecto = 0, lascas = [], cx = 0, cy = .5, casca = [], RX = 1, RY = .5;

    function montar(asp) {
        aspecto = asp; semente = 11;
        cx = asp / 2; cy = .54;
        const rx = asp / 2 + .09, ry = .6;
        RX = rx; RY = ry;
        // contorno: superelipse irregular, depois fecho convexo (pedra rolada)
        const contorno = [];
        const N = 15;
        for (let i = 0; i < N; i++) {
            const a = (i + rnd() * .55) / N * Math.PI * 2;
            const c = Math.cos(a), s = Math.sin(a);
            const k = 1 + (rnd() - .5) * .14;
            contorno.push([cx + Math.sign(c) * Math.pow(Math.abs(c), .62) * rx * k, cy + Math.sign(s) * Math.pow(Math.abs(s), .62) * ry * k]);
        }
        casca = envoltoria(contorno);
        // sementes numa grade com ruído → células de Voronoi recortadas na pedra
        const cols = Math.max(4, Math.round(asp * 2.3)), lins = 3;
        const sem = [];
        for (let j = 0; j < lins; j++) for (let i = 0; i < cols; i++) {
            sem.push([cx - rx + (i + .5 + (rnd() - .5) * .8) / cols * rx * 2, cy - ry + (j + .5 + (rnd() - .5) * .75) / lins * ry * 2]);
        }
        lascas = sem.map((p, i) => {
            let poli = casca;
            sem.forEach((q, j) => {
                if (i === j || poli.length < 3) return;
                poli = cortar(poli, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, q[0] - p[0], q[1] - p[1]);
            });
            if (poli.length < 3) return null;
            const gx = poli.reduce((s, v) => s + v[0], 0) / poli.length, gy = poli.reduce((s, v) => s + v[1], 0) / poli.length;
            // inclinação própria de cada face: a luz bate diferente em cada lasca
            const n = [(gx - cx) / rx * .55 + (rnd() - .5) * .5, (gy - cy) / ry * .55 + (rnd() - .5) * .5, 1];
            const m = Math.hypot(...n);
            const L = clamp((n[0] * LUZ[0] + n[1] * LUZ[1] + n[2] * LUZ[2]) / m);
            return { poli, gx, gy, L, tom: (rnd() - .5) * .08, borda: Math.hypot((gx - cx) / rx, (gy - cy) / ry) };
        }).filter(Boolean);
        // ordem: começa pela quina de cima à direita e a fratura se espalha
        const ix = cx + rx * .8, iy = cy - ry * .9;
        lascas.forEach(l => l.ordem = Math.hypot(l.gx - ix, (l.gy - iy) * 1.3) + rnd() * .35);
        lascas.sort((a, b) => a.ordem - b.ordem);
        const K = lascas.length;
        // cascata: depois da trinca, uma lasca a cada ~55 ms (acelerando um pouco no fim)
        lascas.forEach((l, k) => { l.atraso = TRINCA + 1050 * Math.pow(k / (K - 1), .85); l.estado = "presa"; l.t0 = 0; });
    }

    // ---------- tela ----------
    let dpr = 1, H = 60, ox = 0, oy = 0, topoCanvas = 0, W = 0, Hc = 0;
    function medir() {
        const rs = sec.getBoundingClientRect(), rp = palavra.getBoundingClientRect();
        if (!rp.width || !rp.height) return;
        H = rp.height;
        const asp = rp.width / H;
        if (Math.abs(asp - aspecto) > .02) {
            // preserva o que já caiu ao recalcular (troca de fonte ou de tamanho)
            const caidas = lascas.filter(l => l.estado !== "presa").length;
            montar(asp);
            lascas.forEach((l, k) => { if (k < caidas) l.estado = "fora"; });
        }
        dpr = Math.min(2, devicePixelRatio || 1);
        topoCanvas = rp.top - rs.top - H * 1.1;
        W = rs.width; Hc = H * 7.5;
        canvas.style.top = topoCanvas + "px";
        canvas.style.height = Hc + "px";
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hc * dpr);
        ox = rp.left - rs.left; oy = H * 1.1;
        pedir();
    }
    const X = x => ox + x * H, Y = y => oy + y * H;

    // ---------- estado ----------
    // a quebra dispara sozinha quando a palavra entra bem na tela; não depende de continuar rolando
    let inicio = 0, tremor = 0, brilhou = false, progresso = 0;
    const po = [];
    function lerProgresso() {
        const r = palavra.getBoundingClientRect();
        if (!inicio && r.top < innerHeight * .72 && r.bottom > 0) { inicio = performance.now(); return true; }
        // saiu por baixo da tela (rolou de volta para cima): pedra inteira de novo, sem animação
        if (inicio && r.top > innerHeight) { reiniciar(); return true; }
        return false;
    }
    function reiniciar() {
        inicio = 0; po.length = 0; tremor = 0;
        lascas.forEach(l => l.estado = "presa");
        brilhou = false; palavra.classList.remove("lapidado");
    }

    function atualizar(agora) {
        let mexendo = false;
        const tempo = inicio ? agora - inicio : -1;
        progresso = tempo < 0 ? 0 : clamp(tempo / TRINCA);
        if (inicio && lascas.some(l => l.estado === "presa")) mexendo = true;
        lascas.forEach(l => {
            if (tempo >= l.atraso && l.estado === "presa") {
                l.estado = "caindo"; l.t0 = agora;
                const dx = l.gx - cx, dy = l.gy - cy;
                l.vx = dx * .9 + (rnd() - .5) * .5;
                l.vy = -.7 - rnd() * .6 + dy * .4;
                l.giro = (rnd() - .5) * 6;
                tremor = Math.min(1, tremor + .55);
                for (let i = 0; i < 7; i++) po.push({ x: l.gx, y: l.gy, vx: (rnd() - .5) * 1.6 + dx * .7, vy: -rnd() * .8 + .2, r: .025 + rnd() * .05, t0: agora, vida: .7 + rnd() * .6, tipo: "po" });
                for (let i = 0; i < 5; i++) po.push({ x: l.gx, y: l.gy, vx: (rnd() - .5) * 2.4 + dx, vy: -.6 - rnd() * 1.2, r: .02 + rnd() * .03, t0: agora, vida: .9 + rnd() * .4, tipo: "caco", g: (rnd() - .5) * 14 });
                if (navigator.vibrate && l === lascas[0]) { try { navigator.vibrate(6); } catch (e) {} }
            }
            if (l.estado === "caindo" && agora - l.t0 > 1400) l.estado = "fora";
            if (l.estado === "voltando" && agora - l.t0 > 280) l.estado = "presa";
            if (l.estado === "caindo" || l.estado === "voltando") mexendo = true;
        });
        for (let i = po.length - 1; i >= 0; i--) if ((agora - po[i].t0) / 1000 > po[i].vida) po.splice(i, 1);
        if (po.length) mexendo = true;
        tremor *= .82;
        if (tremor > .01) mexendo = true;

        // brilho na palavra quando a última lasca terminou de cair
        const todas = lascas.every(l => l.estado === "fora");
        if (todas && !brilhou) { brilhou = true; palavra.classList.add("lapidado"); }
        if (!todas && brilhou && lascas.some(l => l.estado === "presa")) { brilhou = false; palavra.classList.remove("lapidado"); }
        return mexendo;
    }

    // ---------- desenho ----------
    function caminho(poli, dx = 0, dy = 0, rot = 0, px = 0, py = 0, esc = 1) {
        ctx.beginPath();
        poli.forEach((v, i) => {
            let x = (v[0] - px) * esc, y = (v[1] - py) * esc;
            if (rot) { const c = Math.cos(rot), s = Math.sin(rot); [x, y] = [x * c - y * s, x * s + y * c]; }
            const sx = X(x + px + dx), sy = Y(y + py + dy);
            i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        });
        ctx.closePath();
    }
    function face(l, dx, dy, rot, alfa, esc = 1) {
        ctx.save();
        ctx.globalAlpha = alfa;
        // espessura: a mesma forma, mais escura, um pouco abaixo
        caminho(l.poli, dx, dy + .045, rot, l.gx, l.gy, esc);
        ctx.fillStyle = "#1B221E"; ctx.fill();
        // face iluminada com degradê
        caminho(l.poli, dx, dy, rot, l.gx, l.gy, esc);
        const k = .5 + l.L * .75 + l.tom;
        const g = ctx.createLinearGradient(X(l.gx + dx - .3), Y(l.gy + dy - .3), X(l.gx + dx + .3), Y(l.gy + dy + .3));
        g.addColorStop(0, `rgb(${Math.round(92 * k)},${Math.round(106 * k)},${Math.round(98 * k)})`);
        g.addColorStop(1, `rgb(${Math.round(58 * k)},${Math.round(69 * k)},${Math.round(63 * k)})`);
        ctx.fillStyle = g; ctx.fill();
        ctx.globalCompositeOperation = "overlay";
        ctx.globalAlpha = alfa * .55;
        ctx.fillStyle = granito; ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = alfa;
        // aresta clara onde a luz pega
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(236,234,228,${.08 + l.L * .22})`;
        ctx.stroke();
        ctx.restore();
    }

    function desenhar(agora) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, Hc);
        const presas = lascas.filter(l => l.estado === "presa" || l.estado === "voltando");
        const tx = (Math.random() - .5) * tremor * .05, ty = (Math.random() - .5) * tremor * .04;

        // sombra da pedra apoiada na linha do texto
        const frac = presas.length / Math.max(1, lascas.length);
        if (frac > 0) {
            const sx = X(cx), sy = Y(1.12), r = H * (aspecto / 2 + .2);
            ctx.save();
            ctx.translate(sx, sy); ctx.scale(1, .12);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
            g.addColorStop(0, `rgba(30,38,33,${.3 * frac})`); g.addColorStop(1, "rgba(30,38,33,0)");
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
            ctx.restore();
        }

        // pedra ainda presa: um corpo só (luz contínua), recortado pelas lascas que restam
        const trinca0 = progresso;
        if (presas.length) {
            ctx.save();
            // espessura embaixo
            ctx.beginPath();
            presas.forEach(l => l.poli.forEach((v, i) => i ? ctx.lineTo(X(v[0] + tx), Y(v[1] + ty + .05)) : ctx.moveTo(X(v[0] + tx), Y(v[1] + ty + .05))));
            ctx.fillStyle = "#18201C"; ctx.fill();
            // recorte: união das lascas presas
            ctx.beginPath();
            presas.forEach(l => { l.poli.forEach((v, i) => i ? ctx.lineTo(X(v[0] + tx), Y(v[1] + ty)) : ctx.moveTo(X(v[0] + tx), Y(v[1] + ty))); ctx.closePath(); });
            ctx.clip();
            const g = ctx.createRadialGradient(X(cx - RX * .45 + tx), Y(cy - RY * .7 + ty), H * .1, X(cx + tx), Y(cy + ty), H * (RX + RY) * 1.05);
            g.addColorStop(0, "#7D8D83"); g.addColorStop(.45, "#4C5A52"); g.addColorStop(1, "#1F2723");
            ctx.fillStyle = g;
            ctx.fillRect(X(cx - RX - .2), Y(cy - RY - .2), H * (RX + .2) * 2, H * (RY + .2) * 2);
            // relevo sutil de cada face (fica mais marcado conforme trinca)
            presas.forEach(l => {
                caminho(l.poli, tx, ty);
                const d = (l.L - .55) * (.1 + trinca0 * .18);
                ctx.fillStyle = d > 0 ? `rgba(255,255,255,${d})` : `rgba(0,0,0,${-d * 1.4})`;
                ctx.fill();
            });
            ctx.globalCompositeOperation = "overlay";
            ctx.globalAlpha = .6;
            ctx.fillStyle = granito;
            ctx.fillRect(X(cx - RX - .2), Y(cy - RY - .2), H * (RX + .2) * 2, H * (RY + .2) * 2);
            ctx.globalCompositeOperation = "source-over";
            ctx.globalAlpha = 1;
            // borda escurecida
            ctx.beginPath();
            casca.forEach((v, i) => i ? ctx.lineTo(X(v[0] + tx), Y(v[1] + ty)) : ctx.moveTo(X(v[0] + tx), Y(v[1] + ty)));
            ctx.closePath();
            ctx.lineWidth = H * .08; ctx.strokeStyle = "rgba(14,19,16,.35)"; ctx.stroke();
            ctx.restore();
        }

        // trincas: aparecem antes da primeira lasca cair e ficam nas que restam
        const trinca = progresso;
        if (trinca > 0 && presas.length) {
            ctx.save();
            ctx.lineJoin = "round";
            // fio claro deslocado + fio escuro: a trinca parece entalhada, não desenhada
            presas.forEach(l => {
                caminho(l.poli, tx + .012, ty + .012);
                ctx.strokeStyle = `rgba(236,234,228,${.16 * trinca})`;
                ctx.lineWidth = Math.max(1, H * .012);
                ctx.stroke();
                caminho(l.poli, tx, ty);
                ctx.strokeStyle = `rgba(8,11,9,${.7 * trinca})`;
                ctx.lineWidth = Math.max(1, H * .016) * (.4 + trinca * .6);
                ctx.stroke();
            });
            ctx.restore();
        }

        // lascas caindo
        lascas.forEach(l => {
            if (l.estado !== "caindo") return;
            const t = (agora - l.t0) / 1000;
            const dx = l.vx * t, dy = l.vy * t + 3.4 * t * t;
            face(l, dx, dy, l.giro * t, clamp(1 - (t - .7) / .7), 1 - t * .12);
        });

        // pó e cacos
        po.forEach(p => {
            const t = (agora - p.t0) / 1000, k = t / p.vida;
            if (p.tipo === "po") {
                const x = p.x + p.vx * t * .6, y = p.y + p.vy * t * .6 + .25 * t * t;
                ctx.fillStyle = `rgba(196,194,184,${.22 * (1 - k) * (1 - k)})`;
                ctx.beginPath(); ctx.arc(X(x), Y(y), H * p.r * .6 * (1 + k * 1.6), 0, 7); ctx.fill();
            } else {
                const x = p.x + p.vx * t, y = p.y + p.vy * t + 3.6 * t * t;
                ctx.save();
                ctx.translate(X(x), Y(y)); ctx.rotate(p.g * t);
                ctx.globalAlpha = 1 - Math.max(0, k - .6) / .4;
                ctx.fillStyle = "#3E4A43";
                const r = H * p.r;
                ctx.beginPath(); ctx.moveTo(-r, -r * .6); ctx.lineTo(r, -r * .1); ctx.lineTo(0, r); ctx.closePath(); ctx.fill();
                ctx.restore();
            }
        });
    }

    // ---------- laço: só desenha quando algo muda ----------
    let pedido = false, ultimoP = -1;
    function quadro(agora) {
        pedido = false;
        const mexendo = atualizar(agora);
        desenhar(agora);
        ultimoP = progresso;
        if (mexendo) pedir();
    }
    function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(quadro); } }

    let visivel = false;
    new IntersectionObserver(([e]) => { visivel = e.isIntersecting; if (visivel) { lerProgresso(); pedir(); } }, { rootMargin: "200px 0px" }).observe(sec);
    addEventListener("scroll", () => { if (lerProgresso()) pedir(); }, { passive: true });
    addEventListener("resize", medir);
    new ResizeObserver(medir).observe(sec);
    if (document.fonts) document.fonts.ready.then(medir);
    medir(); lerProgresso();
    // quem já chega com a página rolada além da palavra (link #servicos, recarregar) encontra a palavra limpa
    if (palavra.getBoundingClientRect().bottom < 0) { inicio = 1; lascas.forEach(l => l.estado = "fora"); }
    pedir();
    window.__bruto = () => ({ iniciou: !!inicio, presas: lascas.filter(l => l.estado === "presa").length, total: lascas.length });
})();
