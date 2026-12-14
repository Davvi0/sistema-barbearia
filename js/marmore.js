// ============================================================
// NAVALHA — mármore animado nas outras áreas de pedra (fora o hero)
// Um único contexto WebGL desenha o mesmo shader do hero para cada superfície
// visível e copia o quadro para um <canvas> 2D dentro dela. Assim são várias
// manchas em movimento com o custo de um só contexto.
// • Cada superfície tem a sua semente: nenhuma fica igual à outra.
// • Só desenha o que está na tela, a ~30 fps e em baixa resolução.
// • Sem WebGL ou com movimento reduzido: fica a pedra estática do CSS.
// ============================================================
(function () {
    const reduz = matchMedia("(prefers-reduced-motion: reduce)");
    const glc = document.createElement("canvas");
    const gl = glc.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: true });
    if (!gl) return;

    const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
    const FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 uRes;
    uniform float uT;
    uniform vec2 uSeed;
    uniform float uZoom;

    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
        for (int i = 0; i < 5; i++){ v += a * noise(p); p = m * p; a *= 0.5; }
        return v;
    }
    void main(){
        vec2 n = gl_FragCoord.xy / uRes;
        vec2 uv = gl_FragCoord.xy / uRes.y * uZoom;
        float t = uT;
        vec2 p = vec2(uv.x * 1.05, uv.y * 2.4) + uSeed;
        p.x -= t * 0.055;
        vec2 q = vec2(fbm(p + vec2(0.0, t * 0.020)), fbm(p + vec2(5.2, 1.3) - t * 0.015));
        vec2 r = vec2(fbm(p + 3.2 * q + vec2(1.7, 9.2) + t * 0.018), fbm(p + 3.2 * q + vec2(8.3, 2.8)));
        float f = fbm(p + 2.6 * r);
        float stain = smoothstep(0.42, 0.92, f);
        float lines = abs(sin((f + r.y * 0.5) * 9.0));
        float vein = (1.0 - smoothstep(0.0, 0.05, lines)) * smoothstep(0.45, 0.85, length(r));

        vec3 deep = vec3(0.047, 0.063, 0.055);
        vec3 moss = vec3(0.118, 0.149, 0.129);
        vec3 sage = vec3(0.561, 0.639, 0.580);
        vec3 ink  = vec3(0.925, 0.918, 0.894);
        vec3 col = mix(deep, moss, smoothstep(0.15, 0.75, f));
        col = mix(col, vec3(0.20, 0.245, 0.215), stain * 0.65);
        col += sage * stain * stain * 0.09;
        col += sage * vein * 0.14;
        col += ink * pow(stain, 5.0) * 0.06;
        col += sage * 0.05 * smoothstep(0.9, 0.0, distance(n, vec2(0.85, 1.05)));
        vec2 c = n - 0.5;
        col *= 1.0 - dot(c, c) * 0.7;
        gl_FragColor = vec4(col, 1.0);
    }`;
    function sh(type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
        return s;
    }
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const uRes = U("uRes"), uT = U("uT"), uSeed = U("uSeed"), uZoom = U("uZoom");

    const ESCALA = 0.4;
    const alvos = [];   // { el, cv, ctx, w, h, zoom, seed, visivel }
    let semente = 3;

    function adicionar(host) {
        if (!host || host.querySelector(":scope > canvas.mrm")) return;
        const cv = document.createElement("canvas");
        cv.className = "mrm";
        cv.setAttribute("aria-hidden", "true");
        host.prepend(cv);
        const a = { el: host, cv, ctx: cv.getContext("2d", { alpha: false }), w: 0, h: 0, zoom: 1, seed: [semente * 7.31 % 50, semente * 3.17 % 50], visivel: false, pronto: false };
        semente++;
        alvos.push(a);
        medir(a);
        ro.observe(host);
        io.observe(host);
    }
    function medir(a) {
        const r = a.el.getBoundingClientRect();
        const w = Math.max(2, Math.round(r.width * ESCALA)), h = Math.max(2, Math.round(r.height * ESCALA));
        // escala do desenho fixa em px da tela: um cartão pequeno mostra um "pedaço" da pedra, não a pedra inteira encolhida
        a.zoom = Math.min(1.5, Math.max(0.3, r.height / 820));
        if (a.w !== w || a.h !== h) { a.w = w; a.h = h; a.cv.width = w; a.cv.height = h; a.pronto = false; }
    }

    const ro = new ResizeObserver(ents => ents.forEach(e => {
        const a = alvos.find(x => x.el === e.target);
        if (a) { medir(a); if (!rodando) pintar(a); }
    }));
    const io = new IntersectionObserver(ents => {
        ents.forEach(e => { const a = alvos.find(x => x.el === e.target); if (a) a.visivel = e.isIntersecting; });
        ligar();
    }, { rootMargin: "80px 0px" });

    let t = 40;
    function pintar(a) {
        if (!a.w || !a.h) return;
        if (glc.width < a.w || glc.height < a.h) {
            glc.width = Math.max(glc.width, a.w); glc.height = Math.max(glc.height, a.h);
        }
        gl.viewport(0, 0, a.w, a.h);
        gl.uniform2f(uRes, a.w, a.h);
        gl.uniform1f(uT, t % 3000);
        gl.uniform2f(uSeed, a.seed[0], a.seed[1]);
        gl.uniform1f(uZoom, a.zoom);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        // a área desenhada fica no canto inferior esquerdo do canvas WebGL
        a.ctx.drawImage(glc, 0, glc.height - a.h, a.w, a.h, 0, 0, a.w, a.h);
        if (!a.pronto) { a.pronto = true; a.cv.classList.add("on"); }
    }

    let rodando = false, ultimo = 0;
    function quadro(agora) {
        if (!rodando) return;
        requestAnimationFrame(quadro);
        const dt = agora - ultimo;
        if (dt < 32) return;
        ultimo = agora;
        t += Math.min(dt, 100) / 1000;
        alvos.forEach(a => { if (a.visivel && a.el.isConnected && a.el.offsetParent !== null) pintar(a); });
    }
    function ligar() {
        const algum = alvos.some(a => a.visivel);
        const deve = algum && !document.hidden && !reduz.matches;
        if (deve && !rodando) { rodando = true; ultimo = performance.now(); requestAnimationFrame(quadro); }
        if (!deve) rodando = false;
        // movimento reduzido: um quadro parado em cada superfície que aparecer
        if (reduz.matches) alvos.forEach(a => a.visivel && !a.pronto && pintar(a));
    }
    document.addEventListener("visibilitychange", ligar);
    reduz.addEventListener("change", ligar);
    glc.addEventListener("webglcontextlost", e => { e.preventDefault(); rodando = false; alvos.forEach(a => a.cv.classList.remove("on")); });

    // superfícies de pedra: seções, cartões, bilhete, retratos sem foto e fotos ainda vazias
    function procurar() {
        document.querySelectorAll(".stone:not(.hero)").forEach(el => {
            if (el.querySelector("img")) return;                       // retrato com foto real
            adicionar(el.classList.contains("shot") ? el.querySelector(".shot-img") : el);
        });
    }
    procurar();
    // a equipe e a galeria são montadas depois que o catálogo carrega
    let agendado = false;
    new MutationObserver(() => {
        if (agendado) return;
        agendado = true;
        setTimeout(() => { agendado = false; procurar(); }, 250);
    }).observe(document.body, { childList: true, subtree: true });
    window.NavalhaMarmore = { procurar };
})();
