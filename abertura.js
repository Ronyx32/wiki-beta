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
                once('ultCut', () => cut(t, calm ? 'push' : 'face', ULT_LEN));
            } else if (t >= INTRO_END && !isFinal) {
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
            el.style.setProperty('--op-color', o.color || '#4ecdc4');
            powerEl.textContent = '0';
            startPerf = lastPerf = performance.now(); lastT = 0; synced = false; skipAt = null;
        }

        function close() {
            if (!active || active.el !== el) return;
            active = null;
            window.removeEventListener('resize', fit);
            window.removeEventListener('keydown', onKey, true);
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
