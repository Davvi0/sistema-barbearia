// ============================================================
// NAVALHA — fundo do hero: mármore verde fluindo para o lado (WebGL)
// • Ruído com "domain warping": manchas que se deformam e veios finos de sálvia.
// • Renderiza em baixa resolução (é tudo suave) e a ~30 fps: leve no celular.
// • Pausa fora da tela e com a aba escondida. Movimento reduzido = um quadro parado.
// • Sem WebGL, fica a textura estática de pedra do CSS.
// ============================================================
(function () {
    const canvas = document.getElementById("heroBg");
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false });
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
    uniform vec2 uMouse;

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
        vec2 uv = gl_FragCoord.xy / uRes.y;
        float t = uT;
        // manchas alongadas na horizontal, correndo para a direita
        vec2 p = vec2(uv.x * 1.05, uv.y * 2.4);
        p.x -= t * 0.055;
        p += (uMouse - 0.5) * vec2(0.18, 0.10);

        vec2 q = vec2(fbm(p + vec2(0.0, t * 0.020)), fbm(p + vec2(5.2, 1.3) - t * 0.015));
        vec2 r = vec2(fbm(p + 3.2 * q + vec2(1.7, 9.2) + t * 0.018), fbm(p + 3.2 * q + vec2(8.3, 2.8)));
        float f = fbm(p + 2.6 * r);

        // manchas
        float stain = smoothstep(0.42, 0.92, f);
        // veios finos onde o campo deformado cruza alguns níveis
        float lines = abs(sin((f + r.y * 0.5) * 9.0));
        float vein = (1.0 - smoothstep(0.0, 0.05, lines)) * smoothstep(0.45, 0.85, length(r)) ;

        vec3 deep  = vec3(0.047, 0.063, 0.055);
        vec3 moss  = vec3(0.118, 0.149, 0.129);   // #1E2621
        vec3 sage  = vec3(0.561, 0.639, 0.580);   // #8FA394
        vec3 ink   = vec3(0.925, 0.918, 0.894);   // #ECEAE4

        vec3 col = mix(deep, moss, smoothstep(0.15, 0.75, f));
        col = mix(col, vec3(0.20, 0.245, 0.215), stain * 0.65);
        col += sage * stain * stain * 0.09;
        col += sage * vein * 0.14;
        col += ink * pow(stain, 5.0) * 0.06;

        // luz vinda do alto à direita, vinheta e fusão com o fundo da página embaixo
        vec2 n = gl_FragCoord.xy / uRes;
        col += sage * 0.05 * smoothstep(0.9, 0.0, distance(n, vec2(0.85, 1.05)));
        vec2 c = n - 0.5;
        col *= 1.0 - dot(c, c) * 0.85;
        col = mix(moss, col, smoothstep(0.0, 0.32, n.y));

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
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uT = gl.getUniformLocation(prog, "uT");
    const uMouse = gl.getUniformLocation(prog, "uMouse");

    const reduz = matchMedia("(prefers-reduced-motion: reduce)");
    // resolução interna: ~45% do tamanho na tela (o desenho é todo suave)
    const ESCALA = 0.45;
    function medir() {
        const r = canvas.getBoundingClientRect();
        const w = Math.max(2, Math.round(r.width * ESCALA)), h = Math.max(2, Math.round(r.height * ESCALA));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w; canvas.height = h;
            gl.viewport(0, 0, w, h);
            gl.uniform2f(uRes, w, h);
        }
    }

    // mouse com atraso suave (só em mouse de verdade)
    const alvo = { x: 0.5, y: 0.5 }, mouse = { x: 0.5, y: 0.5 };
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
        addEventListener("pointermove", e => { alvo.x = e.clientX / innerWidth; alvo.y = 1 - e.clientY / innerHeight; }, { passive: true });
    }

    // começa num ponto "bonito" do fluxo e só some/aparece com o CSS
    let t = 40, ultimo = 0, visivel = true, rodando = false, primeiro = true;
    function desenhar() {
        mouse.x += (alvo.x - mouse.x) * 0.04;
        mouse.y += (alvo.y - mouse.y) * 0.04;
        gl.uniform1f(uT, t % 3000);
        gl.uniform2f(uMouse, mouse.x, mouse.y);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (primeiro) { primeiro = false; canvas.classList.add("on"); }
    }
    function quadro(agora) {
        if (!rodando) return;
        requestAnimationFrame(quadro);
        const dt = agora - ultimo;
        if (dt < 32) return;                // ~30 fps é suficiente para um fluxo lento
        ultimo = agora;
        t += Math.min(dt, 100) / 1000;
        desenhar();
    }
    function ligar() {
        const deve = visivel && !document.hidden && !reduz.matches;
        if (deve && !rodando) { rodando = true; ultimo = performance.now(); requestAnimationFrame(quadro); }
        if (!deve) rodando = false;
    }

    medir(); desenhar();
    new ResizeObserver(() => { medir(); if (!rodando) desenhar(); }).observe(canvas);
    new IntersectionObserver(([e]) => { visivel = e.isIntersecting; ligar(); }).observe(canvas);
    document.addEventListener("visibilitychange", ligar);
    reduz.addEventListener("change", () => { ligar(); desenhar(); });
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); rodando = false; canvas.classList.remove("on"); });
    ligar();
})();
