/* 🎬 Modo Abertura: uma abertura de anime montada na hora com a ficha do personagem.
   Toda a animação é feita pelo Motion (vendor/motion.js): molas, máscaras, cortinas e letras em sequência.
   Os efeitos de impacto (linhas de mangá, impact frame, onda de choque, íris de energia) são desenhados em WebGL
   pelo palco de impacto do shared.js, e quem anima os números dele também é o Motion.
   Linguagem de cinema: faixas pretas, câmera que mira no rosto, cortes na batida, carga antes dos clímax,
   golpe especial, transformação e um final em pôster.
   Quem chama (index.html) entrega os dados prontos e o relógio da música; aqui só tem a animação. */
(function () {
    'use strict';
    const { escapeHtml, reducedMotion } = Codex;

    // shot = segundos que cada plano fica na tela; shots = a "decupagem" de câmera de cada estilo;
    // cut = como um plano entra no outro
    const STYLES = {
        heroi: { label: 'Herói', shot: 1.1, serif: false, cut: 'wipe',
            shots: ['slam', 'panL', 'face', 'pull', 'dutch', 'tilt', 'eyes', 'panR', 'split', 'push'] },
        vilao: { label: 'Vilão', shot: 1.7, serif: true, cut: 'fade',
            shots: ['tilt', 'eyes', 'pull', 'face', 'panR', 'dutch', 'split', 'push'] },
        cosmico: { label: 'Cósmico', shot: 2.6, serif: true, cut: 'iris',
            shots: ['pull', 'tilt', 'panL', 'face', 'push', 'panR', 'eyes'] },
        calamidade: { label: 'Calamidade', shot: 0.85, serif: false, cut: 'slide',
            shots: ['slam', 'face', 'dutch', 'eyes', 'split', 'panL', 'slam', 'tilt', 'push'] }
    };
    const INTRO_END = 3.6;     // fim da abertura em preto (título)
    const ULT_LEN = 3;         // golpe especial na tela
    const BUILD = 1.8;         // carga antes de cada clímax (golpe, transformação, final)
    const TF_LEN = 2.5;        // transformação na tela
    const LINE_LEN = 2.6;
    const CREDIT_LEN = 3.6;
    const BARS = { closed: '50%', cine: '11%', wide: '19%', open: '0%' };
    const CALM_SHOTS = ['push', 'pull', 'panL', 'panR'];
    const BUILD_SHOTS = ['face', 'slam', 'eyes', 'dutch'];
    const LAYOUTS = ['low', 'left', 'right', 'center'];
    const AIM = { face: 2.1, eyes: 2.7, slam: 1.25 };
    // foto em pé numa tela deitada, sem foco marcado: a foto aparece inteira, enquadrada, com ela mesma desfocada no fundo
    const FRAME_FOR = { face: 'frameC', eyes: 'frameL', slam: 'frameC', dutch: 'frameR', push: 'frameL', panL: 'frameL', panR: 'frameR', pull: 'frameC' };
    // curvas
    const OUT = [0.16, 1, 0.3, 1], IN_OUT = [0.76, 0, 0.24, 1], IN = [0.7, 0, 0.84, 0], CAM = [0.22, 0.6, 0.3, 1];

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

    // Letras dentro de máscaras (cada uma sobe de baixo); palavras não se partem no meio
    function lettersHtml(text) {
        return String(text || '').trim().split(/\s+/).filter(Boolean).map(word =>
            `<span class="op-word">${Array.from(word).map(ch => `<span class="op-mask"><span class="op-ch">${escapeHtml(ch)}</span></span>`).join('')}</span>`
        ).join(' ');
    }
    // Palavras dentro de máscaras
    function wordsHtml(text) {
        return String(text || '').trim().split(/\s+/).filter(Boolean)
            .map(w => `<span class="op-mask"><span class="op-wd">${escapeHtml(w)}</span></span>`).join(' ');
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

    // Se o Motion não carregar (sem internet no meio do caminho), tudo vai direto para o quadro final
    const NO_MOTION = {
        stagger: () => 0,
        animate(target, kf, o) {
            if (typeof target === 'number') { if (o && o.onUpdate) o.onUpdate(kf); return Promise.resolve(); }
            const list = target instanceof Element ? [target] : [...target];
            const last = v => (Array.isArray(v) ? v[v.length - 1] : v);
            list.forEach(e => {
                const t = e._opT || (e._opT = {});
                Object.entries(kf).forEach(([k, v]) => {
                    if (['x', 'y', 'scale', 'scaleX', 'rotate'].includes(k)) t[k] = last(v);
                    else e.style[k] = String(last(v));
                });
                const px = v => (typeof v === 'number' ? v + 'px' : v);
                e.style.transform = `translate(${px(t.x || 0)}, ${px(t.y || 0)}) scale(${t.scale ?? 1}) scaleX(${t.scaleX ?? 1}) rotate(${t.rotate || 0}deg)`;
            });
            return Promise.resolve();
        }
    };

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
            (transformAt === null || at + ULT_LEN <= transformAt - BUILD - 0.2 || at - BUILD >= transformAt + TF_LEN);
        let ultAt = null;
        if (o.ultimate && o.ultimate.name) {
            const before = transformAt - BUILD - ULT_LEN - 0.3, after = transformAt + TF_LEN + BUILD + 0.3;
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
        if (transformAt !== null) blocked.push([transformAt - BUILD - 0.2, transformAt + TF_LEN]);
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
        const rankChange = o.form && o.form.rankFrom && o.form.rankTo && o.form.rankFrom !== o.form.rankTo;

        // ---------- tela ----------
        const el = document.createElement('div');
        el.className = `op op-${styleKey}${style.serif ? ' op-serif' : ''}${calm ? ' is-calm' : ''}`;
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', `Abertura de ${o.name}`);
        el.style.setProperty('--op-color', o.color || '#4ecdc4');
        el.style.setProperty('--op-form', (o.form && o.form.color) || o.color || '#4ecdc4');
        if (finaleShot) { el.style.setProperty('--ffx', `${finaleShot.x}%`); el.style.setProperty('--ffy', `${finaleShot.y}%`); }
        const html = () => `
            <div class="op-stage" aria-hidden="true"><div class="op-shot"></div><div class="op-shot"></div></div>
            <div class="op-dim" aria-hidden="true"></div>
            <div class="op-vignette" aria-hidden="true"></div>
            <p class="op-line" aria-live="polite"></p>
            <div class="op-slab" aria-hidden="true"></div>
            <div class="op-ult" aria-hidden="true">
                <span class="op-ult-kicker">${lettersHtml((ult && ult.kicker) || 'Golpe especial')}</span>
                <b class="op-ult-name">${lettersHtml(ult ? ult.name : '')}</b>
                <span class="op-ult-slash"></span>
            </div>
            <div class="op-iris" aria-hidden="true"></div>
            <div class="op-tf" aria-hidden="true">
                <span class="op-tf-kicker">${lettersHtml(o.name)}</span>
                <b class="op-tf-name">${lettersHtml(o.form ? o.form.name : '')}</b>
                ${rankChange ? `<span class="op-tf-rank">Rank <b>${escapeHtml(o.form.rankFrom)}</b> <i>→</i> <b>${escapeHtml(o.form.rankTo)}</b></span>` : ''}
            </div>
            <div class="op-final">
                <div class="op-final-art" aria-hidden="true">${o.finale.image ? `<img src="${escapeHtml(o.finale.image)}" alt="">` : `<span>${escapeHtml(o.emoji || '👤')}</span>`}</div>
                <div class="op-final-info">
                    <p class="op-final-label">${lettersHtml(o.finale.label || '')}</p>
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
                <p class="op-kicker">${lettersHtml('Character Codex apresenta')}</p>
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
        el.innerHTML = html();
        document.body.appendChild(el);
        document.documentElement.classList.add('op-open');

        const $ = sel => el.querySelector(sel);
        const $$ = sel => [...el.querySelectorAll(sel)];
        let R = {};
        const grab = () => {
            R = {
                stage: $('.op-stage'), shots: $$('.op-shot'), dim: $('.op-dim'), line: $('.op-line'), slab: $('.op-slab'),
                ult: $('.op-ult'), iris: $('.op-iris'), tf: $('.op-tf'), final: $('.op-final'), bars: $$('.op-bar'),
                credit: $('.op-credit'), intro: $('.op-intro'), wait: $('.op-wait'), flash: $('.op-flash'), end: $('.op-end')
            };
        };
        grab();

        // ---------- palco de impacto (WebGL) ----------
        let fx = null, U = null, glBusy = false;
        const mountGL = () => {
            if (fx) fx.destroy();
            fx = !calm && Codex.impactGL ? Codex.impactGL(el, { color: o.color, before: R.line }) : null;
            U = fx ? fx.u : null;
            glBusy = false;
        };
        mountGL();

        // ---------- Motion ----------
        let M = null;
        const live = new Set();
        const track = c => {
            if (!c) return c;
            live.add(c);
            Promise.resolve(c).catch(() => {}).then(() => live.delete(c));
            return c;
        };
        const empty = t => !t || (!(t instanceof Element) && !t.length);
        // cada elemento lembra as animações dele (para um corte seco poder parar tudo na hora)
        const bind = (target, c) => { if (c && target instanceof Element) (target._opA || (target._opA = new Set())).add(c); return c; };
        // anima com o Motion; com "reduzir movimento", só a opacidade muda (devagar) e o resto vai direto ao fim
        function A(target, kf, opts = {}) {
            if (!M || empty(target)) return null;
            if (calm) {
                const { opacity, ...rest } = kf;
                if (Object.keys(rest).length) track(M.animate(target, rest, { duration: 0 }));
                return opacity === undefined ? null : bind(target, track(M.animate(target, { opacity }, { duration: 0.5, delay: typeof opts.delay === 'number' ? opts.delay : 0, ease: 'easeOut' })));
            }
            return bind(target, track(M.animate(target, kf, opts)));
        }
        // aplica na hora, no mesmo quadro (o "duration: 0" do Motion só vale no quadro seguinte)
        function now0(target, kf) {
            if (empty(target)) return;
            (target instanceof Element ? [target] : [...target]).forEach(e => {
                if (e._opA) { e._opA.forEach(c => { try { c.stop(); } catch {} }); e._opA.clear(); }
                Object.entries(kf).forEach(([k, v]) => {
                    if (k === 'x') e.style.transform = v === '0%' || v === 0 ? 'none' : `translateX(${typeof v === 'number' ? v + 'px' : v})`;
                    else e.style[k] = String(v);
                });
            });
        }
        const after = (c, fn) => Promise.resolve(c).catch(() => {}).then(fn);
        // anima os números do palco de impacto
        const AU = (kf, opts) => (U && M && M !== NO_MOTION ? track(M.animate(U, kf, opts)) : null);
        // espera um pouco, mas só se o palco ainda for o mesmo (repetir/fechar cancela)
        const lateGL = (s, fn) => { const f = fx; setTimeout(() => { if (f && f === fx && active && active.el === el) fn(); }, s * 1000); };
        const opColor = () => el.style.getPropertyValue('--op-color') || o.color;
        // impact frame: a imagem toma a tela em preto e branco chapado, com linhas de mangá, e inverte uma vez
        function impactFrame(shot, len) {
            fx.color(opColor());
            fx.image(shot && shot.src, shot);
            fx.reset({ cx: 0.5, cy: 0.47, img: 1, impact: 1, lines: 1, inner: 0.16, zoom: 0.5, imgScale: 1.28 });
            AU({ imgScale: [1.28, 1.06] }, { duration: len, ease: OUT });
            AU({ invert: [0, 0, 1, 1] }, { duration: len, ease: 'linear' });
            shake(fx.canvas, 16);
        }
        // linhas brancas que estouram e somem (cortes de impacto)
        function lineBurst(power) {
            if (!U || glBusy || dimOn) return;
            fx.color(opColor());
            fx.reset({ cx: 0.5, cy: 0.47 });
            AU({ lines: [power, 0], inner: [0.2, 0.6] }, { duration: 0.5, ease: OUT });
        }
        const chars = root => (root ? [...root.querySelectorAll('.op-ch')] : []);
        const stopAll = () => { live.forEach(c => { try { c.stop(); } catch {} }); live.clear(); };
        // letras sobem da máscara, com mola
        // (a máscara abre quando as letras chegam, para o brilho não ficar cortado, e fecha de novo para elas saírem)
        const rise = (root, delay = 0, each = 0.035, spring = { stiffness: 260, damping: 22 }) => {
            if (!root) return null;
            root.classList.remove('op-unmask');
            const c = A(chars(root), { y: ['110%', '0%'], opacity: [0, 1] }, { type: 'spring', ...spring, delay: M.stagger(each, { startDelay: delay }) });
            after(c, () => root.classList.add('op-unmask'));
            return c;
        };
        const sink = (root, each = 0.012) => {
            if (!root) return null;
            root.classList.remove('op-unmask');
            return A(chars(root), { y: ['0%', '-110%'], opacity: 0 }, { duration: 0.32, ease: IN, delay: M.stagger(each) });
        };

        // ---------- câmera e cortes ----------
        let curShot = null;
        let shotIdx = 0, kindIdx = 0, imgIdx = -1, pool = firstPool, lastKey = '', cutT = -9, forceKind = null, cutGen = 0, nextHow = null;
        let W = window.innerWidth, H = window.innerHeight;
        const fit = () => { W = window.innerWidth; H = window.innerHeight; };
        window.addEventListener('resize', fit);
        // mira o rosto (ponto de foco) no centro da tela, sem deixar sobrar borda preta
        function aim(cam, img, shot, zoom) {
            const iw = img.naturalWidth, ih = img.naturalHeight;
            const w = cam.clientWidth, h = cam.clientHeight;
            if (!iw || !ih || !w || !h) return null;
            const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
            const ox = (w - dw) * shot.x / 100, oy = (h - dh) * shot.y / 100;
            const fx = ox + dw * shot.x / 100, fy = oy + dh * shot.y / 100;
            const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
            const left = fx + zoom * (ox - fx), right = fx + zoom * (ox + dw - fx);
            const top = fy + zoom * (oy - fy), bottom = fy + zoom * (oy + dh - fy);
            return { fx, fy, tx: clamp(w / 2 - fx, w - right, -left), ty: clamp(h * 0.47 - fy, h - bottom, -top) };
        }
        // movimento de câmera dentro do plano (dur = quanto tempo o plano fica)
        function camera(layer, kind, dur, main) {
            const slow = { duration: dur, ease: CAM };
            if (kind === 'split') {
                [...layer.querySelectorAll('.op-panel')].forEach((p, i) => {
                    A(p, { y: [i % 2 ? '100%' : '-100%', '0%'] }, { type: 'spring', stiffness: 240, damping: 30, delay: i * 0.08 });
                    const z = i === 0 ? 1.75 : 1.1;
                    A(p.querySelector('img'), { scale: [z + 0.15, z] }, slow);
                });
                return;
            }
            const cam = layer.querySelector('.op-cam'), img = cam && cam.querySelector('img');
            if (!img) return;
            if (kind.startsWith('frame')) {
                const dir = kind === 'frameL' ? -1 : kind === 'frameR' ? 1 : 0;
                if (dir) A(cam, { x: [dir * 60, 0], opacity: [0, 1] }, { type: 'spring', stiffness: 200, damping: 26 });
                if (kind === 'frameC') A(img, { scale: [1.35, 1.03] }, { type: 'spring', stiffness: 300, damping: 24 });
                else A(img, { scale: [1, 1.07] }, slow);
                return;
            }
            const moves = {
                push: () => A(img, { scale: [1.06, 1.24] }, slow),
                pull: () => A(img, { scale: [1.5, 1.08] }, slow),
                panL: () => A(img, { scale: [1.3, 1.3], x: ['6%', '-6%'] }, slow),
                panR: () => A(img, { scale: [1.3, 1.3], x: ['-6%', '6%'] }, slow),
                tilt: () => A(img, { scale: [1.4, 1.14], y: ['-10%', '0%'] }, slow),
                dutch: () => A(img, { rotate: [-7, -3], scale: [1.42, 1.3] }, slow)
            };
            if (moves[kind]) { moves[kind](); return; }
            // planos que miram o rosto: a câmera corre até ele
            const zoom = AIM[kind] || 1.2;
            const go = () => {
                const a = aim(cam, img, main, zoom);
                if (a) img.style.transformOrigin = `${a.fx.toFixed(1)}px ${a.fy.toFixed(1)}px`;
                const tx = a ? a.tx : 0, ty = a ? a.ty : 0;
                if (kind === 'slam') A(img, { x: [tx, tx], y: [ty, ty], scale: [2.1, zoom] }, { type: 'spring', stiffness: 380, damping: 26 });
                else A(img, { x: [tx, tx], y: [ty, ty], scale: [zoom, zoom + (kind === 'eyes' ? 0.15 : 0.2)] }, slow);
                if (kind === 'eyes') A(layer, { clipPath: ['inset(50% 0% 50% 0%)', 'inset(33% 0% 33% 0%)'] }, { type: 'spring', stiffness: 220, damping: 26 });
            };
            if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
        }
        // o plano novo entra por cima do velho
        function enter(layer, old, how) {
            const gen = ++cutGen;
            layer.style.zIndex = '2';
            old.style.zIndex = '1';
            let c = null;
            const full = 'inset(0% 0% 0% 0%)';
            if (calm || how === 'cut') { now0(layer, { opacity: 1, x: '0%', clipPath: full }); }
            else if (how === 'wipe') { now0(layer, { opacity: 1, x: '0%' }); c = A(layer, { clipPath: ['inset(0% 0% 0% 100%)', full] }, { duration: 0.5, ease: IN_OUT }); }
            else if (how === 'fade') { now0(layer, { x: '0%', clipPath: full }); c = A(layer, { opacity: [0, 1] }, { duration: 0.7, ease: 'easeInOut' }); }
            else if (how === 'iris') { now0(layer, { opacity: 1, x: '0%' }); c = A(layer, { clipPath: ['circle(0% at 50% 47%)', 'circle(80% at 50% 47%)'] }, { duration: 0.85, ease: IN_OUT }); }
            else if (how === 'slide') {
                now0(layer, { opacity: 1, clipPath: full });
                c = A(layer, { x: ['100%', '0%'] }, { type: 'spring', stiffness: 260, damping: 32 });
                A(old, { x: ['0%', '-35%'] }, { duration: 0.45, ease: OUT });
            } else if (how === 'whip') {
                now0(layer, { opacity: 1, clipPath: full });
                c = A(layer, { x: ['24%', '0%'], filter: ['blur(14px)', 'blur(0px)'] }, { duration: 0.25, ease: OUT });
            }
            after(c, () => { if (gen === cutGen) now0(old, { opacity: 0, x: '0%' }); });
        }
        function cut(t, kind, len, only, how) {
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
            const layer = R.shots[shotIdx = 1 - shotIdx];
            const old = R.shots[1 - shotIdx];
            layer.className = `op-shot k-${kind} is-new`;
            old.classList.remove('is-new');
            const fy = tall && !main.known ? 30 : main.y;
            if (kind.startsWith('frame')) {
                layer.style.setProperty('--ar', size ? String(size.w / size.h) : '0.7');
                layer.innerHTML = '<div class="op-fill"><img alt=""></div><div class="op-cam"><img alt=""></div>';
                layer.querySelectorAll('img').forEach(img => { img.src = main.src; });
            } else if (kind === 'split') {
                const picks = [0, 1, 2].map(i => list[(imgIdx + i) % list.length] || main);
                layer.innerHTML = picks.map(p => `<div class="op-panel"><img alt="" style="object-position:${p.x}% ${p.y}%"></div>`).join('');
                layer.querySelectorAll('img').forEach((img, i) => { img.src = picks[i].src; });
            } else {
                layer.innerHTML = `<div class="op-cam"><img alt="" style="object-position:${main.x}% ${fy}%; transform-origin:${main.x}% ${fy}%"></div>`;
                layer.querySelector('img').src = main.src;
            }
            curShot = main;
            const dur = Math.min(10, Math.max(1.1, len * 1.7));
            camera(layer, kind, dur, main);
            // como entra: na carga é corte seco; fora dela, o jeito do estilo (às vezes um chicote)
            let way = how || nextHow || (t >= 0 && inBuild ? 'cut' : style.cut);
            if (!how && !nextHow && way !== 'cut' && kind !== 'split' && Math.random() < 0.2) way = 'whip';
            nextHow = null;
            enter(layer, old, kind === 'split' ? 'cut' : way);
            cutT = t;
            if (!realBeat) kick(0.03);
            if (kind === 'slam' && t >= 0) lineBurst(0.75);
        }
        let inBuild = false;
        // a imagem "respira" na batida
        function kick(power) { if (!calm) A(R.stage, { scale: [1 + power, 1] }, { duration: 0.45, ease: OUT }); }
        // tremor
        function shake(target, strength = 12) {
            if (calm) return;
            A(target, { x: [0, -strength, strength * 0.8, -strength * 0.5, strength * 0.3, 0] }, { duration: 0.42, ease: 'linear' });
        }
        // flash nunca mais de ~3 vezes por segundo (seguro para quem é sensível a luz piscando)
        let lastFlash = -1e9;
        function flash(power, color) {
            if (calm || !power) return;
            const n = performance.now();
            if (n - lastFlash < 340) return;
            lastFlash = n;
            R.flash.style.background = color || '#fff';
            A(R.flash, { opacity: [power, 0] }, { duration: 0.4, ease: 'easeOut' });
        }
        let barState = '';
        function bars(state) {
            if (state === barState) return;
            barState = state;
            A(R.bars, { height: BARS[state] }, { duration: state === 'open' ? 0.9 : 0.6, ease: IN_OUT });
        }

        // ---------- relógio (segue a música quando ela está tocando) ----------
        let startPerf = performance.now(), lastPerf = startPerf, lastT = 0, synced = false, skipAt = null;
        function clock(n) {
            if (skipAt !== null) return finalAt + (n - skipAt) / 1000;
            const mt = o.getTime ? o.getTime() : null;
            if (mt !== null && mt !== undefined && Number.isFinite(mt) && (synced || (mt > -0.3 && mt < 6))) {
                synced = true; lastT = Math.max(0, mt); lastPerf = n;
                R.wait.hidden = true;
                return lastT;
            }
            if (o.hasMusic && !synced && n - startPerf < 4000) {
                R.wait.hidden = n - startPerf < 700;
                lastPerf = n;
                return 0;
            }
            R.wait.hidden = true;
            lastT += (n - lastPerf) / 1000; lastPerf = n;
            return lastT;
        }

        // ---------- estados ----------
        let done = {};
        const once = (key, fn) => { if (!done[key]) { done[key] = true; fn(); } };
        let lineOn = -1, creditOn = -1, transformed = false, lastBeat = null, dimOn = false;
        function becomeForm() {
            transformed = true;
            pool = formShots;
            imgIdx = -1;
            el.style.setProperty('--op-color', o.form.color || o.color);
        }
        const hide = node => { if (node) A(node, { opacity: 0 }, { duration: 0.25 }); };

        // ---- cada momento, animado pelo Motion ----
        function intro() {
            A(R.intro.querySelector('.op-beam'), { scaleX: [0, 1], opacity: [0, 1] }, { duration: 1.1, ease: IN_OUT });
            rise(R.intro.querySelector('.op-kicker'), 0.55, 0.018, { stiffness: 300, damping: 30 });
            rise(R.intro.querySelector('.op-title'), 1.3, 0.045);
            A(R.intro.querySelector('.op-sub'), { opacity: [0, 1], y: [14, 0] }, { duration: 0.8, delay: 2.2, ease: OUT });
        }
        function introOut() {
            sink(R.intro.querySelector('.op-title'));
            sink(R.intro.querySelector('.op-kicker'), 0.005);
            A([R.intro.querySelector('.op-beam'), R.intro.querySelector('.op-sub')].filter(Boolean), { opacity: 0, scaleX: 0.4 }, { duration: 0.3, ease: IN });
        }
        function showLine(l) {
            R.line.dataset.layout = l.layout;
            R.line.innerHTML = (l.layout === 'left' || l.layout === 'right' ? '<span class="op-line-bar"></span>' : '') + wordsHtml(l.text);
            now0(R.line, { opacity: 1 });
            A(R.line.querySelector('.op-line-bar'), { scaleX: [0, 1] }, { duration: 0.5, ease: IN_OUT });
            R.line.classList.remove('op-unmask');
            const c = A([...R.line.querySelectorAll('.op-wd')], { y: ['110%', '0%'], opacity: [0, 1] }, { type: 'spring', stiffness: 240, damping: 24, delay: M.stagger(0.07) });
            after(c, () => R.line.classList.add('op-unmask'));
        }
        function lineOut() {
            R.line.classList.remove('op-unmask');
            A([...R.line.querySelectorAll('.op-wd')], { y: ['0%', '-110%'], opacity: 0 }, { duration: 0.32, ease: IN, delay: M.stagger(0.03) });
            A(R.line.querySelector('.op-line-bar'), { scaleX: 0 }, { duration: 0.3, ease: IN });
        }
        function showCredit(c) {
            R.credit.firstChild.textContent = c.role;
            R.credit.lastChild.textContent = c.text;
            A(R.credit, { opacity: [0, 1], y: [12, 0] }, { duration: 0.55, ease: OUT });
        }
        function ultIn() {
            now0(R.ult, { opacity: 1 });
            R.ult.style.visibility = 'visible';
            if (U) {
                // impact frame do plano atual, e então a cartela do golpe: a cor toma a tela,
                // linhas de mangá em nanquim fecham no nome e uma onda de choque corre para fora
                glBusy = true;
                impactFrame(curShot, 0.28);
                lateGL(0.28, () => {
                    fx.reset({ cx: 0.5, cy: 0.47, iris: 2.3, lines: 1, ink: 1, inner: 0.12 });
                    AU({ inner: [0.12, 0.36], lines: [1, 0.85] }, { duration: 0.7, ease: OUT });
                    AU({ spin: [0, 0.04] }, { duration: ULT_LEN, ease: 'linear' });
                    AU({ shock: [0, 1], shockA: [1, 0] }, { duration: 1, ease: OUT });
                    AU({ flash: [0.35, 0] }, { duration: 0.25, ease: 'easeOut' });
                });
            } else {
                // sem WebGL: uma placa da cor do personagem atravessa a tela
                const slab = A(R.slab, { x: ['-101%', '0%'] }, { duration: 0.3, ease: IN_OUT });
                after(slab, () => A(R.slab, { x: ['0%', '101%'] }, { duration: 0.35, ease: IN_OUT, delay: 0.08 }));
            }
            rise(R.ult.querySelector('.op-ult-kicker'), 0.4, 0.02, { stiffness: 320, damping: 28 });
            A(chars(R.ult.querySelector('.op-ult-name')), { scale: [2.4, 1], opacity: [0, 1] }, { type: 'spring', stiffness: 480, damping: 22, delay: M.stagger(0.03, { startDelay: 0.45 }) });
            A(R.ult.querySelector('.op-ult-slash'), { scaleX: [0, 1] }, { duration: 0.5, delay: 0.85, ease: IN_OUT });
            setTimeout(() => shake(U ? R.ult : R.stage, 14), 450);
            if (!U) flash(0.5);
        }
        function ultOut() {
            const c = A(R.ult, { opacity: [1, 0], scale: [1, 1.06] }, { duration: 0.35, ease: IN });
            after(c, () => { R.ult.style.visibility = 'hidden'; });
            if (U) {
                const g = AU({ alpha: 0 }, { duration: 0.35, ease: IN });
                after(g, () => { if (fx && U.alpha < 0.05) { fx.reset(); glBusy = false; } });
            }
        }
        function tfIn() {
            R.tf.style.visibility = 'visible';
            now0(R.tf, { opacity: 1 });
            if (U) {
                // impact frame da forma nova; então a cor dela explode em íris de borda viva com onda de choque,
                // e o palco apaga devagar revelando a forma por baixo
                glBusy = true;
                impactFrame(formShots[0], 0.3);
                fx.color(o.form.color || o.color);
                lateGL(0.3, () => {
                    fx.reset({ cx: 0.5, cy: 0.47, iris: 0.02, lines: 1, inner: 0.1, chroma: 1 });
                    AU({ iris: [0.02, 2.1] }, { duration: 0.6, ease: OUT });
                    AU({ shock: [0, 1], shockA: [1, 0] }, { duration: 1.1, ease: OUT });
                    AU({ lines: [1, 0], inner: [0.1, 0.5] }, { duration: TF_LEN - 0.3, ease: OUT });
                    AU({ flash: [0.45, 0], chroma: [1, 0] }, { duration: 0.35, ease: 'easeOut' });
                    const g = AU({ alpha: [1, 0] }, { duration: 0.9, delay: 0.75, ease: 'easeInOut' });
                    after(g, () => { if (fx && U.alpha < 0.05) { fx.reset(); glBusy = false; } });
                });
            } else {
                // sem WebGL: a cor da forma se abre do centro em círculo e revela a forma nova por baixo
                const iris = A(R.iris, { clipPath: ['circle(0% at 50% 47%)', 'circle(80% at 50% 47%)'], opacity: [1, 1] }, { duration: 0.6, ease: IN_OUT });
                after(iris, () => A(R.iris, { opacity: [1, 0] }, { duration: 0.7, delay: 0.25, ease: 'easeOut' }));
            }
            rise(R.tf.querySelector('.op-tf-kicker'), 0.42, 0.02, { stiffness: 300, damping: 28 });
            const nm = rise(R.tf.querySelector('.op-tf-name'), 0.5, 0.045, { stiffness: 340, damping: 20 });
            after(nm, () => A(R.tf.querySelector('.op-tf-name'), { scale: [1.07, 1] }, { type: 'spring', stiffness: 500, damping: 15 }));
            A(R.tf.querySelector('.op-tf-rank'), { opacity: [0, 1], y: [16, 0] }, { duration: 0.5, delay: 1, ease: OUT });
            setTimeout(() => shake(R.stage, 10), 600);
        }
        function tfOut() {
            sink(R.tf.querySelector('.op-tf-name'));
            sink(R.tf.querySelector('.op-tf-kicker'), 0.006);
            const c = A(R.tf.querySelector('.op-tf-rank') || R.tf, { opacity: 0 }, { duration: 0.3 });
            after(c, () => { R.tf.style.visibility = 'hidden'; });
        }
        function finalIn() {
            // o filme desfoca no fundo e o pôster se monta peça por peça
            A(R.stage, { filter: ['blur(0px) brightness(1)', 'blur(16px) brightness(0.55)'] }, { duration: 0.9, ease: OUT });
            R.final.style.visibility = 'visible';
            A(R.final, { opacity: [0, 1] }, { duration: 0.5 });
            const art = R.final.querySelector('.op-final-art');
            A(art, { clipPath: ['inset(100% 0% 0% 0% round 18px)', 'inset(0% 0% 0% 0% round 18px)'], y: [40, 0], opacity: [1, 1] }, { duration: 0.9, delay: 0.15, ease: OUT });
            A(art.querySelector('img'), { scale: [1.3, 1.04] }, { duration: 2.2, delay: 0.15, ease: OUT });
            rise(R.final.querySelector('.op-final-label'), 0.35, 0.012, { stiffness: 300, damping: 30 });
            rise(R.final.querySelector('.op-name'), 0.5, 0.035);
            A(R.final.querySelector('.op-final-rule'), { scaleX: [0, 1] }, { duration: 0.7, delay: 0.95, ease: IN_OUT });
        }
        function rankIn() {
            const rank = R.final.querySelector('.op-rank');
            A(rank, { scale: [3, 1], opacity: [0, 1] }, { type: 'spring', stiffness: 380, damping: 18 });
            setTimeout(() => shake(R.final.querySelector('.op-final-info'), 8), 120);
            if (U) {
                // a onda sai de onde o rank bateu
                lateGL(0.1, () => {
                    const b = rank.getBoundingClientRect();
                    fx.color(o.finale.rank.color || opColor());
                    fx.reset({ cx: (b.left + b.width / 2) / (el.clientWidth || innerWidth), cy: (b.top + b.height / 2) / (el.clientHeight || innerHeight) });
                    AU({ shock: [0, 0.8], shockA: [0.9, 0] }, { duration: 1, ease: OUT });
                    AU({ lines: [0.6, 0], inner: [0.12, 0.45] }, { duration: 0.7, ease: OUT });
                });
            } else flash(0.3, o.finale.rank.color);
        }
        function powerIn() {
            const p = R.final.querySelector('.op-power'), b = p.querySelector('b');
            A(p, { opacity: [0, 1], y: [10, 0] }, { duration: 0.4, ease: OUT });
            if (!M) return;
            const end = () => {
                b.textContent = o.finale.rank.hidden ? '???' : String(o.finale.power);
                A(b, { scale: [1.4, 1] }, { type: 'spring', stiffness: 520, damping: 12 });
            };
            if (calm) { end(); return; }
            const c = o.finale.rank.hidden
                ? track(M.animate(0, 1, { duration: 1.4, onUpdate: () => { b.textContent = String(Math.floor(Math.random() * 900 + 100)); } }))
                : track(M.animate(0, Number(o.finale.power) || 0, { duration: 1.6, ease: OUT, onUpdate: v => { b.textContent = String(Math.round(v)); } }));
            after(c, end);
        }
        function endIn() {
            R.end.hidden = false;
            $('.op-controls [data-op="skip"]').hidden = true;
            A([...R.end.querySelectorAll('button')], { opacity: [0, 1], y: [18, 0] }, { type: 'spring', stiffness: 300, damping: 24, delay: M.stagger(0.08) });
            R.end.querySelector('button').focus({ preventScroll: true });
        }

        function frame(n) {
            if (!active || active.el !== el) return;
            const t = clock(n);
            const isFinal = t >= finalAt;
            const build = isFinal ? null : builds.find(b => t >= b.from && t < b.to);
            const inUlt = ultAt !== null && t >= ultAt && t < ultAt + ULT_LEN;
            inBuild = Boolean(build);

            // ---- abertura em preto: linha de luz, "apresenta", título ----
            if (t >= 0.05) once('intro', intro);
            if (t >= INTRO_END - 0.4) once('introOut', introOut);
            if (t >= INTRO_END) once('introGone', () => {
                R.intro.style.display = 'none';
                if (isFinal) return;
                forceKind = calm ? null : 'slam';
                if (U) { fx.color(o.color); fx.reset({ cx: 0.5, cy: 0.47 }); AU({ shock: [0, 1], shockA: [1, 0] }, { duration: 1, ease: OUT }); AU({ flash: [0.5, 0] }, { duration: 0.3 }); }
                else flash(0.6);
            });

            // ---- faixas de cinema ----
            bars(t < INTRO_END ? 'closed' : isFinal ? 'open' : (inUlt || build) ? 'wide' : 'cine');

            // ---- montagem: cortes na batida; na carga, cortes secos e planos fechados ----
            if (inUlt) {
                once('ultCut', () => cut(t, calm ? 'push' : 'face', ULT_LEN, null, 'cut'));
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

            // ---- batida e carga ----
            if (realBeat && t >= INTRO_END && !isFinal) {
                const bi = Math.floor((t - first) / period);
                if (bi !== lastBeat) { lastBeat = bi; kick(((bi % 4) + 4) % 4 === 0 ? 0.04 : 0.018); }
            }
            if (build && !dimOn) {
                dimOn = true;
                A(R.dim, { opacity: [0, 0.5] }, { duration: BUILD * 0.9, ease: 'easeIn' });
                if (U && !glBusy) {
                    // a imagem do clímax já vai para a placa de vídeo
                    (build.to === transformAt ? formShots : pool).slice(0, 6).forEach(s => fx.preload(s.src));
                    fx.color(opColor());
                    fx.reset({ cx: 0.5, cy: 0.47 });
                    AU({ lines: [0, 0.6], inner: [0.8, 0.3] }, { duration: BUILD, ease: 'easeIn' });
                }
            }
            if (!build && dimOn) { dimOn = false; A(R.dim, { opacity: 0 }, { duration: 0.25 }); if (U && !glBusy) AU({ lines: 0 }, { duration: 0.2 }); }

            // ---- frases ----
            const li = lineTimes.findIndex(l => t >= l.at && t < l.at + LINE_LEN);
            if (li !== lineOn) {
                lineOn = li;
                if (li >= 0) showLine(lineTimes[li]); else now0(R.line, { opacity: 0 });
            }
            if (li >= 0 && t > lineTimes[li].at + LINE_LEN - 0.4) once('lineOut' + li, lineOut);

            // ---- créditos na faixa de baixo ----
            if (credits.length && t >= INTRO_END + 0.6 && !isFinal) {
                const since = t - INTRO_END - 0.6;
                const ci = Math.floor(since / CREDIT_LEN) % credits.length;
                const k = Math.floor(since / CREDIT_LEN);
                if (k !== creditOn) { creditOn = k; showCredit(credits[ci]); }
                if (since - k * CREDIT_LEN > CREDIT_LEN - 0.45) once('creditOut' + k, () => A(R.credit, { opacity: 0, y: -8 }, { duration: 0.3, ease: IN }));
            } else if (creditOn !== -1) { creditOn = -1; hide(R.credit); }

            // ---- golpe especial ----
            if (inUlt) once('ult', ultIn);
            if (ultAt !== null && t >= ultAt + ULT_LEN - 0.35 && !isFinal) once('ultOut', ultOut);

            // ---- transformação ----
            if (hasForm && t >= transformAt && !transformed && !isFinal) {
                becomeForm();
                forceKind = calm ? null : 'pull';
                nextHow = 'cut';
                lastKey = '';
                tfIn();
            }
            if (hasForm && t >= transformAt + TF_LEN - 0.4 && !isFinal) once('tfOut', tfOut);

            // ---- final em pôster: nome, rank e poder ----
            if (isFinal) {
                once('final', () => {
                    if (hasForm && !transformed) becomeForm();
                    // pulou no meio: tira o que estava na tela
                    if (R.intro.style.display !== 'none') { R.intro.style.display = 'none'; }
                    [R.ult, R.tf, R.line, R.slab, R.iris, R.dim].forEach(hide);
                    if (U) { const g = AU({ alpha: 0 }, { duration: 0.25 }); after(g, () => { if (fx) { fx.reset(); glBusy = false; } }); }
                    flash(0.7);
                    if (finaleShot) cut(t, 'push', 6, finaleShot, 'fade');
                    finalIn();
                });
                if (t >= finalAt + 1.15) once('rank', rankIn);
                if (t >= finalAt + 1.6) once('power', powerIn);
                if (t >= finalAt + 2.6) once('foot', () => A(R.final.querySelector('.op-final-foot'), { opacity: [0, 1], y: [10, 0] }, { duration: 0.8, ease: OUT }));
                if (t >= finalAt + 4.8) once('end', endIn);
            }
            requestAnimationFrame(frame);
        }

        function reset() {
            stopAll();
            done = {};
            el.innerHTML = html();
            grab();
            mountGL();
            curShot = null;
            el.style.setProperty('--op-color', o.color || '#4ecdc4');
            pool = firstPool;
            shotIdx = 0; imgIdx = -1; kindIdx = 0; lastKey = ''; cutT = -9; forceKind = null; nextHow = null; cutGen++;
            lineOn = -1; creditOn = -1; transformed = false; lastBeat = null; dimOn = false; barState = '';
            startPerf = lastPerf = performance.now(); lastT = 0; synced = false; skipAt = null;
        }

        function close() {
            if (!active || active.el !== el) return;
            active = null;
            window.removeEventListener('resize', fit);
            window.removeEventListener('keydown', onKey, true);
            document.documentElement.classList.remove('op-open');
            el.style.pointerEvents = 'none';
            stopAll();
            if (fx) { fx.destroy(); fx = null; U = null; }
            const c = M && !calm ? M.animate(el, { opacity: 0 }, { duration: 0.25 }) : null;
            after(c, () => el.remove());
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
        const motion = Codex.loadMotion ? Codex.loadMotion().catch(() => null) : Promise.resolve(window.Motion || null);
        Promise.all([preload([...new Set(all)].slice(0, 14), 2200), motion]).then(([, m]) => {
            M = m && m.animate ? m : NO_MOTION;
            if (active && active.el === el) {
                if (!calm) M.animate(el, { opacity: [0, 1] }, { duration: 0.35 });
                startPerf = lastPerf = performance.now();
                requestAnimationFrame(frame);
            }
        });
        return active;
    }

    Codex.Opening = { play, autoStyle, STYLES, close: () => active && active.close() };
})();
