// ============================================================
// NAVALHA — "Todo diamante começa bruto"
// Uma pedra bruta presa na rolagem: a cada trecho rolado a picareta desce,
// uma lasca se solta (com poeira, estilhaços e faíscas) e, no fim, a pedra
// é polida até virar diamante. Rolar para cima remonta a pedra.
// Canvas 2D, sem bibliotecas. Movimento reduzido = diamante pronto, parado.
// ============================================================
(function () {
    const canvas = document.getElementById("lapCanvas");
    const track = document.getElementById("lapTrack");
    if (!canvas || !track) return;
    const ctx = canvas.getContext("2d");
    const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const passos = [...document.querySelectorAll("#lapSteps li")];
    const hint = document.getElementById("lapHint");
    const prog = document.getElementById("lapProg");

    // ---------- números pseudoaleatórios fixos (a pedra é sempre a mesma) ----------
    let semente = 7;
    const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const easeOut = t => 1 - Math.pow(1 - t, 3);
    const easeIn = t => t * t * t;
    const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // ============================================================
    // GEOMETRIA (unidade: o diamante tem 1 de largura, centro na origem)
    // ============================================================
    const T = [-0.27, -0.09, 0.09, 0.27].map(x => [x, -0.34]);          // mesa
    const G = [-0.5, -0.25, 0, 0.25, 0.5].map(x => [x, -0.1]);           // cintura (topo)
    const GB = [-0.5, -0.25, 0, 0.25, 0.5].map(x => [x, -0.072]);        // cintura (base)
    const CU = [0, 0.54];                                                // culaça
    const MID = [-0.36, -0.12, 0.12, 0.36].map((x, i) => [x * 0.55, 0.2 + (i % 3 ? 0.02 : 0)]); // pontos do pavilhão

    // facetas: [pontos, "brilho" base de 0 a 1, z médio para a pedra]
    const FACETAS = [
        // coroa
        [[G[0], T[0], G[1]], .55], [[T[0], T[1], G[1]], .9], [[G[1], T[1], G[2]], .35], [[T[1], T[2], G[2]], 1],
        [[G[2], T[2], G[3]], .45], [[T[2], T[3], G[3]], .75], [[G[3], T[3], G[4]], .3],
        // cintura
        [[G[0], G[1], G[2], G[3], G[4], GB[4], GB[3], GB[2], GB[1], GB[0]], .6],
        // pavilhão
        [[GB[0], GB[1], MID[0]], .4], [[GB[1], GB[2], MID[1]], .8], [[GB[2], GB[3], MID[2]], .25], [[GB[3], GB[4], MID[3]], .65],
        [[GB[0], MID[0], CU], .2], [[MID[0], GB[1], MID[1], CU], .6], [[MID[1], GB[2], MID[2], CU], .95],
        [[MID[2], GB[3], MID[3], CU], .35], [[MID[3], GB[4], CU], .7],
    ];
    const CONTORNO = [T[0], T[3], G[4], GB[4], CU, GB[0], G[0]];
    // enquanto bruta, os pontos internos ficam deslocados e com relevo aleatório: o desenho do
    // diamante só vai aparecendo conforme as lascas saem
    const RUIDO = new Map();
    [...T, ...G, ...GB, ...MID, CU].forEach(p => RUIDO.set(p, {
        dx: CONTORNO.includes(p) ? 0 : (rnd() - .5) * 0.16, dy: CONTORNO.includes(p) ? 0 : (rnd() - .5) * 0.14, z: 0.12 + rnd() * 0.3
    }));

    // distância da origem até o contorno do diamante, numa direção
    function raio(ang) {
        const dx = Math.cos(ang), dy = Math.sin(ang);
        let melhor = Infinity;
        for (let i = 0; i < CONTORNO.length; i++) {
            const [ax, ay] = CONTORNO[i], [bx, by] = CONTORNO[(i + 1) % CONTORNO.length];
            const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
            if (Math.abs(den) < 1e-9) continue;
            const t = (ax * ey - ay * ex) / den, u = (ax * dy - ay * dx) / den;
            if (t > 0 && u >= 0 && u <= 1) melhor = Math.min(melhor, t);
        }
        return melhor;
    }
    const angDe = p => Math.atan2(p[1], p[0]);

    // ---------- lascas: a pedra é o diamante coberto por N lascas irregulares ----------
    const N = 7;
    const ORDEM = [0, 3, 5, 1, 6, 2, 4];       // ordem dos golpes (alterna os lados)
    const LASCAS = [];
    (function montarLascas() {
        const base = -Math.PI / 2 - 0.35;
        const angs = Array.from({ length: N + 1 }, (_, k) => base + k * (2 * Math.PI / N) + (k % N ? (rnd() - .5) * 0.35 : 0));
        angs[N] = angs[0] + 2 * Math.PI;
        const margem = a => {
            const r = raio(a);
            return 0.17 + Math.max(0, 0.58 - r) * 0.55 + rnd() * 0.08;
        };
        const mBorda = angs.map(margem);
        mBorda[N] = mBorda[0];
        for (let k = 0; k < N; k++) {
            const a0 = angs[k], a1 = angs[k + 1];
            const fora = [];
            const passosK = 4;
            for (let j = 0; j <= passosK; j++) {
                const a = lerp(a0, a1, j / passosK) + (j && j < passosK ? (rnd() - .5) * 0.12 : 0);
                const m = j === 0 ? mBorda[k] : j === passosK ? mBorda[k + 1] : lerp(mBorda[k], mBorda[k + 1], j / passosK) + (rnd() - .35) * 0.1;
                const r = raio(a) + m;
                fora.push([Math.cos(a) * r, Math.sin(a) * r]);
            }
            // pontos do contorno do diamante entre os dois ângulos (de trás para frente)
            const norm = a => { while (a < a0) a += 2 * Math.PI; while (a > a0 + 2 * Math.PI) a -= 2 * Math.PI; return a; };
            const dentro = CONTORNO.filter(p => norm(angDe(p)) > a0 && norm(angDe(p)) < a1)
                .sort((p, q) => norm(angDe(q)) - norm(angDe(p)));
            const borda = a => { const r = raio(a); return [Math.cos(a) * r, Math.sin(a) * r]; };
            const poli = [...fora, borda(a1), ...dentro, borda(a0)];
            // ponto alto da lasca (para as faces), um pouco para fora do centro
            const cx = poli.reduce((s, p) => s + p[0], 0) / poli.length, cy = poli.reduce((s, p) => s + p[1], 0) / poli.length;
            const pico = [cx * 1.08 + (rnd() - .5) * .05, cy * 1.08 + (rnd() - .5) * .05];
            const zs = poli.map((_, i) => i < fora.length ? 0.04 + rnd() * .06 : 0.24);
            const zPico = 0.36 + rnd() * 0.12;
            const meio = fora[2];
            const n = Math.hypot(meio[0], meio[1]);
            LASCAS.push({
                poli, pico, zs, zPico, nFora: fora.length,
                impacto: meio, dir: [meio[0] / n, meio[1] / n],
                tom: (rnd() - .5) * 0.12,
                // rachaduras que aparecem antes do golpe: da borda interna para fora
                racha: [borda(lerp(a0, a1, .5)), [meio[0] * .93 + (rnd() - .5) * .04, meio[1] * .93 + (rnd() - .5) * .04], meio],
            });
        }
    })();

    // ---------- textura de granito (um padrão pequeno repetido) ----------
    const textura = (function () {
        const c = document.createElement("canvas");
        c.width = c.height = 160;
        const g = c.getContext("2d");
        const img = g.createImageData(160, 160);
        for (let i = 0; i < img.data.length; i += 4) {
            const v = 128 + (Math.random() - .5) * 70;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        for (let i = 0; i < 260; i++) {     // pintas de granito
            g.fillStyle = Math.random() < .55 ? `rgba(20,24,22,${.25 + Math.random() * .4})` : `rgba(255,255,255,${.2 + Math.random() * .35})`;
            g.beginPath(); g.arc(Math.random() * 160, Math.random() * 160, .4 + Math.random() * 1.4, 0, 7); g.fill();
        }
        return ctx.createPattern(c, "repeat");
    })();

    // ---------- luz ----------
    const LUZ = (() => { const v = [-0.45, -0.75, 0.62]; const n = Math.hypot(...v); return v.map(x => x / n); })();
    function luzFace(a, b, c) {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (n[2] < 0) n = n.map(x => -x);
        const m = Math.hypot(...n) || 1;
        return Math.max(0, (n[0] * LUZ[0] + n[1] * LUZ[1] + n[2] * LUZ[2]) / m);
    }
    const corPedra = (l, tom = 0) => {
        const k = 0.42 + l * 0.78 + tom;
        return `rgb(${Math.round(64 * k)},${Math.round(76 * k)},${Math.round(69 * k)})`;
    };

    // ============================================================
    // ESTADO
    // ============================================================
    let W = 0, H = 0, dpr = 1, S = 1, OX = 0, OY = 0;     // escala e centro da cena
    let alvo = 0;                // quantos golpes a rolagem pede (0..N) e +1 para o polimento
    let feitos = 0;              // lascas já arrancadas
    let golpe = null;            // { k, t0, dur, impactou }
    const voando = [];           // lascas soltas no ar
    const particulas = [];
    let voltando = [];           // lascas remontando (rolagem para cima)
    let polido = 0, polAlvo = 0; // 0 = pedra, 1 = diamante
    let brilhoT0 = -1;           // início do reflexo que atravessa o diamante
    let tremor = 0;
    let progresso = 0;
    let pose = null;             // posição atual da picareta
    let saidaPic = 0;            // 0 = picareta presente, 1 = já saiu

    function medir() {
        const r = canvas.getBoundingClientRect();
        dpr = Math.min(2, devicePixelRatio || 1);
        W = r.width; H = r.height;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        S = Math.min(W * 0.44, H * 0.42);
        OX = W * (W > 700 ? 0.52 : 0.5); OY = H * 0.5;
    }

    // ---------- picareta: pose para golpear a lasca k ----------
    const PIC = { L: 0.82, ponta: [0.76, 0.36] };       // cabo ao longo de +x; ponta da lâmina
    const PONTA_R = Math.hypot(...PIC.ponta), PONTA_A = Math.atan2(PIC.ponta[1], PIC.ponta[0]);
    function poseDe(k, fase) {   // fase: "erguida" | "impacto"
        const l = LASCAS[k];
        const ix = l.impacto[0] + l.dir[0] * 0.01, iy = l.impacto[1] + l.dir[1] * 0.01;
        // a mão fica sempre acima, do lado da lasca: o golpe desce em diagonal
        const lado = ix < -0.05 ? -1 : 1;
        const dx = lado * 0.78, dy = -0.62, dn = Math.hypot(dx, dy);
        const px = ix + dx / dn * PONTA_R, py = iy + dy / dn * PONTA_R;
        const angImp = Math.atan2(iy - py, ix - px) - PONTA_A;
        if (fase === "impacto") return { px, py, ang: angImp };
        // erguida: gira para o lado que afasta a ponta da pedra (e para cima)
        const ponta = ang => [px + Math.cos(ang + PONTA_A) * PONTA_R, py + Math.sin(ang + PONTA_A) * PONTA_R];
        const a1 = angImp + 0.62, a2 = angImp - 0.62;
        const [x1, y1] = ponta(a1), [x2, y2] = ponta(a2);
        return { px, py, ang: (y1 - Math.hypot(x1, y1) * 0.3) < (y2 - Math.hypot(x2, y2) * 0.3) ? a1 : a2 };
    }
    const misturaPose = (a, b, t) => ({ px: lerp(a.px, b.px, t), py: lerp(a.py, b.py, t), ang: lerp(a.ang, b.ang, t) });

    // ============================================================
    // GOLPES E PARTÍCULAS
    // ============================================================
    function soltar(k, agora) {
        const l = LASCAS[k];
        const [nx, ny] = l.dir;
        voando.push({ k, t0: agora, vx: nx * (0.9 + rnd() * .5) + (rnd() - .5) * .3, vy: ny * (0.7 + rnd() * .4) - 0.55, giro: (rnd() - .5) * 7 });
        const [ix, iy] = l.impacto;
        // poeira
        for (let i = 0; i < 30; i++) {
            const a = Math.atan2(ny, nx) + (rnd() - .5) * 2.2, v = 0.15 + rnd() * 0.55;
            particulas.push({ tipo: "po", x: ix, y: iy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .1, r: .012 + rnd() * .03, vida: .9 + rnd() * .8, t0: agora });
        }
        // estilhaços
        for (let i = 0; i < 14; i++) {
            const a = Math.atan2(ny, nx) + (rnd() - .5) * 1.8, v = 0.6 + rnd() * 1.3;
            particulas.push({ tipo: "caco", x: ix, y: iy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .6, r: .008 + rnd() * .022, giro: (rnd() - .5) * 20, vida: 1 + rnd() * .6, t0: agora, tom: rnd() });
        }
        // faíscas do metal na pedra
        for (let i = 0; i < 12; i++) {
            const a = Math.atan2(ny, nx) + (rnd() - .5) * 2.6, v = 1.4 + rnd() * 2.2;
            particulas.push({ tipo: "faisca", x: ix, y: iy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .4, vida: .22 + rnd() * .28, t0: agora });
        }
        particulas.push({ tipo: "flash", x: ix, y: iy, vida: .16, t0: agora });
        tremor = 1;
        if (navigator.vibrate && feitos === 0) { try { navigator.vibrate(8); } catch (e) {} }
    }

    function atualizar(agora) {
        // próximo golpe (um de cada vez; se a rolagem correu, os golpes ficam mais rápidos)
        const pendentes = Math.min(alvo, N) - feitos;
        if (!golpe && pendentes > 0) {
            const k = ORDEM[feitos];
            golpe = { k, t0: agora, dur: pendentes > 1 ? 520 : 820, de: pose || poseDe(k, "erguida"), impactou: false };
            voltando = voltando.filter(v => v.k !== k);
        }
        if (golpe) {
            const t = (agora - golpe.t0) / golpe.dur;
            if (t >= 0.56 && !golpe.impactou) { golpe.impactou = true; feitos++; soltar(golpe.k, agora); }
            if (t >= 1) golpe = null;
        }
        // rolagem para cima: remonta as lascas uma a uma
        if (!golpe && Math.min(alvo, N) < feitos) {
            feitos--;
            const k = ORDEM[feitos];
            for (let i = voando.length - 1; i >= 0; i--) if (voando[i].k === k) voando.splice(i, 1);
            voltando.push({ k, t0: agora });
        }
        voltando = voltando.filter(v => agora - v.t0 < 380);
        for (let i = voando.length - 1; i >= 0; i--) if (agora - voando[i].t0 > 1600) voando.splice(i, 1);
        for (let i = particulas.length - 1; i >= 0; i--) if ((agora - particulas[i].t0) / 1000 > particulas[i].vida) particulas.splice(i, 1);

        // polimento
        polAlvo = alvo > N && feitos === N && !golpe ? 1 : 0;
        const antes = polido;
        polido = clamp(polido + (polAlvo ? 1 / 85 : -1 / 30));
        if (antes < 1 && polido >= 1) brilhoT0 = agora;
        if (polAlvo && antes === 0 && polido > 0) brilhoT0 = agora + 500;
        saidaPic = clamp(saidaPic + (alvo > N && !golpe ? 1 / 30 : -1 / 20));
        tremor *= 0.86;
    }

    // ============================================================
    // DESENHO
    // ============================================================
    const P = (x, y) => [OX + x * S, OY + y * S];
    function caminho(pts, dx = 0, dy = 0, rot = 0, cx = 0, cy = 0) {
        ctx.beginPath();
        pts.forEach((p, i) => {
            let x = p[0] - cx, y = p[1] - cy;
            if (rot) { const c = Math.cos(rot), s = Math.sin(rot); [x, y] = [x * c - y * s, x * s + y * c]; }
            const [X, Y] = P(x + cx + dx, y + cy + dy);
            i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        });
        ctx.closePath();
    }

    function granito(alfa) {
        ctx.save();
        ctx.globalAlpha = alfa;
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = textura;
        ctx.fill();
        ctx.restore();
    }

    // uma lasca: faces em leque a partir do ponto alto, cada uma com sua luz
    function desenharLasca(l, dx = 0, dy = 0, rot = 0, alfa = 1) {
        const cx = l.pico[0], cy = l.pico[1];
        ctx.save();
        ctx.globalAlpha = alfa;
        const n = l.poli.length;
        for (let i = 0; i < n; i++) {
            const a = l.poli[i], b = l.poli[(i + 1) % n];
            const L = luzFace([a[0], a[1], l.zs[i]], [b[0], b[1], l.zs[(i + 1) % n]], [cx, cy, l.zPico]);
            caminho([a, b, l.pico], dx, dy, rot, cx, cy);
            ctx.fillStyle = corPedra(L, l.tom);
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = `rgba(${L > .55 ? "236,234,228," + (L - .5) * .5 : "10,14,12,.18"})`;
            ctx.stroke();
            granito(.55);
        }
        // contorno externo mais escuro: dá peso à pedra
        caminho(l.poli, dx, dy, rot, cx, cy);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "rgba(12,16,14,.35)";
        ctx.stroke();
        ctx.restore();
    }

    function desenharNucleo(agora) {
        // pedra (antes do polimento)
        const zDe = p => p === CU ? 0.02 : p[1] < -0.3 ? 0.34 : p[1] < -0.09 ? 0.2 : p[1] < 0 ? 0.16 : 0.1;
        if (polido < 1) {
            const bruto = 1 - feitos / N;          // 1 = pedra inteira, 0 = já no formato
            const pt = p => { const r = RUIDO.get(p); return [p[0] + r.dx * bruto, p[1] + r.dy * bruto]; };
            const z = p => lerp(zDe(p), RUIDO.get(p).z, bruto);
            ctx.save();
            FACETAS.forEach(([pts], i) => {
                const q = pts.map(pt);
                const L = luzFace([...q[0], z(pts[0])], [...q[1], z(pts[1])], [...q[2], z(pts[2])]);
                caminho(q);
                ctx.fillStyle = corPedra(L * 0.9 + 0.05, ((i * 37) % 7 - 3) * 0.012);
                ctx.fill();
                granito(.6);
                ctx.strokeStyle = `rgba(10,14,12,${0.06 + 0.18 * (1 - bruto)})`; ctx.lineWidth = 1; ctx.stroke();
            });
            ctx.restore();
        }
        if (polido <= 0) return;

        // diamante (aparece por cima da pedra)
        const t = agora / 1000;
        const a = easeInOut(polido);
        ctx.save();
        ctx.globalAlpha = a;
        FACETAS.forEach(([pts, b], i) => {
            const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
            // brilho de cada faceta oscila devagar: parece a luz mudando na pedra
            const osc = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.7);
            const v = clamp(b * 0.75 + osc * 0.3);
            const [x0, y0] = P(pts[0][0], pts[0][1]), [x1, y1] = P(cx, cy);
            const g = ctx.createLinearGradient(x0, y0, x1 + (x1 - x0), y1 + (y1 - y0));
            const claro = `rgb(${Math.round(lerp(150, 255, v))},${Math.round(lerp(172, 255, v))},${Math.round(lerp(160, 252, v))})`;
            const escuro = `rgb(${Math.round(lerp(38, 120, v))},${Math.round(lerp(52, 146, v))},${Math.round(lerp(45, 132, v))})`;
            g.addColorStop(0, i % 2 ? claro : escuro);
            g.addColorStop(1, i % 2 ? escuro : claro);
            caminho(pts);
            ctx.fillStyle = g;
            ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1; ctx.stroke();
        });
        // contorno
        caminho(CONTORNO);
        ctx.strokeStyle = "rgba(20,30,25,.75)"; ctx.lineWidth = 1.4; ctx.stroke();

        // reflexo que atravessa o diamante quando o polimento termina
        if (brilhoT0 > 0) {
            const bt = (agora - brilhoT0) / 1300;
            if (bt > 0 && bt < 1) {
                ctx.save();
                caminho(CONTORNO); ctx.clip();
                const x = lerp(-0.9, 0.9, easeInOut(bt));
                const [ax, ay] = P(x - 0.25, -0.6), [bx, by] = P(x + 0.25, 0.6);
                const g = ctx.createLinearGradient(ax, ay, bx, by);
                g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.5, "rgba(255,255,255,.85)"); g.addColorStop(1, "rgba(255,255,255,0)");
                ctx.globalCompositeOperation = "screen";
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
            }
        }
        ctx.restore();

        // cintilações nas quinas
        if (polido > 0.9) {
            [[T[1], 0], [G[4], 1.3], [T[3], 2.1], [MID[1], 3.4], [G[0], 4.6]].forEach(([p, f]) => {
                const k = Math.pow(Math.max(0, Math.sin(t * 1.3 + f * 1.7)), 14) * (polido - 0.9) * 10;
                if (k > 0.02) estrela(...P(p[0], p[1]), S * 0.07 * k, k);
            });
        }
    }

    function estrela(x, y, r, alfa) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, alfa);
        ctx.translate(x, y);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4, rr = i % 2 ? r * 0.16 : r;
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.fill();
        ctx.restore();
    }

    function desenharRachaduras() {
        // a próxima lasca racha conforme a rolagem se aproxima do golpe
        const k = ORDEM[feitos];
        if (golpe || feitos >= N || k === undefined) return;
        const frac = clamp(progressoLocal * 1.4 - 0.25);
        if (frac <= 0) return;
        const l = LASCAS[k];
        ctx.save();
        ctx.strokeStyle = `rgba(8,10,9,${0.5 * frac})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        const pts = l.racha;
        const total = pts.length - 1;
        const ate = frac * total;
        for (let i = 0; i <= Math.floor(ate) && i < total; i++) {
            const [ax, ay] = P(...pts[i]);
            const tt = Math.min(1, ate - i);
            const [bx, by] = P(lerp(pts[i][0], pts[i + 1][0], tt), lerp(pts[i][1], pts[i + 1][1], tt));
            ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
        }
        ctx.stroke();
        ctx.restore();
    }

    function desenharPicareta(agora) {
        if (saidaPic >= 1 || feitos >= N && !golpe && polAlvo) { if (saidaPic >= 1) return; }
        let ps;
        const kProx = ORDEM[Math.min(feitos, N - 1)];
        if (golpe) {
            const t = (agora - golpe.t0) / golpe.dur;
            const erg = poseDe(golpe.k, "erguida"), imp = poseDe(golpe.k, "impacto");
            const recuo = misturaPose(imp, erg, 0.35);
            if (t < 0.42) ps = misturaPose(golpe.de, misturaPose(erg, imp, -0.18), easeOut(t / 0.42));     // ergue um pouco além
            else if (t < 0.56) ps = misturaPose(misturaPose(erg, imp, -0.18), imp, easeIn((t - 0.42) / 0.14)); // desce rápido
            else if (t < 0.68) ps = misturaPose(imp, recuo, easeOut((t - 0.56) / 0.12));                  // ricocheteia
            else ps = misturaPose(recuo, poseDe(ORDEM[Math.min(feitos, N - 1)], "erguida"), easeInOut((t - 0.68) / 0.32));
        } else {
            ps = poseDe(kProx, "erguida");
            // respira de leve enquanto espera, e se prepara conforme a rolagem avança
            ps = misturaPose(ps, poseDe(kProx, "impacto"), -0.08 * clamp(progressoLocal));
            ps.ang += Math.sin(agora / 700) * 0.02;
        }
        pose = ps;
        const sai = easeIn(saidaPic);
        const [px, py] = P(ps.px + sai * 0.9, ps.py - sai * 1.2);

        ctx.save();
        ctx.globalAlpha = 1 - sai;
        ctx.translate(px, py);
        ctx.rotate(ps.ang);
        ctx.scale(S, S);
        // sombra projetada
        ctx.save();
        ctx.translate(0.03, 0.05);
        ctx.fillStyle = "rgba(20,26,22,.16)";
        ctx.fillRect(-0.2, -0.026, PIC.L + 0.2, 0.052);
        ctx.restore();
        // cabo de madeira
        const gm = ctx.createLinearGradient(0, -0.03, 0, 0.03);
        gm.addColorStop(0, "#9C7650"); gm.addColorStop(.45, "#7A5532"); gm.addColorStop(1, "#4E3420");
        ctx.fillStyle = gm;
        ctx.beginPath();
        ctx.moveTo(-0.25, -0.022); ctx.lineTo(PIC.L, -0.03); ctx.lineTo(PIC.L, 0.03); ctx.lineTo(-0.25, 0.024);
        ctx.closePath(); ctx.fill();
        // veios da madeira
        ctx.strokeStyle = "rgba(40,24,12,.35)"; ctx.lineWidth = 0.004;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-0.2, -0.012 + i * 0.008); ctx.bezierCurveTo(0.3, -0.016 + i * 0.009, 0.6, -0.008 + i * 0.007, PIC.L - 0.05, -0.014 + i * 0.009); ctx.stroke(); }
        // empunhadura de couro
        ctx.fillStyle = "#2A2420";
        ctx.fillRect(-0.25, -0.026, 0.26, 0.052);
        ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.lineWidth = 0.005;
        for (let x = -0.23; x < 0.01; x += 0.035) { ctx.beginPath(); ctx.moveTo(x, -0.026); ctx.lineTo(x + 0.02, 0.026); ctx.stroke(); }
        // cabeça de aço: lâmina curva (ponta embaixo) e martelo (em cima)
        const ga = ctx.createLinearGradient(PIC.L - 0.08, 0, PIC.L + 0.06, 0);
        ga.addColorStop(0, "#3B4340"); ga.addColorStop(.35, "#8E9894"); ga.addColorStop(.55, "#D5DBD8"); ga.addColorStop(1, "#4A5350");
        ctx.fillStyle = ga;
        ctx.beginPath();
        ctx.moveTo(PIC.L - 0.06, -0.06);
        ctx.quadraticCurveTo(PIC.L - 0.02, -0.2, PIC.L - 0.06, -0.3);   // lado de cima
        ctx.lineTo(PIC.L + 0.05, -0.3);
        ctx.quadraticCurveTo(PIC.L + 0.07, -0.18, PIC.L + 0.055, -0.06);
        ctx.lineTo(PIC.L + 0.055, 0.06);
        ctx.quadraticCurveTo(PIC.L + 0.05, 0.22, PIC.ponta[0], PIC.ponta[1]);   // lâmina até a ponta
        ctx.quadraticCurveTo(PIC.L - 0.05, 0.2, PIC.L - 0.06, 0.06);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(15,20,18,.55)"; ctx.lineWidth = 0.006; ctx.stroke();
        // fio de luz no aço
        ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 0.006;
        ctx.beginPath(); ctx.moveTo(PIC.L + 0.035, -0.27); ctx.quadraticCurveTo(PIC.L + 0.05, -0.1, PIC.L + 0.035, 0.1); ctx.quadraticCurveTo(PIC.L + 0.03, 0.22, PIC.ponta[0] + 0.004, PIC.ponta[1] - 0.03); ctx.stroke();
        // olho da cabeça (encaixe do cabo)
        ctx.fillStyle = "#2E3533";
        ctx.fillRect(PIC.L - 0.065, -0.04, 0.125, 0.08);
        ctx.restore();
    }

    function desenharParticulas(agora) {
        for (const p of particulas) {
            const t = (agora - p.t0) / 1000, k = t / p.vida;
            if (p.tipo === "flash") {
                const [x, y] = P(p.x, p.y);
                const r = S * (0.08 + k * 0.25);
                const g = ctx.createRadialGradient(x, y, 0, x, y, r);
                g.addColorStop(0, `rgba(255,250,235,${0.9 * (1 - k)})`); g.addColorStop(1, "rgba(255,250,235,0)");
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
                continue;
            }
            const arrasto = p.tipo === "po" ? 2.2 : 0.4, grav = p.tipo === "po" ? -0.05 : p.tipo === "faisca" ? 1.2 : 2.6;
            const f = (1 - Math.exp(-arrasto * t)) / arrasto;
            const x = p.x + p.vx * f, y = p.y + p.vy * f + 0.5 * grav * t * t;
            const [X, Y] = P(x, y);
            if (p.tipo === "po") {
                const r = S * p.r * (1 + k * 2.2);
                ctx.fillStyle = `rgba(120,128,122,${0.32 * (1 - k)})`;
                ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fill();
            } else if (p.tipo === "caco") {
                ctx.save();
                ctx.translate(X, Y); ctx.rotate(p.giro * t);
                ctx.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4;
                ctx.fillStyle = corPedra(0.3 + p.tom * 0.6);
                const r = S * p.r;
                ctx.beginPath(); ctx.moveTo(-r, -r * .6); ctx.lineTo(r, -r * .2); ctx.lineTo(r * .1, r); ctx.closePath(); ctx.fill();
                ctx.restore();
            } else {
                const [X2, Y2] = P(x - p.vx * 0.035, y - p.vy * 0.035);
                ctx.strokeStyle = `rgba(255,214,150,${1 - k})`;
                ctx.lineWidth = Math.max(1, S * 0.004);
                ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X2, Y2); ctx.stroke();
            }
        }
    }

    let progressoLocal = 0;   // 0..1 dentro do trecho até o próximo golpe (para rachaduras e respiração)

    function desenhar(agora) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const tx = (Math.random() - .5) * tremor * S * 0.018, ty = (Math.random() - .5) * tremor * S * 0.018;
        ctx.translate(tx, ty);

        // sombra no chão
        const restam = N - feitos;
        const flutua = easeInOut(polido) * Math.sin(agora / 900) * 0.012;
        const [sx, sy] = P(0, 0.78);
        const largura = S * (0.42 + restam * 0.04) * (1 - polido * 0.15);
        const gs = ctx.createRadialGradient(sx, sy, 0, sx, sy, largura);
        gs.addColorStop(0, "rgba(30,38,33,.28)"); gs.addColorStop(1, "rgba(30,38,33,0)");
        ctx.save(); ctx.translate(sx, sy); ctx.scale(1, 0.16); ctx.translate(-sx, -sy);
        ctx.fillStyle = gs; ctx.beginPath(); ctx.arc(sx, sy, largura, 0, 7); ctx.fill(); ctx.restore();

        ctx.save();
        ctx.translate(0, -polido * S * 0.04 + flutua * S);
        const cresce = 1 + 0.3 * easeInOut(polido);
        ctx.translate(OX, OY); ctx.scale(cresce, cresce); ctx.translate(-OX, -OY);
        desenharNucleo(agora);
        // lascas ainda presas
        const fora = new Set(ORDEM.slice(0, feitos));
        LASCAS.forEach((l, k) => {
            if (fora.has(k)) return;
            const v = voltando.find(x => x.k === k);
            if (v) {
                const t = easeOut(clamp((agora - v.t0) / 380));
                desenharLasca(l, l.dir[0] * 0.25 * (1 - t), l.dir[1] * 0.25 * (1 - t), 0, t);
            } else desenharLasca(l);
        });
        desenharRachaduras();
        ctx.restore();

        // lascas voando
        for (const v of voando) {
            const t = (agora - v.t0) / 1000;
            const dx = v.vx * t, dy = v.vy * t + 1.3 * t * t;
            desenharLasca(LASCAS[v.k], dx, dy, v.giro * t * 0.35, clamp(1 - (t - 0.5) / 0.9));
        }
        desenharParticulas(agora);
        desenharPicareta(agora);
    }

    // ============================================================
    // ROLAGEM
    // ============================================================
    // trechos da rolagem: 0–0.06 espera; golpes até 0.74; polimento a partir de 0.8
    const INI = 0.06, FIM = 0.74, POL = 0.8;
    function lerRolagem() {
        const r = track.getBoundingClientRect();
        const total = r.height - innerHeight;
        progresso = clamp(-r.top / Math.max(1, total));
        const golpes = clamp((progresso - INI) / (FIM - INI)) * N;
        alvo = Math.min(N, Math.floor(golpes + 0.0001)) + (progresso >= POL ? 1 : 0);
        progressoLocal = alvo >= N ? 0 : golpes - Math.floor(golpes);
        // textos
        const on = [feitosOuAlvo() >= 1, feitosOuAlvo() >= 4, alvo > N];
        passos.forEach((li, i) => li.classList.toggle("on", on[i]));
        hint && hint.classList.toggle("off", progresso > 0.03);
        if (prog) prog.style.transform = `scaleX(${progresso})`;
    }
    const feitosOuAlvo = () => Math.min(alvo, N);

    // ============================================================
    // LAÇO
    // ============================================================
    let visivel = false, rodando = false;
    function quadro(agora) {
        if (!visivel) { rodando = false; return; }
        atualizar(agora);
        desenhar(agora);
        requestAnimationFrame(quadro);
    }
    function ligar() { if (visivel && !rodando) { rodando = true; requestAnimationFrame(quadro); } }
    // fora da tela (ou muito atrasado): pula direto para o estado pedido, sem fila de golpes
    function alcancar(deixar = 0) {
        const meta = Math.max(0, Math.min(alvo, N) - deixar);
        if (Math.abs(meta - feitos) <= 0 && !golpe) return;
        golpe = null; voando.length = 0; particulas.length = 0; voltando = [];
        feitos = Math.min(Math.max(feitos, 0), N);
        feitos = meta;
        if (deixar === 0) { polido = alvo > N ? 1 : 0; saidaPic = alvo > N ? 1 : 0; }
    }

    window.__lapida = () => ({ feitos, alvo, polido: +polido.toFixed(2), golpe: !!golpe, progresso: +progresso.toFixed(3) });
    medir();
    if (reduz) {
        // movimento reduzido: diamante pronto, sem picareta e sem rolagem presa
        feitos = N; alvo = N + 1; polido = 1; saidaPic = 1;
        passos.forEach(li => li.classList.add("on"));
        desenhar(performance.now());
        new ResizeObserver(() => { medir(); desenhar(performance.now()); }).observe(canvas);
        return;
    }
    new ResizeObserver(() => { medir(); if (!rodando) desenhar(performance.now()); }).observe(canvas);
    new IntersectionObserver(([e]) => {
        visivel = e.isIntersecting;
        if (!visivel) alcancar(0);
        else if (Math.min(alvo, N) - feitos > 1) alcancar(1);   // voltou de longe: só o último golpe anima
        ligar();
    }, { rootMargin: "100px" }).observe(canvas);
    addEventListener("scroll", lerRolagem, { passive: true });
    addEventListener("resize", lerRolagem);
    lerRolagem();
    desenhar(performance.now());
})();
