/* 🎬 Modo Abertura: uma abertura de anime montada na hora com a ficha do personagem.
   Linguagem de cinema: faixas pretas, grão de filme, câmera que mira no rosto, cortes na batida,
   carga antes dos clímax, impact frame no golpe especial, transformação e um final em pôster.
   Quem chama (index.html) entrega os dados prontos e o relógio da música; aqui só tem a animação. */
(function () {
    'use strict';
    const { escapeHtml, reducedMotion } = Codex;

    // shot = segundos que cada plano fica na tela; shots = a "decupagem" de câmera de cada estilo
    const STYLES = {
        heroi: { label: 'Herói', shot: 1.1, motion: 'spark', serif: false,
            shots: ['slam', 'panL', 'face', 'pull', 'dutch', 'tilt', 'eyes', 'panR', 'split', 'push'] },
        vilao: { label: 'Vilão', shot: 1.7, motion: 'drift', serif: true,
            shots: ['tilt', 'eyes', 'pull', 'face', 'panR', 'dutch', 'split', 'push'] },
        cosmico: { label: 'Cósmico', shot: 2.6, motion: 'twinkle', serif: true,
            shots: ['pull', 'tilt', 'panL', 'face', 'push', 'panR', 'eyes'] },
        calamidade: { label: 'Calamidade', shot: 0.85, motion: 'ember', serif: false,
            shots: ['slam', 'face', 'dutch', 'eyes', 'split', 'panL', 'slam', 'tilt', 'push'] }
    };
    const ELEMENT_FX = {
        gelo: { color: '#c8f3ff', motion: 'fall' },
        fogo: { color: '#ff8a3d', motion: 'ember' },
        raio: { color: '#ffe36b', motion: 'spark' },
        sombra: { color: '#a58bff', motion: 'drift' },
        cosmos: { color: '#d6c8ff', motion: 'twinkle' },
        natureza: { color: '#9be58a', motion: 'fall' }
    };
    const INTRO_END = 3.6;     // fim da abertura em preto (título)
    const ULT_LEN = 3;         // golpe especial na tela
    const BUILD = 1.8;         // carga antes de cada clímax (golpe, transformação, final)
    const LINE_LEN = 2.6;
    const CREDIT_LEN = 3.6;
    const BARS = { closed: '50%', cine: '11%', wide: '19%', open: '0%' };
    const CALM_SHOTS = ['push', 'pull', 'panL', 'panR'];
    const BUILD_SHOTS = ['face', 'slam', 'eyes', 'dutch'];
    const LAYOUTS = ['low', 'left', 'right', 'center'];
    // zoom dos planos que miram no rosto
    const AIM = { face: 2.1, eyes: 2.7, slam: 1.25 };
    // foto em pé numa tela deitada, sem foco marcado: o corte perderia o rosto.
    // Então a foto aparece inteira, enquadrada, com ela mesma desfocada no fundo (como em edição de trailer).
    const FRAME_FOR = { face: 'frameC', eyes: 'frameL', slam: 'frameC', dutch: 'frameR', push: 'frameL', panL: 'frameL', panR: 'frameR', pull: 'frameC' };

    // Estilo automático pela ficha
    function autoStyle(ch) {
        const p = ch.profile || {};
        if (ch.rarity === 'calamidades') return 'calamidade';
        if (/vil[aã]o/i.test(p.alinhamento || '')) return 'vilao';
        if (ch.element === 'cosmos' || /planeta|estrela|gal[aá]xia|universo|multiverso/i.test(p.escala || '')) return 'cosmico';
        if (ch.element === 'sombra') return 'vilao';
        return 'heroi';
    }

    function parseFocus(f) {
        const m = String(f || '').match(/^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/);
        return m ? { x: Math.min(100, Number(m[1])), y: Math.min(100, Number(m[2])), known: true } : { x: 50, y: 20, known: false };
    }
    // aceita "url" ou { src, focus: "50% 20%" }
    function toShot(s) {
        if (typeof s === 'string') return s ? { src: s, ...parseFocus('') } : null;
        return s && s.src ? { src: s.src, ...parseFocus(s.focus) } : null;
    }

    // tamanho de cada foto (para saber se ela é bem mais "em pé" que a tela)
    const sizes = new Map();
    function preload(srcs, timeout) {
        return Promise.race([
            Promise.all(srcs.map(src => new Promise(res => {
                const img = new Image();
                img.onload = () => { sizes.set(src, { w: img.naturalWidth, h: img.naturalHeight }); res(); };
                img.onerror = res;
                img.src = src;
            }))),
            new Promise(res => setTimeout(res, timeout))
        ]);
    }

    // Grão de filme: um ladrilho de ruído feito uma vez só
    let grainUrl = '';
    function grainTexture() {
        if (grainUrl) return grainUrl;
        try {
            const c = document.createElement('canvas');
            c.width = c.height = 160;
            const g = c.getContext('2d');
            const d = g.createImageData(160, 160);
            for (let i = 0; i < d.data.length; i += 4) {
                const v = (Math.random() * 255) | 0;
                d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
                d.data[i + 3] = 255;
            }
            g.putImageData(d, 0, 0);
            grainUrl = c.toDataURL('image/png');
        } catch { grainUrl = ''; }
        return grainUrl;
    }

    // Texto quebrado em letras (palavras não se partem no meio)
    function lettersHtml(text) {
        let i = 0;
        return String(text || '').trim().split(/\s+/).filter(Boolean).map(word =>
            `<span class="op-word">${Array.from(word).map(ch => `<span class="op-ch" style="--i:${i++}">${escapeHtml(ch)}</span>`).join('')}</span>`
        ).join(' ');
    }
    // Texto quebrado em palavras que sobem de dentro de uma máscara
    function wordsHtml(text) {
        return String(text || '').trim().split(/\s+/).filter(Boolean)
            .map((w, i) => `<span class="op-w"><span style="--i:${i}">${escapeHtml(w)}</span></span>`).join(' ');
    }
    function splitCredit(c) {
        if (c && typeof c === 'object') return { role: String(c.role || ''), text: String(c.text || '') };
        const s = String(c || '');
        const i = s.indexOf(': ');
        return i > 0 ? { role: s.slice(0, i), text: s.slice(i + 2) } : { role: '', text: s };
    }
    // duração de plano musical: 1, 2, 4 ou 8 batidas, nunca abaixo de 0,4 s
    function beatsFor(target, period) {
        let best = 1;
        [1, 2, 4, 8].forEach(n => { if (Math.abs(Math.log2(n * period / target)) < Math.abs(Math.log2(best * period / target))) best = n; });
        while (best * period < 0.4 && best < 16) best *= 2;
        return best;
    }

    let active = null;

    /**
     * o = {
     *   name, title (nome curto), subtitle, emoji, element, color, style ('' = automático), character,
     *   lines: [], credits: ['Papel: texto'], song, ultimate: { name, kicker, fromForm } | null,
     *   baseImages: [url | { src, focus }], form: { name, images: [...], color, rarity, rankFrom, rankTo } | null,
     *   finale: { image, focus, rank: { rank, color, hidden }, power, label },
     *   transformAt, rankAt (segundos da abertura ou null),
     *   beat: { period, first } | null, getTime: () => segundos | null, hasMusic,
     *   onReplay, onClose, returnFocus
     * }
     */
    // 🎞️ Transições de cinema (WebGL): no corte, o plano que sai é "fotografado" e
    // estilhaça (vidro), vira fumaça ou queima com borda em brasa, revelando o plano novo por baixo.
    const TRANS_VS = "attribute vec2 aPos;\nattribute vec2 aCen;\nattribute float aRnd;\nuniform vec4 uRect;\nuniform vec2 uRes;\nuniform mediump float uP, uMode;\nvarying vec2 vUv;\nvarying float vA;\nvoid main() {\n    vec2 q = aPos;\n    float a = 1.0;\n    if (uMode < 0.5) {\n        // estilhaçar: cada caco sai voando do centro, gira e vem para a câmera\n        vec2 d = aCen - vec2(0.5, 0.47);\n        float delay = length(d) * 0.35 + aRnd * 0.18;\n        float p = clamp((uP - delay) / 0.62, 0.0, 1.0);\n        float e = p * p;\n        vec2 local = (aPos - aCen) * (p > 0.0 ? 0.965 : 1.0);\n        float ang = (aRnd - 0.5) * 7.0 * e;\n        local = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * local * (1.0 + e * 1.6);\n        q = aCen + local + normalize(d + 0.0001) * e * (0.6 + aRnd * 0.9) + vec2(0.0, e * e * 0.5);\n        a = 1.0 - smoothstep(0.55, 1.0, p);\n    }\n    vUv = aPos;\n    vA = a;\n    vec2 px = uRect.xy + q * uRect.zw;\n    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);\n}";
    const TRANS_FS = "precision mediump float;\nvarying vec2 vUv;\nvarying float vA;\nuniform sampler2D uImg;\nuniform vec4 uCrop;\nuniform float uP, uMode, uSat, uCon;\nuniform vec3 uColor;\nuniform vec2 uAsp;\nfloat hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat noise(vec2 p) {\n    vec2 i = floor(p), f = fract(p);\n    vec2 w = f * f * (3.0 - 2.0 * f);\n    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);\n}\nfloat fbm(vec2 p) {\n    float v = 0.0, a = 0.5;\n    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.07 + vec2(1.3, 7.1); a *= 0.5; }\n    return v;\n}\nvec3 grade(vec3 c) {\n    float l = dot(c, vec3(0.299, 0.587, 0.114));\n    c = mix(vec3(l), c, uSat);\n    return clamp((c - 0.5) * uCon + 0.5, 0.0, 1.0);\n}\nvoid main() {\n    vec2 uv = vUv;\n    vec2 sp = vUv * uAsp;\n    float alpha = vA;\n    vec3 glow = vec3(0.0);\n    float dark = 0.0;\n    if (uMode > 0.5 && uMode < 1.5) {\n        // fumaça: a imagem se desfaz em fumaça que sobe\n        float n = fbm(sp * 3.0 + vec2(0.0, uP * 1.5));\n        uv += vec2(n - 0.5, -abs(n - 0.3)) * uP * 0.22;\n        float th = uP * 1.35 - 0.2;\n        float v = n + (1.0 - vUv.y) * 0.25;\n        alpha *= smoothstep(th, th + 0.22, v);\n        glow = mix(vec3(0.6), uColor, 0.4) * smoothstep(0.25, 0.0, abs(v - th - 0.08)) * 0.35 * (1.0 - uP);\n    } else if (uMode > 1.5) {\n        // queimar: buracos de fogo que se abrem e comem a imagem, com borda em brasa\n        float n = fbm(sp * 2.6);\n        float th = uP * 1.25 - 0.1;\n        float v = n * 0.8 + (1.0 - length((vUv - vec2(0.5, 0.6)) * uAsp) / max(uAsp.x, uAsp.y)) * 0.35;\n        v = 1.0 - v;\n        float edge = v - th;\n        alpha *= smoothstep(0.0, 0.015, edge);\n        float band = smoothstep(0.09, 0.0, edge) * step(0.0, edge);\n        glow = mix(uColor, vec3(1.0, 0.85, 0.5), 0.35) * band * 2.2 + vec3(1.0, 0.3, 0.05) * smoothstep(0.2, 0.0, edge) * 0.4;\n        uv += vec2(0.0, -0.01) * smoothstep(0.2, 0.0, edge);\n        dark = 0.75 * smoothstep(0.25, 0.0, edge);\n    }\n    vec3 c = grade(texture2D(uImg, uCrop.xy + clamp(uv, 0.0, 1.0) * uCrop.zw).rgb);\n    c *= 1.0 - dark;\n    gl_FragColor = vec4(c * alpha + glow * min(1.0, alpha + 0.6), min(1.0, alpha + max(glow.r, max(glow.g, glow.b))));\n}";
    const TRANS_MODES = { estilhacar: 0, fumaca: 1, queimar: 2 };
    const TRANS_FOR_ELEMENT = { gelo: 'estilhacar', raio: 'estilhacar', fogo: 'queimar', sombra: 'fumaca', cosmos: 'fumaca', natureza: 'fumaca' };
    const TRANS_FOR_STYLE = { heroi: 'estilhacar', vilao: 'fumaca', cosmico: 'fumaca', calamidade: 'queimar' };
    const GRADE = { heroi: [1.15, 1.06], vilao: [0.75, 1.25], calamidade: [1.25, 1.25], cosmico: [1.15, 1.05] };
    function makeTransitions(stage) {
        const cv = document.createElement('canvas');
        cv.className = 'op-trans';
        cv.setAttribute('aria-hidden', 'true');
        let gl = null;
        try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true }); } catch {}
        if (!gl) return null;
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (console.warn('transição:', gl.getShaderInfoLog(s)), null); };
        const vs = sh(gl.VERTEX_SHADER, TRANS_VS), fs = sh(gl.FRAGMENT_SHADER, TRANS_FS);
        if (!vs || !fs) return null;
        const prog = gl.createProgram();
        gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('transição:', gl.getProgramInfoLog(prog)); return null; }
        gl.useProgram(prog);
        // malha de cacos: grade com cada célula partida em 2 triângulos (cortes irregulares)
        const NX = 14, NY = 18, v = [];
        let seed = 7;
        const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
        const jit = [];
        for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
            const edge = x === 0 || y === 0 || x === NX || y === NY;
            jit.push([(x + (edge ? 0 : (rnd() - 0.5) * 0.7)) / NX, (y + (edge ? 0 : (rnd() - 0.5) * 0.7)) / NY]);
        }
        const P = (x, y) => jit[y * (NX + 1) + x];
        const tri = (a, b, c) => {
            const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, r = rnd();
            [a, b, c].forEach(p => v.push(p[0], p[1], cx, cy, r));
        };
        for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
            const a = P(x, y), b = P(x + 1, y), c = P(x + 1, y + 1), d = P(x, y + 1);
            if (rnd() < 0.5) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
        const attr = (n, size, off) => { const l = gl.getAttribLocation(prog, n); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 20, off * 4); };
        attr('aPos', 2, 0); attr('aCen', 2, 2); attr('aRnd', 1, 4);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const U = n => gl.getUniformLocation(prog, n);
        const u = { rect: U('uRect'), res: U('uRes'), p: U('uP'), mode: U('uMode'), crop: U('uCrop'), sat: U('uSat'), con: U('uCon'), color: U('uColor'), asp: U('uAsp') };
        gl.uniform1i(U('uImg'), 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        stage.after(cv);
        let raf = 0, dead = false;
        const W = () => cv.clientWidth || window.innerWidth, H = () => cv.clientHeight || window.innerHeight;
        function clear() { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); cv.classList.remove('is-on'); }
        return {
            // img: o <img> do plano que está saindo
            run(img, mode, color, gradeVals, dur) {
                if (dead || !img || !img.complete || !img.naturalWidth) return false;
                const r = img.getBoundingClientRect(), s = cv.getBoundingClientRect();
                if (!r.width || !r.height) return false;
                try { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); }
                catch { return false; } // imagem de outro site sem permissão: corte normal
                cancelAnimationFrame(raf);
                const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
                cv.width = Math.round(W() * dpr); cv.height = Math.round(H() * dpr);
                gl.viewport(0, 0, cv.width, cv.height);
                // recorte igual ao object-fit: cover + object-position do <img>
                const bw = img.offsetWidth || r.width, bh = img.offsetHeight || r.height;
                const iw = img.naturalWidth, ih = img.naturalHeight;
                const k = Math.max(bw / iw, bh / ih), vw = bw / k, vh = bh / k;
                const pos = getComputedStyle(img).objectPosition.split(' ').map(x => x.endsWith('%') ? parseFloat(x) / 100 : 0.5);
                const ox = (iw - vw) * (pos[0] ?? 0.5), oy = (ih - vh) * (pos[1] ?? 0.5);
                gl.uniform4f(u.crop, ox / iw, oy / ih, vw / iw, vh / ih);
                gl.uniform4f(u.rect, (r.left - s.left) * dpr, (r.top - s.top) * dpr, r.width * dpr, r.height * dpr);
                gl.uniform2f(u.res, cv.width, cv.height);
                gl.uniform2f(u.asp, r.width / Math.max(r.width, r.height), r.height / Math.max(r.width, r.height));
                gl.uniform1f(u.mode, TRANS_MODES[mode] || 0);
                const m = /^#?([0-9a-f]{6})$/i.exec(String(color || ''));
                const n = m ? parseInt(m[1], 16) : 0xffffff;
                gl.uniform3f(u.color, (n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255);
                gl.uniform1f(u.sat, gradeVals[0]);
                gl.uniform1f(u.con, gradeVals[1]);
                const t0 = performance.now();
                cv.classList.add('is-on');
                const step = now => {
                    if (dead) return;
                    const p = Math.min(1, (now - t0) / (dur * 1000));
                    gl.uniform1f(u.p, p);
                    gl.clearColor(0, 0, 0, 0);
                    gl.clear(gl.COLOR_BUFFER_BIT);
                    gl.drawArrays(gl.TRIANGLES, 0, v.length / 5);
                    if (p < 1) raf = requestAnimationFrame(step); else clear();
                };
                step(t0);
                return true;
            },
            stop() { cancelAnimationFrame(raf); clear(); },
            destroy() { dead = true; cancelAnimationFrame(raf); const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); cv.remove(); }
        };
    }

    function play(o) {
        if (active) active.close();
        const styleKey = STYLES[o.style] ? o.style : autoStyle(o.character || {});
        const style = STYLES[styleKey];
        const calm = reducedMotion.matches;
        const fx = ELEMENT_FX[o.element] || { color: o.color || '#ffffff', motion: style.motion };
        const motion = styleKey === 'calamidade' ? 'ember' : fx.motion;
        const fxColor = styleKey === 'calamidade' ? '#ff4a3d' : fx.color;

        const baseShots = (o.baseImages || []).map(toShot).filter(Boolean);
        const formShots = o.form ? (o.form.images || []).map(toShot).filter(Boolean) : [];
        const finaleShot = toShot(o.finale.image ? { src: o.finale.image, focus: o.finale.focus } : null);
        const firstPool = baseShots.length ? baseShots : (finaleShot ? [finaleShot] : []);

        // ---------- linha do tempo ----------
        const hasForm = formShots.length > 0;
        let transformAt = hasForm ? (Number(o.transformAt) > 0 ? Number(o.transformAt) : 22) : null;
        if (transformAt !== null) transformAt = Math.max(INTRO_END + BUILD + 4, transformAt);
        let finalAt = Number(o.rankAt) > 0 ? Number(o.rankAt) : (hasForm ? transformAt + 13 : 26);
        finalAt = Math.max(finalAt, (transformAt || INTRO_END) + BUILD + 5);

        // golpe especial: depois da transformação se for golpe da forma, senão antes (ou no meio, sem forma)
        const ultFits = at => at >= INTRO_END + BUILD + 0.5 && at + ULT_LEN <= finalAt - BUILD - 0.5 &&
            (transformAt === null || at + ULT_LEN <= transformAt - BUILD - 0.2 || at - BUILD >= transformAt + 2.5);
        let ultAt = null;
        if (o.ultimate && o.ultimate.name) {
            const before = transformAt - BUILD - ULT_LEN - 0.3, after = transformAt + 4;
            const options = hasForm
                ? (o.ultimate.fromForm ? [after, before] : [before, after])
                : [finalAt - BUILD - ULT_LEN - 4, (INTRO_END + finalAt - ULT_LEN) / 2];
            const found = options.find(ultFits);
            ultAt = found === undefined ? null : found;
        }
        const builds = [ultAt, transformAt, finalAt]
            .filter(v => typeof v === 'number')
            .map(at => ({ from: at - BUILD, to: at }));

        const realBeat = Boolean(o.beat && o.beat.period > 0);
        const period = realBeat ? o.beat.period : 0;
        const first = realBeat ? (o.beat.first || 0) : 0;
        const cutLen = calm ? (realBeat ? period * beatsFor(3.5, period) : 3.5)
            : realBeat ? period * beatsFor(style.shot, period) : style.shot;
        const fastLen = calm ? cutLen : realBeat ? Math.max(period * beatsFor(0.42, period), cutLen / 2) : Math.max(0.42, cutLen / 2);

        // frases espalhadas na montagem, longe dos clímax, sem uma encavalar na outra
        const blocked = [];
        if (ultAt !== null) blocked.push([ultAt - BUILD - 0.2, ultAt + ULT_LEN + 0.3]);
        if (transformAt !== null) blocked.push([transformAt - BUILD - 0.2, transformAt + 2.5]);
        const lines = (o.lines || []).map(s => String(s || '').trim()).filter(Boolean).slice(0, 8);
        const lineTimes = [];
        if (lines.length) {
            const from = INTRO_END + 1, to = finalAt - BUILD - 0.4;
            const step = Math.max(LINE_LEN + 0.4, (to - from) / lines.length);
            let cursor = from;
            lines.forEach((text, i) => {
                let at = Math.max(from + step * i + 0.3, cursor);
                for (let k = 0; k < 3; k++) blocked.forEach(([a, b]) => { if (at < b && at + LINE_LEN > a) at = b; });
                if (at + LINE_LEN <= to) {
                    lineTimes.push({ at, text, layout: LAYOUTS[lineTimes.length % LAYOUTS.length] });
                    cursor = at + LINE_LEN + 0.3;
                }
            });
        }
        const credits = (o.credits || []).filter(Boolean).map(splitCredit).filter(c => c.text);
        const ult = o.ultimate && o.ultimate.name ? o.ultimate : null;

        // ---------- tela ----------
        const el = document.createElement('div');
        el.className = `op op-${styleKey}${style.serif ? ' op-serif' : ''}${calm ? ' is-calm' : ''}`;
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', `Abertura de ${o.name}`);
        el.style.setProperty('--op-color', o.color || '#4ecdc4');
        el.style.setProperty('--op-fx', fxColor);
        const grain = grainTexture();
        if (grain) el.style.setProperty('--grain', `url("${grain}")`);
        if (finaleShot) { el.style.setProperty('--ffx', `${finaleShot.x}%`); el.style.setProperty('--ffy', `${finaleShot.y}%`); }
        el.innerHTML = `
            <div class="op-stage" aria-hidden="true"><div class="op-shot"></div><div class="op-shot"></div></div>
            <div class="op-grade" aria-hidden="true"></div>
            <div class="op-leak" aria-hidden="true"></div>
            <canvas class="op-fx" aria-hidden="true"></canvas>
            <div class="op-vignette" aria-hidden="true"></div>
            <div class="op-grain" aria-hidden="true"></div>
            <div class="op-impact" aria-hidden="true"></div>
            <p class="op-line" aria-live="polite"></p>
            <div class="op-ult" aria-hidden="true">
                <span class="op-ult-kicker">${escapeHtml((ult && ult.kicker) || 'Golpe especial')}</span>
                <b class="op-ult-name">${lettersHtml(ult ? ult.name : '')}</b>
                <span class="op-ult-slash"></span>
            </div>
            <div class="op-final">
                <div class="op-final-art" aria-hidden="true">${o.finale.image ? `<img src="${escapeHtml(o.finale.image)}" alt="">` : `<span>${escapeHtml(o.emoji || '👤')}</span>`}</div>
                <div class="op-final-info">
                    <p class="op-final-label">${escapeHtml(o.finale.label || '')}</p>
                    <h2 class="op-name" aria-label="${escapeHtml(o.name)}">${lettersHtml(o.name)}</h2>
                    <span class="op-final-rule" aria-hidden="true"></span>
                    <div class="op-rank" style="--rank-color: ${escapeHtml(o.finale.rank.color)}"><b>${escapeHtml(o.finale.rank.rank)}</b><span>Rank</span></div>
                    <p class="op-power">Poder <b>0</b></p>
                    ${o.song ? `<p class="op-final-foot"><span aria-hidden="true">♪</span> ${escapeHtml(o.song)}</p>` : ''}
                </div>
            </div>
            <div class="op-bar op-bar-top" aria-hidden="true"></div>
            <div class="op-bar op-bar-bottom" aria-hidden="true"><p class="op-credit"><span class="op-credit-role"></span><span class="op-credit-text"></span></p></div>
            <div class="op-intro" aria-hidden="true">
                <p class="op-kicker">Character Codex apresenta</p>
                <span class="op-beam"></span>
                <h2 class="op-title">${lettersHtml(o.title || o.name)}</h2>
                ${o.subtitle ? `<p class="op-sub">${escapeHtml(o.subtitle)}</p>` : ''}
            </div>
            <p class="op-wait" hidden>Carregando música…</p>
            <div class="op-flash" aria-hidden="true"></div>
            <div class="op-controls">
                <button type="button" class="op-btn" data-op="skip">Pular <span aria-hidden="true">⏭</span></button>
                <button type="button" class="op-btn" data-op="close" aria-label="Fechar abertura">✕</button>
            </div>
            <div class="op-end" hidden>
                <button type="button" class="op-btn op-btn-main" data-op="replay"><span aria-hidden="true">↻</span> Ver de novo</button>
                <button type="button" class="op-btn" data-op="close">Fechar</button>
            </div>`;
        document.body.appendChild(el);
        document.documentElement.classList.add('op-open');

        const $ = sel => el.querySelector(sel);
        const shots = [...el.querySelectorAll('.op-shot')];
        const trans = calm ? null : makeTransitions($('.op-stage'));
        const transKind = TRANS_FOR_ELEMENT[o.element] || TRANS_FOR_STYLE[styleKey] || 'estilhacar';
        let nextTrans = null, lastTransT = -9;
        const lineEl = $('.op-line'), creditEl = $('.op-credit'), waitEl = $('.op-wait');
        const powerEl = $('.op-power b');

        // variáveis de CSS só são gravadas quando mudam (menos trabalho por quadro)
        const vars = {};
        function setVar(name, value) { if (vars[name] !== value) { vars[name] = value; el.style.setProperty(name, value); } }
        function setClass(cls, on) { if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }

        // ---------- efeitos no canvas: partículas, linhas de velocidade, ondas de choque ----------
        const canvas = $('.op-fx');
        const ctx = canvas.getContext('2d');
        let W = 0, H = 0, dpr = 1;
        function fit() {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = window.innerWidth; H = window.innerHeight;
            canvas.width = W * dpr; canvas.height = H * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        fit();
        window.addEventListener('resize', fit);
        const parts = Array.from({ length: calm ? 26 : 80 }, () => ({
            x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2,
            v: 0.02 + Math.random() * 0.06, a: Math.random() * Math.PI * 2, tw: Math.random() * 6
        }));
        const rays = Array.from({ length: 110 }, () => ({
            a: Math.random() * Math.PI * 2, w: 0.003 + Math.random() * 0.011, r0: 0.22 + Math.random() * 0.4, ph: Math.random()
        }));
        let rings = [];
        let burst = 0;
        function respawnEdge(p) {
            const side = (Math.random() * 4) | 0;
            p.x = side === 0 ? 0 : side === 1 ? 1 : Math.random();
            p.y = side === 2 ? 0 : side === 3 ? 1 : Math.random();
        }
        function drawParts(dt, t, converge) {
            ctx.fillStyle = fxColor;
            const speed = (calm ? 0.35 : 1) * (1 + burst * 6);
            parts.forEach(p => {
                if (converge > 0) {
                    const dx = 0.5 - p.x, dy = 0.46 - p.y;
                    const pull = dt * (0.6 + converge * 3.4);
                    p.x += dx * pull; p.y += dy * pull;
                    if (dx * dx + dy * dy < 0.002) respawnEdge(p);
                } else if (motion === 'fall') { p.y += p.v * dt * speed; p.x += Math.sin(t + p.a) * 0.0006 * speed; }
                else if (motion === 'ember') { p.y -= p.v * dt * speed * 1.4; p.x += Math.sin(t * 2 + p.a) * 0.001 * speed; }
                else if (motion === 'drift') { p.x += Math.cos(p.a + t * 0.3) * p.v * dt * 0.5 * speed; p.y += Math.sin(p.a + t * 0.2) * p.v * dt * 0.4 * speed; }
                else if (motion === 'spark') { p.x += Math.cos(p.a) * p.v * dt * 1.6 * speed; p.y += Math.sin(p.a) * p.v * dt * 1.6 * speed; }
                else { p.y -= p.v * dt * 0.15 * speed; }
                if (p.y > 1.05) p.y = -0.05; if (p.y < -0.05) p.y = 1.05;
                if (p.x > 1.05) p.x = -0.05; if (p.x < -0.05) p.x = 1.05;
                ctx.globalAlpha = motion === 'twinkle' ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + p.tw)) : 0.75;
                ctx.beginPath();
                ctx.arc(p.x * W, p.y * H, p.r * (converge > 0 ? 1.3 : 1), 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.globalAlpha = 1;
            burst = Math.max(0, burst - dt * 1.5);
        }
        // linhas de velocidade de anime: cunhas finas da borda para o centro, o meio fica limpo
        function drawRays(t, power, inward) {
            if (power < 0.02) return;
            const cx = W / 2, cy = H * 0.46, R = Math.hypot(W, H) * 0.62;
            ctx.fillStyle = '#fff';
            rays.forEach(r => {
                const flick = Math.sin(t * 31 + r.ph * 40);
                if (flick < -0.25) return;
                const travel = inward ? 1 - ((t * 1.6 + r.ph) % 1) : 0.5 + 0.5 * Math.sin(t * 8 + r.ph * 9);
                const inner = R * (r.r0 + travel * 0.22);
                ctx.globalAlpha = Math.max(0, power * (0.25 + 0.55 * flick));
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(r.a) * inner, cy + Math.sin(r.a) * inner);
                ctx.lineTo(cx + Math.cos(r.a - r.w) * R, cy + Math.sin(r.a - r.w) * R);
                ctx.lineTo(cx + Math.cos(r.a + r.w) * R, cy + Math.sin(r.a + r.w) * R);
                ctx.closePath();
                ctx.fill();
            });
            ctx.globalAlpha = 1;
        }
        function ring(x, y, color, max) {
            if (!calm) rings.push({ x, y, color, max: max || Math.hypot(W, H) * 0.55, t: 0 });
        }
        function drawRings(dt) {
            rings = rings.filter(r => (r.t += dt) < 0.9);
            rings.forEach(r => {
                const k = r.t / 0.9;
                ctx.strokeStyle = r.color;
                ctx.globalAlpha = (1 - k) * 0.9;
                ctx.lineWidth = 2 + 12 * (1 - k);
                ctx.beginPath();
                ctx.arc(r.x, r.y, r.max * (1 - Math.pow(1 - k, 3)), 0, Math.PI * 2);
                ctx.stroke();
            });
            ctx.globalAlpha = 1;
        }

        // ---------- câmera e cortes ----------
        let shotIdx = 0, kindIdx = 0, imgIdx = -1, pool = firstPool, lastKey = '', cutT = -9, forceKind = null;
        // mira o rosto (ponto de foco) no centro da tela, sem deixar sobrar borda preta
        function aim(cam, img, shot, zoom) {
            const iw = img.naturalWidth, ih = img.naturalHeight;
            const w = cam.clientWidth, h = cam.clientHeight;
            if (!iw || !ih || !w || !h) return;
            const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
            const ox = (w - dw) * shot.x / 100, oy = (h - dh) * shot.y / 100;
            const fx = ox + dw * shot.x / 100, fy = oy + dh * shot.y / 100;
            const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
            const left = fx + zoom * (ox - fx), right = fx + zoom * (ox + dw - fx);
            const top = fy + zoom * (oy - fy), bottom = fy + zoom * (oy + dh - fy);
            const tx = clamp(w / 2 - fx, w - right, -left);
            const ty = clamp(h * 0.47 - fy, h - bottom, -top);
            cam.style.setProperty('--ox', `${fx.toFixed(1)}px`);
            cam.style.setProperty('--oy', `${fy.toFixed(1)}px`);
            cam.style.setProperty('--tx', `${tx.toFixed(1)}px`);
            cam.style.setProperty('--ty', `${ty.toFixed(1)}px`);
        }
        function cut(t, kind, len, only) {
            const list = only ? [only] : pool;
            if (!list.length) return;
            if (!kind) kind = calm ? CALM_SHOTS[kindIdx++ % CALM_SHOTS.length] : style.shots[kindIdx++ % style.shots.length];
            const main = only || list[imgIdx = (imgIdx + 1) % list.length];
            const size = sizes.get(main.src);
            const tall = Boolean(size && W && H && (size.h / size.w) / (H / W) > 1.3);
            if (!main.known) {
                // sem ponto de foco marcado não dá para saber onde está o rosto: nada de zoom forte às cegas
                if (tall && FRAME_FOR[kind]) kind = FRAME_FOR[kind];
                else if (kind === 'eyes' || kind === 'face') kind = 'push';
            }
            const layer = shots[shotIdx = 1 - shotIdx];
            const old = shots[1 - shotIdx];
            // 🎞️ transição de cinema: só em planos simples (uma imagem), e nunca duas em menos de 2,5 s
            if (trans && t - lastTransT > 2.5 && old.classList.contains('is-on')) {
                const mode = nextTrans || (Math.random() < 0.22 ? transKind : null);
                const imgs = old.querySelectorAll('img');
                if (mode && imgs.length === 1 && old.querySelector('.op-cam')) {
                    const dur = mode === 'estilhacar' ? 1.0 : mode === 'queimar' ? 1.15 : 1.25;
                    if (trans.run(imgs[0], mode, fxColor, GRADE[styleKey] || [1, 1], Math.min(dur, Math.max(0.7, len * 0.95)))) lastTransT = t;
                }
            }
            nextTrans = null;
            layer.className = `op-shot k-${kind}`;
            layer.style.setProperty('--d', `${Math.min(10, Math.max(1.1, len * 1.7)).toFixed(2)}s`);
            layer.style.setProperty('--fx', `${main.x}%`);
            layer.style.setProperty('--fy', `${tall && !main.known ? 30 : main.y}%`);
            if (kind.startsWith('frame')) {
                layer.style.setProperty('--ar', size ? String(size.w / size.h) : '0.7');
                layer.innerHTML = '<div class="op-fill"><img alt=""></div><div class="op-cam"><img alt=""></div>';
                layer.querySelectorAll('img').forEach(img => { img.src = main.src; });
            } else if (kind === 'split') {
                const picks = [0, 1, 2].map(i => list[(imgIdx + i) % list.length] || main);
                layer.innerHTML = picks.map((p, i) => `<div class="op-panel" style="--i:${i}; --fx:${p.x}%; --fy:${p.y}%"><img alt=""></div>`).join('');
                layer.querySelectorAll('img').forEach((img, i) => { img.src = picks[i].src; });
            } else {
                layer.innerHTML = '<div class="op-cam"><img alt=""></div>';
                const cam = layer.firstChild, img = cam.firstChild;
                img.src = main.src;
                if (AIM[kind]) {
                    const zoom = AIM[kind];
                    layer.style.setProperty('--zf', String(zoom));
                    const go = () => aim(cam, img, main, zoom);
                    if (img.complete) go(); else img.addEventListener('load', go, { once: true });
                }
            }
            void layer.offsetWidth;
            layer.classList.add('is-on');
            if (!calm && kind !== 'split' && kind !== 'slam' && !kind.startsWith('frame') && Math.random() < 0.25) layer.classList.add('in-whip');
            old.classList.remove('is-on');
            cutT = t;
            if (!calm) {
                if (styleKey === 'heroi' && (kind === 'slam' || kind === 'frameC')) flash(0.3);
                if (styleKey === 'vilao' || styleKey === 'calamidade') pulse('is-glitch', 260);
                if (styleKey === 'calamidade' && Math.random() < 0.3) pulse('is-shake', 300);
            }
        }
        // flash nunca mais de ~3 vezes por segundo (seguro para quem é sensível a luz piscando)
        let lastFlash = -1e9;
        function flash(power, color) {
            if (calm || !power) return;
            const now = performance.now();
            if (now - lastFlash < 340) return;
            lastFlash = now;
            const f = $('.op-flash');
            f.style.setProperty('--flash', power);
            f.style.background = color || '#fff';
            f.classList.remove('is-on'); void f.offsetWidth; f.classList.add('is-on');
        }
        function impact() {
            if (calm) return;
            const f = $('.op-impact');
            f.classList.remove('is-on'); void f.offsetWidth; f.classList.add('is-on');
            lastFlash = performance.now();
        }
        const pulses = {};
        function pulse(cls, ms) {
            el.classList.add(cls);
            clearTimeout(pulses[cls]);
            pulses[cls] = setTimeout(() => el.classList.remove(cls), ms);
        }

        // ---------- relógio (segue a música quando ela está tocando) ----------
        let startPerf = performance.now(), lastPerf = startPerf, lastT = 0, synced = false, skipAt = null;
        function clock(now) {
            if (skipAt !== null) return finalAt + (now - skipAt) / 1000;
            const mt = o.getTime ? o.getTime() : null;
            if (mt !== null && mt !== undefined && Number.isFinite(mt) && (synced || (mt > -0.3 && mt < 6))) {
                synced = true; lastT = Math.max(0, mt); lastPerf = now;
                waitEl.hidden = true;
                return lastT;
            }
            if (o.hasMusic && !synced && now - startPerf < 4000) {
                waitEl.hidden = now - startPerf < 700;
                lastPerf = now;
                return 0;
            }
            waitEl.hidden = true;
            lastT += (now - lastPerf) / 1000; lastPerf = now;
            return lastT;
        }

        // ---------- estados ----------
        const done = {};
        function once(key, fn) { if (!done[key]) { done[key] = true; fn(); } }
        let lineOn = -1, creditOn = -1, transformed = false, powerAnim = null;
        function becomeForm() {
            transformed = true;
            pool = formShots;
            imgIdx = -1;
            el.style.setProperty('--op-color', o.form.color || o.color);
        }

        function frame(now) {
            if (!active || active.el !== el) return;
            const t = clock(now);
            const dt = Math.min(0.1, (now - (frame.prev || now)) / 1000);
            frame.prev = now;
            const isFinal = t >= finalAt;
            const build = isFinal ? null : builds.find(b => t >= b.from && t < b.to);
            const charge = build ? (t - build.from) / BUILD : 0;
            const inUlt = ultAt !== null && t >= ultAt && t < ultAt + ULT_LEN;

            // ---- abertura em preto: feixe de luz, "apresenta", título ----
            setClass('is-intro', t < INTRO_END);
            setClass('is-i1', t >= 0.05 && t < INTRO_END);
            setClass('is-i2', t >= 0.7 && t < INTRO_END);
            setClass('is-i3', t >= 1.35 && t < INTRO_END);
            setClass('is-i4', t >= 2.3 && t < INTRO_END);
            setClass('is-iout', t >= INTRO_END - 0.35 && t < INTRO_END);
            if (t >= INTRO_END && !isFinal) once('introOut', () => { flash(0.75); burst = 1; forceKind = calm ? null : 'slam'; });

            // ---- faixas de cinema ----
            setVar('--bar', t < INTRO_END ? BARS.closed : isFinal ? BARS.open : (inUlt || build) ? BARS.wide : BARS.cine);

            // ---- montagem: cortes na batida; na carga, cortes rápidos e planos fechados ----
            if (inUlt) {
                once('ultCut', () => { nextTrans = 'estilhacar'; lastTransT = -9; cut(t, calm ? 'push' : 'face', ULT_LEN); });
            } else if (t >= INTRO_END && !isFinal) {
                if (ultAt !== null && t >= ultAt + ULT_LEN) once('afterUlt', () => { nextTrans = transKind; lastTransT = -9; });
                const len = build ? fastLen : cutLen;
                const key = (build ? 'b' : 'n') + Math.floor((t - first) / len);
                // um plano nunca dura menos de 0,35 s (o corte forçado do título não vira um piscar)
                if (key !== lastKey && (t - cutT >= 0.35 || forceKind)) {
                    lastKey = key;
                    const kind = forceKind || (build && !calm ? BUILD_SHOTS[kindIdx++ % BUILD_SHOTS.length] : null);
                    forceKind = null;
                    cut(t, kind, len);
                }
            }

            // ---- pulso da batida (a imagem "respira" com a música) ----
            let kick = 0;
            if (!calm) {
                const since = t - cutT;
                kick = since >= 0 ? Math.exp(-since * 7) * 0.8 : 0;
                if (realBeat && t >= INTRO_END) {
                    const bt = (t - first) / period;
                    const fr = bt - Math.floor(bt);
                    const down = ((Math.floor(bt) % 4) + 4) % 4 === 0;
                    kick = Math.max(kick, Math.exp(-fr * period * 10) * (down ? 1 : 0.55));
                }
                if (build && !realBeat) kick = Math.max(kick, Math.exp(-((t - build.from) % 0.45) * 9) * (0.4 + charge));
            }
            setVar('--kick', kick.toFixed(3));
            setVar('--charge', charge.toFixed(2));

            // ---- canvas ----
            ctx.clearRect(0, 0, W, H);
            drawParts(dt, now / 1000, build && !calm ? charge : 0);
            const rayPower = calm ? 0 : inUlt ? 1 - 0.55 * ((t - ultAt) / ULT_LEN) : build ? charge * 0.75 : 0;
            drawRays(now / 1000, rayPower, Boolean(build));
            drawRings(dt);

            // ---- frases ----
            const li = lineTimes.findIndex(l => t >= l.at && t < l.at + LINE_LEN);
            if (li !== lineOn) {
                lineOn = li;
                lineEl.classList.remove('is-on', 'is-out');
                if (li >= 0) {
                    lineEl.dataset.layout = lineTimes[li].layout;
                    lineEl.innerHTML = wordsHtml(lineTimes[li].text);
                    void lineEl.offsetWidth;
                    lineEl.classList.add('is-on');
                } else lineEl.textContent = '';
            }
            if (li >= 0 && t > lineTimes[li].at + LINE_LEN - 0.4) lineEl.classList.add('is-out');

            // ---- créditos na faixa de baixo ----
            if (credits.length && t >= INTRO_END + 0.6 && !isFinal) {
                const ci = Math.floor((t - INTRO_END - 0.6) / CREDIT_LEN) % credits.length;
                if (ci !== creditOn) {
                    creditOn = ci;
                    creditEl.classList.remove('is-on');
                    creditEl.firstChild.textContent = credits[ci].role;
                    creditEl.lastChild.textContent = credits[ci].text;
                    void creditEl.offsetWidth;
                    creditEl.classList.add('is-on');
                }
            } else if (creditOn !== -1) { creditOn = -1; creditEl.classList.remove('is-on'); }

            // ---- golpe especial: impact frame, linhas de velocidade, nome gigante ----
            setClass('is-ult', inUlt);
            if (inUlt) once('ult', () => { impact(); burst = 1; ring(W / 2, H * 0.46, '#fff'); if (!calm) pulse('is-shake', 520); });

            // ---- transformação ----
            if (hasForm && t >= transformAt && !transformed && !isFinal) {
                becomeForm();
                burst = 1;
                forceKind = 'pull';
                lastKey = '';
                ring(W / 2, H * 0.46, o.form.color || o.color);
                Codex.transformFx({
                    name: o.form.name, kicker: o.name, color: o.form.color || o.color, rarity: o.form.rarity || '',
                    image: formShots[0].src, emoji: o.emoji, rankFrom: o.form.rankFrom, rankTo: o.form.rankTo, quick: true
                });
            }

            // ---- final em pôster: nome, rank e poder ----
            setClass('is-final', isFinal);
            if (isFinal) {
                once('final', () => {
                    if (hasForm && !transformed) becomeForm();
                    flash(0.85);
                    burst = 1;
                    lineEl.classList.remove('is-on', 'is-out');
                    if (trans) trans.stop();
                    if (finaleShot) cut(t, 'push', 6, finaleShot);
                });
                if (t >= finalAt + 1.15) once('rank', () => {
                    el.classList.add('is-rank');
                    const b = $('.op-rank b').getBoundingClientRect();
                    ring(b.left + b.width / 2, b.top + b.height / 2, o.finale.rank.color, Math.max(W, H) * 0.45);
                    flash(0.35, o.finale.rank.color);
                    if (!calm) pulse('is-shake', 380);
                });
                if (t >= finalAt + 1.6 && !powerAnim) powerAnim = now;
                if (powerAnim) {
                    const k = Math.min(1, (now - powerAnim) / 1600);
                    if (o.finale.rank.hidden) powerEl.textContent = k < 1 ? String(Math.floor(Math.random() * 900 + 100)) : '???';
                    else powerEl.textContent = String(Math.round(o.finale.power * (1 - Math.pow(1 - k, 3))));
                }
                if (t >= finalAt + 2.6) setClass('is-foot', true);
                if (t >= finalAt + 4.8) once('end', () => {
                    const end = $('.op-end');
                    end.hidden = false;
                    $('.op-controls [data-op="skip"]').hidden = true;
                    end.querySelector('button').focus({ preventScroll: true });
                });
            }
            requestAnimationFrame(frame);
        }

        function reset() {
            Object.keys(done).forEach(k => delete done[k]);
            el.classList.remove('is-final', 'is-rank', 'is-ult', 'is-foot');
            $('.op-end').hidden = true;
            $('.op-controls [data-op="skip"]').hidden = false;
            pool = firstPool;
            imgIdx = -1; kindIdx = 0; lastKey = ''; cutT = -9; forceKind = null;
            lineOn = -1; creditOn = -1; transformed = false; powerAnim = null; rings = [];
            shots.forEach(s => { s.className = 'op-shot'; s.innerHTML = ''; });
            if (trans) trans.stop();
            nextTrans = null; lastTransT = -9;
            el.style.setProperty('--op-color', o.color || '#4ecdc4');
            powerEl.textContent = '0';
            startPerf = lastPerf = performance.now(); lastT = 0; synced = false; skipAt = null;
        }

        function close() {
            if (!active || active.el !== el) return;
            active = null;
            window.removeEventListener('resize', fit);
            window.removeEventListener('keydown', onKey, true);
            if (trans) trans.destroy();
            document.documentElement.classList.remove('op-open');
            el.classList.add('is-leaving');
            setTimeout(() => el.remove(), calm ? 0 : 260);
            if (o.onClose) o.onClose();
            if (o.returnFocus && o.returnFocus.isConnected) o.returnFocus.focus({ preventScroll: true });
        }

        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
            if (e.key === 'Tab') {
                const items = [...el.querySelectorAll('button')].filter(b => !b.hidden && !b.closest('[hidden]'));
                if (!items.length) return;
                const i = items.indexOf(document.activeElement);
                e.preventDefault();
                items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
            }
        }
        window.addEventListener('keydown', onKey, true);

        el.addEventListener('click', e => {
            const b = e.target.closest('[data-op]');
            if (!b) return;
            if (b.dataset.op === 'close') close();
            if (b.dataset.op === 'skip' && skipAt === null) skipAt = performance.now();
            if (b.dataset.op === 'replay') { reset(); if (o.onReplay) o.onReplay(); $('[data-op="skip"]').focus(); }
        });

        active = { el, close };
        $('[data-op="skip"]').focus({ preventScroll: true });
        const all = [...baseShots, ...formShots, finaleShot].filter(Boolean).map(s => s.src);
        preload([...new Set(all)].slice(0, 14), 2200).then(() => {
            if (active && active.el === el) { startPerf = lastPerf = performance.now(); requestAnimationFrame(frame); }
        });
        return active;
    }

    Codex.Opening = { play, autoStyle, STYLES, close: () => active && active.close() };
})();
