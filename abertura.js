/* 🎬 Modo Abertura: uma abertura de anime montada na hora com a ficha do personagem.
   Fotos trocando na batida da música, frases, golpe especial, transformação e o rank no final.
   Quem chama (index.html) entrega os dados prontos e o relógio da música; aqui só tem a animação. */
(function () {
    'use strict';
    const { escapeHtml, reducedMotion } = Codex;

    // every = quantas batidas cada foto fica na tela (antes do mínimo de tempo)
    const STYLES = {
        heroi: { label: 'Herói', every: 1, motion: 'spark' },
        vilao: { label: 'Vilão', every: 2, motion: 'drift' },
        cosmico: { label: 'Cósmico', every: 4, motion: 'twinkle' },
        calamidade: { label: 'Calamidade', every: 1, motion: 'ember' }
    };
    const ELEMENT_FX = {
        gelo: { color: '#c8f3ff', motion: 'fall' },
        fogo: { color: '#ff8a3d', motion: 'ember' },
        raio: { color: '#ffe36b', motion: 'spark' },
        sombra: { color: '#a58bff', motion: 'drift' },
        cosmos: { color: '#d6c8ff', motion: 'twinkle' },
        natureza: { color: '#9be58a', motion: 'fall' }
    };
    const MIN_CUT = 0.42;          // segundos mínimos entre cortes
    const INTRO_END = 3.2;
    const ULT_LEN = 2.8;
    const LINE_LEN = 2.4;
    const CREDIT_LEN = 3.6;

    // Estilo automático pela ficha
    function autoStyle(ch) {
        const p = ch.profile || {};
        if (ch.rarity === 'calamidades') return 'calamidade';
        if (/vil[aã]o/i.test(p.alinhamento || '')) return 'vilao';
        if (ch.element === 'cosmos' || /planeta|estrela|gal[aá]xia|universo|multiverso/i.test(p.escala || '')) return 'cosmico';
        if (ch.element === 'sombra') return 'vilao';
        return 'heroi';
    }

    function preload(srcs, timeout) {
        return Promise.race([
            Promise.all(srcs.map(src => new Promise(res => {
                const img = new Image();
                img.onload = img.onerror = res;
                img.src = src;
            }))),
            new Promise(res => setTimeout(res, timeout))
        ]);
    }

    let active = null;

    /**
     * o = {
     *   name, emoji, element, color, style ('' = automático), character (para o estilo automático),
     *   lines: [], credits: [], ultimate: { name, kicker } | null,
     *   baseImages: [], form: { name, images: [], color, rankFrom, rankTo } | null,
     *   finale: { image, rank: { rank, color, hidden }, power, label },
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

        // ---------- linha do tempo ----------
        const hasForm = Boolean(o.form && o.form.images.length);
        let transformAt = hasForm ? (Number(o.transformAt) > 0 ? o.transformAt : 20) : null;
        if (transformAt !== null) transformAt = Math.max(INTRO_END + 4, transformAt);
        let finalAt = Number(o.rankAt) > 0 ? o.rankAt : (hasForm ? transformAt + 12 : 24);
        finalAt = Math.max(finalAt, (transformAt || INTRO_END) + 6);
        const ultAt = o.ultimate ? (hasForm ? Math.max(INTRO_END + 1, transformAt - ULT_LEN - 0.6) : Math.max(INTRO_END + 2, finalAt - ULT_LEN - 4)) : null;

        const period = o.beat && o.beat.period > 0 ? o.beat.period : 0.5;
        const first = o.beat ? o.beat.first : 0;
        const beatsPerCut = calm ? Math.max(1, Math.round(4 / period)) : Math.max(style.every, Math.ceil(MIN_CUT / period));

        // frases espalhadas na montagem, longe do golpe especial
        const lines = (o.lines || []).filter(Boolean).slice(0, 8);
        const lineTimes = [];
        if (lines.length) {
            const from = INTRO_END + 1.2, to = finalAt - 2.5;
            const step = (to - from) / lines.length;
            let cursor = from; // uma frase nunca encavala na outra
            lines.forEach((text, i) => {
                let at = Math.max(from + step * i + step * 0.25, cursor);
                for (let k = 0; k < 2; k++) {
                    if (ultAt !== null && at + LINE_LEN > ultAt - 0.3 && at < ultAt + ULT_LEN + 0.3) at = ultAt + ULT_LEN + 0.4;
                    if (transformAt !== null && at < transformAt + 2 && at + LINE_LEN > transformAt - 0.3) at = transformAt + 2;
                }
                if (at + LINE_LEN < finalAt - 0.5) { lineTimes.push({ at, text }); cursor = at + LINE_LEN + 0.3; }
            });
        }
        const credits = (o.credits || []).filter(Boolean);
        const introImg = o.baseImages[0] || o.finale.image || '';

        // ---------- tela ----------
        const el = document.createElement('div');
        el.className = `op op-${styleKey}${calm ? ' is-calm' : ''}`;
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', `Abertura de ${o.name}`);
        el.style.setProperty('--op-color', o.color || '#4ecdc4');
        el.style.setProperty('--op-fx', fxColor);
        el.innerHTML = `
            <canvas class="op-fx" aria-hidden="true"></canvas>
            <div class="op-stage" aria-hidden="true"><div class="op-shot"><img alt=""></div><div class="op-shot"><img alt=""></div></div>
            <div class="op-tint" aria-hidden="true"></div>
            <div class="op-intro" aria-hidden="true">
                <p class="op-kicker">Character Codex apresenta</p>
                ${introImg ? `<div class="op-emblem has-img"><img src="${escapeHtml(introImg)}" alt=""></div>` : `<div class="op-emblem">${escapeHtml(o.emoji || '✦')}</div>`}
            </div>
            <p class="op-line" aria-live="polite"></p>
            <div class="op-ult" aria-hidden="true"><span class="op-ult-kicker">${escapeHtml((o.ultimate && o.ultimate.kicker) || 'Golpe especial')}</span><b class="op-ult-name">${escapeHtml((o.ultimate && o.ultimate.name) || '')}</b></div>
            <div class="op-final">
                <div class="op-final-art" aria-hidden="true">${o.finale.image ? `<img src="${escapeHtml(o.finale.image)}" alt="">` : `<span>${escapeHtml(o.emoji || '👤')}</span>`}</div>
                <div class="op-final-info">
                    <p class="op-final-label">${escapeHtml(o.finale.label || '')}</p>
                    <h2 class="op-name">${escapeHtml(o.name)}</h2>
                    <div class="op-rank" style="--rank-color: ${escapeHtml(o.finale.rank.color)}"><b>${escapeHtml(o.finale.rank.rank)}</b><span>Rank</span></div>
                    <p class="op-power">Poder <b>0</b></p>
                </div>
            </div>
            <p class="op-credit" aria-hidden="true"></p>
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

        // ---------- partículas ----------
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
        const parts = Array.from({ length: calm ? 26 : 70 }, () => ({
            x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2,
            v: 0.02 + Math.random() * 0.06, a: Math.random() * Math.PI * 2, tw: Math.random() * 6
        }));
        let burst = 0;
        function drawParts(dt, t) {
            ctx.clearRect(0, 0, W, H);
            ctx.fillStyle = fxColor;
            const speed = (calm ? 0.35 : 1) * (1 + burst * 6);
            parts.forEach(p => {
                if (motion === 'fall') { p.y += p.v * dt * speed; p.x += Math.sin(t + p.a) * 0.0006 * speed; }
                else if (motion === 'ember') { p.y -= p.v * dt * speed * 1.4; p.x += Math.sin(t * 2 + p.a) * 0.001 * speed; }
                else if (motion === 'drift') { p.x += Math.cos(p.a + t * 0.3) * p.v * dt * 0.5 * speed; p.y += Math.sin(p.a + t * 0.2) * p.v * dt * 0.4 * speed; }
                else if (motion === 'spark') { p.x += Math.cos(p.a) * p.v * dt * 1.6 * speed; p.y += Math.sin(p.a) * p.v * dt * 1.6 * speed; }
                else { p.y -= p.v * dt * 0.15 * speed; }
                if (p.y > 1.05) p.y = -0.05; if (p.y < -0.05) p.y = 1.05;
                if (p.x > 1.05) p.x = -0.05; if (p.x < -0.05) p.x = 1.05;
                const alpha = motion === 'twinkle' ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + p.tw)) : 0.75;
                ctx.globalAlpha = alpha;
                ctx.beginPath();
                ctx.arc(p.x * W, p.y * H, p.r * (motion === 'twinkle' ? 1.2 : 1), 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.globalAlpha = 1;
            burst = Math.max(0, burst - dt * 1.5);
        }

        // ---------- cortes ----------
        let shotIdx = 0, lastCut = -1, imgIdx = -1, pool = o.baseImages.length ? o.baseImages : [o.finale.image].filter(Boolean);
        function cut(t) {
            if (!pool.length) return;
            imgIdx = (imgIdx + 1) % pool.length;
            const next = shots[shotIdx = 1 - shotIdx];
            const img = next.querySelector('img');
            img.src = pool[imgIdx];
            next.style.setProperty('--ox', `${20 + Math.random() * 60}%`);
            next.style.setProperty('--oy', `${10 + Math.random() * 40}%`);
            next.classList.remove('is-on');
            void next.offsetWidth;
            next.classList.add('is-on');
            shots[1 - shotIdx].classList.remove('is-on');
            if (!calm) {
                if (styleKey === 'heroi') flash(0.28);
                if (styleKey === 'vilao' || styleKey === 'calamidade') pulse('is-glitch', 260);
                if (styleKey === 'calamidade' && Math.random() < 0.35) pulse('is-shake', 300);
            }
        }
        function flash(power) {
            const f = $('.op-flash');
            f.style.setProperty('--flash', power);
            f.classList.remove('is-on'); void f.offsetWidth; f.classList.add('is-on');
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

        function frame(now) {
            if (!active || active.el !== el) return;
            const t = clock(now);
            const dt = Math.min(0.1, (now - (frame.prev || now)) / 1000);
            frame.prev = now;
            drawParts(dt, now / 1000);

            // abertura
            el.classList.toggle('is-intro', t < INTRO_END);
            if (t >= INTRO_END - 0.4) once('introOut', () => { burst = 1; flash(calm ? 0 : 0.6); });

            // montagem (fotos no ritmo)
            if (t >= INTRO_END && t < finalAt) {
                const beat = Math.floor((t - first) / period);
                const slot = Math.floor(beat / beatsPerCut);
                if (slot !== lastCut) { lastCut = slot; cut(t); }
            }

            // frases
            const li = lineTimes.findIndex(l => t >= l.at && t < l.at + LINE_LEN);
            if (li !== lineOn) {
                lineOn = li;
                lineEl.classList.remove('is-on');
                if (li >= 0) { lineEl.textContent = lineTimes[li].text; void lineEl.offsetWidth; lineEl.classList.add('is-on'); }
            }

            // créditos no canto
            if (credits.length && t >= 1 && t < finalAt) {
                const ci = Math.floor((t - 1) / CREDIT_LEN) % credits.length;
                if (ci !== creditOn) {
                    creditOn = ci;
                    creditEl.classList.remove('is-on');
                    creditEl.textContent = credits[ci];
                    void creditEl.offsetWidth;
                    creditEl.classList.add('is-on');
                }
            } else if (creditOn !== -1 && t >= finalAt) { creditOn = -1; creditEl.classList.remove('is-on'); }

            // golpe especial
            el.classList.toggle('is-ult', ultAt !== null && t >= ultAt && t < ultAt + ULT_LEN);
            if (ultAt !== null && t >= ultAt) once('ult', () => { burst = 1; flash(calm ? 0 : 0.8); if (!calm) pulse('is-shake', 450); });

            // transformação
            if (hasForm && t >= transformAt && !transformed) {
                transformed = true;
                pool = o.form.images;
                imgIdx = -1;
                el.style.setProperty('--op-color', o.form.color || o.color);
                burst = 1;
                Codex.transformFx({
                    name: o.form.name, kicker: o.name, color: o.form.color || o.color, rarity: o.form.rarity || '',
                    image: o.form.images[0] || '', emoji: o.emoji, rankFrom: o.form.rankFrom, rankTo: o.form.rankTo, quick: true
                });
            }

            // final: nome, rank e poder
            el.classList.toggle('is-final', t >= finalAt);
            if (t >= finalAt) {
                once('final', () => { flash(calm ? 0 : 0.9); burst = 1; });
                if (t >= finalAt + 0.9) once('rank', () => { el.classList.add('is-rank'); if (!calm) pulse('is-shake', 380); });
                if (t >= finalAt + 1.5 && !powerAnim) powerAnim = now;
                if (powerAnim) {
                    const k = Math.min(1, (now - powerAnim) / 1600);
                    if (o.finale.rank.hidden) powerEl.textContent = k < 1 ? String(Math.floor(Math.random() * 900 + 100)) : '???';
                    else powerEl.textContent = String(Math.round(o.finale.power * (1 - Math.pow(1 - k, 3))));
                }
                if (t >= finalAt + 4.5) once('end', () => {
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
            el.classList.remove('is-final', 'is-rank', 'is-ult');
            $('.op-end').hidden = true;
            $('.op-controls [data-op="skip"]').hidden = false;
            pool = o.baseImages.length ? o.baseImages : [o.finale.image].filter(Boolean);
            imgIdx = -1; lastCut = -1; lineOn = -1; creditOn = -1; transformed = false; powerAnim = null;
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
            if (b.dataset.op === 'skip') { skipAt = performance.now(); lineEl.classList.remove('is-on'); }
            if (b.dataset.op === 'replay') { reset(); if (o.onReplay) o.onReplay(); $('[data-op="skip"]').focus(); }
        });

        active = { el, close };
        $('[data-op="skip"]').focus({ preventScroll: true });
        preload([...o.baseImages.slice(0, 3), o.finale.image].filter(Boolean), 1800).then(() => {
            if (active && active.el === el) { startPerf = lastPerf = performance.now(); requestAnimationFrame(frame); }
        });
        return active;
    }

    Codex.Opening = { play, autoStyle, STYLES, close: () => active && active.close() };
})();
