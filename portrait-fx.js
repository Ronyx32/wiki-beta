/* ==========================================================
   ✨ Retrato vivo: efeitos desenhados num <canvas> por cima da arte
   - partículas do elemento (gelo, fogo, raio, sombra, cosmos, natureza)
   - energia pulsando nas partes que já brilham na arte (automático)
   - olhos que brilham (pontos marcados no editor)
   - partes ao vento (máscara pintada no editor)
   - profundidade: personagem recortado do fundo (máscara pintada no editor)
   - névoa passando e relâmpagos
   Precisa de shared.js antes. Respeita "reduzir movimento".
   ========================================================== */
(function () {
    const reduced = () => Codex.reducedMotion.matches;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    const ELEMENTS = [
        { key: 'gelo', label: 'Gelo', icon: '❄️' },
        { key: 'fogo', label: 'Fogo', icon: '🔥' },
        { key: 'raio', label: 'Raio', icon: '⚡' },
        { key: 'sombra', label: 'Sombra', icon: '🌑' },
        { key: 'cosmos', label: 'Cosmos', icon: '🌌' },
        { key: 'natureza', label: 'Natureza', icon: '🍃' }
    ];

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w));
        c.height = Math.max(1, Math.round(h));
        return c;
    }

    // Desfoque que funciona em todo navegador: reduz e amplia de novo
    function softBlur(src, w, h, factor) {
        const s = makeCanvas(w / factor, h / factor);
        const sx = s.getContext('2d');
        sx.imageSmoothingQuality = 'high';
        sx.drawImage(src, 0, 0, s.width, s.height);
        const o = makeCanvas(w, h);
        const ox = o.getContext('2d');
        ox.imageSmoothingQuality = 'high';
        ox.drawImage(s, 0, 0, w, h);
        return o;
    }

    // ---------- máscara: grade de bits sobre a imagem inteira ("96x171:base64") ----------
    const Mask = {
        create(w, h, fill) { return { w, h, bits: new Uint8Array(w * h).fill(fill ? 1 : 0) }; },
        encode(m) {
            if (!m || !m.bits.some(Boolean)) return '';
            const bytes = new Uint8Array(Math.ceil((m.w * m.h) / 8));
            m.bits.forEach((b, i) => { if (b) bytes[i >> 3] |= 1 << (i & 7); });
            let s = '';
            bytes.forEach(b => { s += String.fromCharCode(b); });
            return `${m.w}x${m.h}:${btoa(s)}`;
        },
        decode(str) {
            const m = /^(\d{1,3})x(\d{1,4}):([A-Za-z0-9+/=]+)$/.exec(String(str || ''));
            if (!m) return null;
            const w = Number(m[1]), h = Number(m[2]);
            if (!w || !h || w * h > 250000) return null;
            let raw;
            try { raw = atob(m[3]); } catch { return null; }
            const bits = new Uint8Array(w * h);
            for (let i = 0; i < w * h; i++) bits[i] = ((raw.charCodeAt(i >> 3) || 0) >> (i & 7)) & 1;
            return { w, h, bits };
        },
        toCanvas(m) {
            const c = makeCanvas(m.w, m.h);
            const x = c.getContext('2d');
            const d = x.createImageData(m.w, m.h);
            for (let i = 0; i < m.bits.length; i++) {
                if (!m.bits[i]) continue;
                d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255;
                d.data[i * 4 + 3] = 255;
            }
            x.putImageData(d, 0, 0);
            return c;
        }
    };

    // Contorno que cobre quase a imagem toda (ou quase nada) não separa o personagem do fundo
    function usefulCut(m) {
        if (!m) return null;
        const cover = m.bits.reduce((a, b) => a + b, 0) / m.bits.length;
        return cover > 0.85 || cover < 0.02 ? null : m;
    }

    // "45.5% 22%" → {x: 0.455, y: 0.22}
    function parsePoint(str) {
        const m = /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/.exec(String(str || ''));
        return m ? { x: clamp(Number(m[1]), 0, 100) / 100, y: clamp(Number(m[2]), 0, 100) / 100 } : null;
    }

    // ---------- ⚡ energia: acha as partes luminosas e coloridas da arte ----------
    function boxBlur(src, w, h, r) {
        const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
        for (let y = 0; y < h; y++) {
            let sum = 0;
            for (let x = -r; x <= r; x++) sum += src[y * w + clamp(x, 0, w - 1)];
            for (let x = 0; x < w; x++) {
                tmp[y * w + x] = sum / (2 * r + 1);
                sum += src[y * w + clamp(x + r + 1, 0, w - 1)] - src[y * w + clamp(x - r, 0, w - 1)];
            }
        }
        for (let x = 0; x < w; x++) {
            let sum = 0;
            for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
            for (let y = 0; y < h; y++) {
                out[y * w + x] = sum / (2 * r + 1);
                sum += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x];
            }
        }
        return out;
    }

    function energyMap(img) {
        const aw = 200;
        const ah = Math.round((aw * img.naturalHeight) / img.naturalWidth);
        const c = makeCanvas(aw, ah);
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, aw, ah);
        let d;
        try { d = x.getImageData(0, 0, aw, ah); } catch { return null; } // imagem de outro site: sem leitura
        const n = aw * ah, V = new Float32Array(n), S = new Float32Array(n), skin = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
            const r = d.data[i * 4] / 255, g = d.data[i * 4 + 1] / 255, b = d.data[i * 4 + 2] / 255;
            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            V[i] = max;
            S[i] = max ? (max - min) / max : 0;
            // tom de pele (laranja pouco saturado) não é energia; brasa e fogo são bem mais saturados
            const hue = max === min ? 0 : max === r ? (60 * ((g - b) / (max - min)) + 360) % 360 : max === g ? 60 * ((b - r) / (max - min)) + 120 : 60 * ((r - g) / (max - min)) + 240;
            skin[i] = hue >= 8 && hue <= 50 && S[i] < 0.72 ? 1 : 0;
        }
        const around = boxBlur(V, aw, ah, 4);
        const out = x.createImageData(aw, ah);
        let lit = 0;
        for (let i = 0; i < n; i++) {
            // mais clara que a vizinhança, colorida e luminosa: linhas de energia, raios, veias brilhantes
            if (skin[i] || V[i] < 0.75) continue;
            const k = clamp((V[i] - around[i] - 0.1) * 4, 0, 1) * clamp((S[i] - 0.55) * 3, 0, 1);
            if (k < 0.06) continue;
            lit++;
            out.data[i * 4] = d.data[i * 4];
            out.data[i * 4 + 1] = d.data[i * 4 + 1];
            out.data[i * 4 + 2] = d.data[i * 4 + 2];
            out.data[i * 4 + 3] = Math.round(k * 255);
        }
        if (lit / n < 0.001) return null;
        x.putImageData(out, 0, 0);
        return c;
    }

    // ---------- partículas de cada elemento (coordenadas em px de CSS) ----------
    const FX = {
        gelo: {
            count: 26, fog: [220, 240, 255],
            spawn(p, W, H, first) {
                Object.assign(p, { x: rand(0, W), y: first ? rand(0, H) : rand(-16, -4), r: rand(0.7, 2.2), vy: rand(9, 22), sw: rand(0.6, 1.7), ph: rand(0, 6.3), a: rand(0.55, 0.95) });
            },
            step(p, dt, t, W, H) { p.y += p.vy * dt; p.x += Math.sin(t * p.sw + p.ph) * 9 * dt; return p.y < H + 6; },
            draw(c, p) {
                c.fillStyle = `rgba(236, 248, 255, ${p.a})`;
                c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
            }
        },
        fogo: {
            count: 22, fog: [70, 45, 40], glow: true,
            spawn(p, W, H, first) {
                Object.assign(p, { x: rand(0, W), y: first ? rand(H * 0.3, H) : H + rand(0, 10), vx: rand(-6, 6), vy: rand(-46, -20), life: rand(1.4, 3.4), age: first ? rand(0, 1.2) : 0, r: rand(0.8, 2.1), ph: rand(0, 6.3), hue: rand(18, 44) });
            },
            step(p, dt, t) { p.age += dt; p.x += (p.vx + Math.sin(t * 3 + p.ph) * 10) * dt; p.y += p.vy * dt; return p.age < p.life && p.y > -10; },
            draw(c, p, t) {
                const a = (1 - p.age / p.life) * (0.65 + 0.35 * Math.sin(t * 18 + p.ph));
                c.fillStyle = `hsla(${p.hue}, 100%, 62%, ${clamp(a, 0, 1)})`;
                c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
            }
        },
        raio: {
            count: 10, fog: null, glow: true, bolts: true,
            spawn(p, W, H) { Object.assign(p, { x: rand(0, W), y: rand(0, H), len: rand(3, 8), ang: rand(0, 6.3), life: rand(0.12, 0.5), age: 0 }); },
            step(p, dt) { p.age += dt; return p.age < p.life; },
            draw(c, p, t, color) {
                const a = 1 - p.age / p.life;
                c.strokeStyle = Codex.hexToRgba(color, a);
                c.lineWidth = 1.2;
                c.beginPath();
                c.moveTo(p.x, p.y);
                c.lineTo(p.x + Math.cos(p.ang) * p.len, p.y + Math.sin(p.ang) * p.len);
                c.lineTo(p.x + Math.cos(p.ang + 0.8) * p.len * 1.6, p.y + Math.sin(p.ang + 0.8) * p.len * 1.6);
                c.stroke();
            }
        },
        sombra: {
            count: 16, fog: [24, 8, 40],
            spawn(p, W, H, first) {
                const mote = Math.random() < 0.4;
                Object.assign(p, { mote, x: rand(0, W), y: first ? rand(0, H) : H + rand(0, 20), r: mote ? rand(0.8, 1.6) : rand(9, 22), vy: mote ? rand(-12, -5) : rand(-12, -5), life: rand(3, 6), age: first ? rand(0, 2) : 0, ph: rand(0, 6.3) });
            },
            step(p, dt, t) { p.age += dt; p.y += p.vy * dt; p.x += Math.sin(t * 0.8 + p.ph) * 6 * dt; return p.age < p.life; },
            draw(c, p) {
                const a = Math.sin((p.age / p.life) * Math.PI);
                if (p.mote) {
                    c.fillStyle = `rgba(190, 140, 255, ${0.8 * a})`;
                    c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
                    return;
                }
                const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
                g.addColorStop(0, `rgba(28, 6, 48, ${0.5 * a})`);
                g.addColorStop(1, 'rgba(28, 6, 48, 0)');
                c.fillStyle = g;
                c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
            }
        },
        cosmos: {
            count: 30, fog: [140, 90, 255], glow: true,
            spawn(p, W, H) { Object.assign(p, { x: rand(0, W), y: rand(0, H), r: rand(0.5, 1.7), tw: rand(1, 3.2), ph: rand(0, 6.3), vx: rand(1, 4), hue: [200, 270, 300, 0][Math.floor(rand(0, 4))] }); },
            step(p, dt, t, W) { p.x += p.vx * dt; if (p.x > W + 4) p.x = -4; return true; },
            draw(c, p, t) {
                const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * p.tw + p.ph));
                c.fillStyle = p.hue ? `hsla(${p.hue}, 90%, 82%, ${a})` : `rgba(255, 255, 255, ${a})`;
                c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
                if (p.r > 1.3) {
                    c.strokeStyle = `rgba(255, 255, 255, ${a * 0.7})`;
                    c.lineWidth = 0.6;
                    c.beginPath();
                    c.moveTo(p.x - p.r * 3, p.y); c.lineTo(p.x + p.r * 3, p.y);
                    c.moveTo(p.x, p.y - p.r * 3); c.lineTo(p.x, p.y + p.r * 3);
                    c.stroke();
                }
            }
        },
        natureza: {
            count: 14, fog: [190, 255, 200],
            spawn(p, W, H, first) {
                Object.assign(p, { x: rand(0, W), y: first ? rand(0, H) : rand(-14, -4), s: rand(2.6, 4.6), vy: rand(11, 21), rot: rand(0, 6.3), vr: rand(-2, 2), sw: rand(0.6, 1.4), ph: rand(0, 6.3), hue: rand(78, 135) });
            },
            step(p, dt, t, W, H) { p.y += p.vy * dt; p.x += Math.sin(t * p.sw + p.ph) * 16 * dt; p.rot += p.vr * dt; return p.y < H + 8; },
            draw(c, p) {
                c.save();
                c.translate(p.x, p.y);
                c.rotate(p.rot);
                c.fillStyle = `hsla(${p.hue}, 55%, 48%, 0.85)`;
                c.beginPath(); c.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 7); c.fill();
                c.restore();
            }
        }
    };

    // Campo de partículas de um elemento
    function particleField(cfg, density) {
        const list = [];
        return {
            resize(W, H) {
                const n = Math.round(cfg.count * density * clamp((W * H) / (200 * 267), 0.5, 2.6));
                list.length = 0;
                for (let i = 0; i < n; i++) { const p = { front: Math.random() < 0.55 }; cfg.spawn(p, W, H, true); list.push(p); }
            },
            step(dt, t, W, H) {
                list.forEach(p => { if (!cfg.step(p, dt, t, W, H)) cfg.spawn(p, W, H, false); });
            },
            draw(c, t, color, front, alpha) {
                c.save();
                if (cfg.glow) c.globalCompositeOperation = 'lighter';
                list.forEach(p => {
                    if (front !== null && p.front !== front) return;
                    c.globalAlpha = (front === false ? 0.6 : 1) * alpha;
                    cfg.draw(c, p, t, color);
                });
                c.restore();
            }
        };
    }

    // Faixa de névoa que se repete na horizontal (sem emenda)
    function makeFog(W, H, rgb, dpr) {
        const fw = W * 2, fh = H * 0.5;
        const c = makeCanvas(fw * dpr, fh * dpr);
        const x = c.getContext('2d');
        x.scale(dpr, dpr);
        for (let i = 0; i < 14; i++) {
            const cx = rand(0, fw), cy = rand(fh * 0.25, fh * 0.75), r = rand(W * 0.18, W * 0.38), a = rand(0.22, 0.45);
            [cx - fw, cx, cx + fw].forEach(px => {
                const g = x.createRadialGradient(px, cy, 0, px, cy, r);
                g.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`);
                g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
                x.fillStyle = g;
                x.fillRect(px - r, cy - r, r * 2, r * 2);
            });
        }
        return c;
    }

    // ==========================================================
    // host: elemento do retrato (position: relative; overflow: hidden)
    // opts: { src, fallbackSrc, focus "50% 18%", color, element, eyes[], windMask, cutMask, ambientHost,
    //         beat: função que devolve em que batida a música está (ex.: 12.4) ou null quando parada }
    // ==========================================================
    function livePortrait(host, opts) {
        const cfg = FX[opts.element] || null;
        const eyes = (Array.isArray(opts.eyes) ? opts.eyes : []).map(parsePoint).filter(Boolean).slice(0, 4);
        const windM = Mask.decode(opts.windMask);
        const cutM = usefulCut(Mask.decode(opts.cutMask));
        const focus = parsePoint(opts.focus) || { x: 0.5, y: 0.18 };
        const color = opts.color || '#4ecdc4';
        const st = {
            stopped: false, raf: 0, visible: true, last: 0, t0: performance.now(), burstT: -99,
            img: null, energy: null, W: 0, H: 0, dpr: 1, layers: {}, rect: null,
            ptr: { x: 0, y: 0 }, cur: { x: 0, y: 0 }, bolt: null, lastBeat: -1, nextBolt: rand(2, 5), fogFront: null, fogBack: null, rows: null
        };
        let cv = null, ctx = null, amb = null, actx = null, field = null, ambField = null;
        const cleanups = [];

        async function load(src) {
            const im = new Image();
            im.decoding = 'async';
            im.src = src;
            await im.decode();
            return im;
        }

        async function init() {
            if (opts.src) {
                try { st.img = await load(opts.src); }
                catch {
                    if (opts.fallbackSrc && opts.fallbackSrc !== opts.src) { try { st.img = await load(opts.fallbackSrc); } catch {} }
                }
                if (st.stopped) return;
                if (st.img) st.energy = energyMap(st.img);
            }
            const hasArt = Boolean(st.img && (st.energy || eyes.length || windM || cutM || opts.beat));
            if (!hasArt && !cfg) return; // nada para animar
            cv = makeCanvas(1, 1);
            cv.className = 'lp-canvas';
            cv.setAttribute('aria-hidden', 'true');
            host.appendChild(cv);
            ctx = cv.getContext('2d');
            if (cfg) {
                field = particleField(cfg, 1);
                if (opts.ambientHost && !reduced()) {
                    amb = makeCanvas(1, 1);
                    amb.className = 'lp-ambient';
                    amb.setAttribute('aria-hidden', 'true');
                    opts.ambientHost.appendChild(amb);
                    actx = amb.getContext('2d');
                    ambField = particleField(cfg, 0.45);
                }
            }
            build();
            requestAnimationFrame(() => cv && cv.classList.add('is-on'));

            const ro = new ResizeObserver(() => { clearTimeout(st.rt); st.rt = setTimeout(() => { build(); if (reduced()) frame(performance.now()); }, 120); });
            ro.observe(host);
            cleanups.push(() => ro.disconnect());
            const io = new IntersectionObserver(entries => { st.visible = entries[0].isIntersecting; kick(); });
            io.observe(host);
            cleanups.push(() => io.disconnect());
            const onVis = () => kick();
            document.addEventListener('visibilitychange', onVis);
            cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
            {
                // profundidade: o mouse (ou inclinar o celular) move o personagem, o fundo e as partículas em velocidades diferentes
                const onMove = e => {
                    if (e.pointerType === 'touch') return;
                    const r = host.getBoundingClientRect();
                    st.ptr.x = clamp((e.clientX - (r.left + r.width / 2)) / Math.max(r.width * 1.6, window.innerWidth * 0.45), -1, 1);
                    st.ptr.y = clamp((e.clientY - (r.top + r.height / 2)) / Math.max(r.height * 1.6, window.innerHeight * 0.45), -1, 1);
                };
                const onTilt = e => {
                    if (e.gamma == null) return;
                    st.ptr.x = clamp(e.gamma / 25, -1, 1);
                    st.ptr.y = clamp((e.beta - 40) / 25, -1, 1);
                };
                window.addEventListener('pointermove', onMove, { passive: true });
                window.addEventListener('deviceorientation', onTilt);
                cleanups.push(() => { window.removeEventListener('pointermove', onMove); window.removeEventListener('deviceorientation', onTilt); });
            }
            if (reduced()) frame(performance.now()); else kick();
        }

        function build() {
            const W = host.clientWidth, H = host.clientHeight;
            if (!W || !H || !cv) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            Object.assign(st, { W, H, dpr });
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
            const PW = cv.width, PH = cv.height;
            const L = st.layers = {};
            if (st.img) {
                const iw = st.img.naturalWidth, ih = st.img.naturalHeight;
                const zoom = cutM ? 1.07 : 1;
                const s = Math.max(PW / iw, PH / ih) * zoom;
                const dw = iw * s, dh = ih * s;
                const rect = st.rect = { x: (PW - dw) * focus.x, y: (PH - dh) * focus.y, w: dw, h: dh };
                const base = L.base = makeCanvas(PW, PH);
                const bx = base.getContext('2d');
                bx.imageSmoothingQuality = 'high';
                bx.drawImage(st.img, rect.x, rect.y, rect.w, rect.h);
                const maskLayer = (m, soft) => {
                    const c = makeCanvas(PW, PH);
                    const x = c.getContext('2d');
                    x.imageSmoothingQuality = 'high';
                    x.drawImage(Mask.toCanvas(m), rect.x, rect.y, rect.w, rect.h);
                    return soft ? softBlur(c, PW, PH, soft) : c;
                };
                if (cutM) {
                    const cut = maskLayer(cutM, 2);
                    const ch = L.char = makeCanvas(PW, PH);
                    const cx = ch.getContext('2d');
                    cx.drawImage(base, 0, 0);
                    cx.globalCompositeOperation = 'destination-in';
                    cx.drawImage(cut, 0, 0);
                    // fundo sem o personagem: a área dele vira um borrão (o personagem se move por cima)
                    const grow = softBlur(cut, PW, PH, 6);
                    const fill = L.fill = softBlur(base, PW, PH, 14);
                    const fx = fill.getContext('2d');
                    fx.globalCompositeOperation = 'destination-in';
                    fx.drawImage(grow, 0, 0);
                    fx.drawImage(grow, 0, 0);
                }
                if (windM) {
                    L.wind = maskLayer(windM, 2);
                    L.tmp = makeCanvas(PW, PH);
                    // só as linhas com vento são redesenhadas
                    const a = L.wind.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, PW, PH).data;
                    st.rows = new Uint8Array(PH);
                    for (let y = 0; y < PH; y++) {
                        for (let x = 3; x < PW * 4; x += 16) { if (a[y * PW * 4 + x] > 8) { st.rows[y] = 1; break; } }
                    }
                }
                if (st.energy) {
                    const e = makeCanvas(PW, PH);
                    const ex = e.getContext('2d');
                    ex.drawImage(st.energy, rect.x, rect.y, rect.w, rect.h);
                    const glow = L.energy = softBlur(e, PW, PH, 4);
                    const gx = glow.getContext('2d');
                    gx.globalCompositeOperation = 'lighter';
                    gx.drawImage(e, 0, 0);
                }
            }
            if (cfg && cfg.fog && !reduced()) {
                st.fogFront = makeFog(W, H, cfg.fog, dpr);
                st.fogBack = makeFog(W, H, cfg.fog, dpr);
            }
            if (field) field.resize(W, H);
            if (amb) {
                const aw = opts.ambientHost.clientWidth + 40, ah = opts.ambientHost.clientHeight + 60;
                amb.width = Math.round(aw * dpr);
                amb.height = Math.round(ah * dpr);
                ambField.resize(aw, ah);
            }
        }

        function kick() {
            if (st.stopped || reduced()) return;
            const run = st.visible && document.visibilityState === 'visible';
            if (run && !st.raf) { st.last = performance.now(); st.raf = requestAnimationFrame(loop); }
            if (!run && st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
        }

        function loop(now) {
            st.raf = 0;
            if (st.stopped) return;
            frame(now);
            kick();
        }

        function drawFog(fog, y, speed, alpha, t) {
            if (!fog) return;
            const { dpr, W } = st;
            const off = (((t * speed) % (W * 2)) + W * 2) % (W * 2);
            ctx.globalAlpha = alpha;
            ctx.drawImage(fog, -off * dpr, y * dpr);
            ctx.drawImage(fog, (W * 2 - off) * dpr, y * dpr);
            ctx.globalAlpha = 1;
        }

        function frame(now) {
            if (!ctx || !st.W) return;
            const t = (now - st.t0) / 1000;
            const dt = Math.min(0.05, (now - (st.last || now)) / 1000);
            st.last = now;
            const still = reduced();
            const { W, H, dpr, layers: L } = st;
            const PW = cv.width, PH = cv.height;
            const burst = clamp(1 - (t - st.burstT) / 1.6, 0, 1);

            // 🥁 batida do tema: pico na batida, que some até a próxima
            let beat = 0, strong = 0, phrase = 0, onBeat = false;
            const b = !still && opts.beat ? opts.beat() : null;
            if (b != null && Number.isFinite(b) && b >= 0) {
                onBeat = true;
                const n = Math.floor(b);
                beat = Math.exp(-(b - n) * 5);
                strong = n % 4 === 0 ? beat : 0;   // batida forte do compasso
                phrase = n % 16 === 0 ? beat : 0;  // começo de frase
                if (n !== st.lastBeat) {
                    st.lastBeat = n;
                    if (n % 16 === 0 && cfg && cfg.bolts && !st.bolt) st.nextBolt = t; // relâmpago no começo da frase
                }
            }
            const kick = 1 + beat * 2.2;
            const zoom = 1 + 0.012 * beat + 0.01 * phrase;
            const artT = () => ctx.setTransform(zoom, 0, 0, zoom, (PW * (1 - zoom)) / 2, (PH * (1 - zoom)) / 2);

            // balanço automático + mouse/inclinação (só com o personagem recortado)
            st.cur.x += (st.ptr.x - st.cur.x) * Math.min(1, dt * 4);
            st.cur.y += (st.ptr.y - st.cur.y) * Math.min(1, dt * 4);
            const sx = still ? 0 : Math.sin(t * 0.5) * 0.45 + st.cur.x;
            const sy = still ? 0 : Math.cos(t * 0.37) * 0.3 + st.cur.y;
            const k = Math.min(W, H) / 150 * dpr;
            // 2.5D: fundo para um lado, personagem para o outro, partículas da frente ainda mais
            const bg = cutM ? { x: -sx * 3 * k, y: -sy * 2 * k } : { x: 0, y: 0 };
            const fg = cutM ? { x: sx * 5.5 * k, y: sy * 3.8 * k } : { x: 0, y: 0 };
            const near = { x: (st.cur.x * 9 + (cutM ? sx : 0) * 3) * k, y: (st.cur.y * 7 + (cutM ? sy : 0) * 2) * k };

            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, PW, PH);
            artT();
            if (L.base) {
                ctx.drawImage(L.base, bg.x, bg.y);
                if (L.fill) ctx.drawImage(L.fill, bg.x, bg.y);
            }
            if (!still) drawFog(st.fogBack, H * 0.02, -5, 0.45, t);

            // partículas de trás (passam atrás do personagem recortado)
            if (field && !still) {
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                field.step(dt * kick, t, W, H);
                if (L.char) field.draw(ctx, t, color, false, 1);
                artT();
            }
            if (L.char) ctx.drawImage(L.char, fg.x, fg.y);

            // 🌬️ partes ao vento: linhas deslocadas, só dentro da máscara pintada
            if (L.wind && !still) {
                const tx = L.tmp.getContext('2d');
                tx.globalCompositeOperation = 'source-over';
                tx.clearRect(0, 0, PW, PH);
                const amp = clamp(2.2 * k, 1.5 * dpr, 6 * dpr);
                const step = Math.max(1, Math.round(dpr));
                for (let y = 0; y < PH; y += step) {
                    if (!st.rows[y]) continue;
                    const v = y / PH;
                    const shift = amp * (Math.sin(t * 1.7 + v * 9) * 0.7 + Math.sin(t * 2.9 + v * 23) * 0.3);
                    tx.drawImage(L.base, 0, y, PW, step, shift, y, PW, step);
                }
                tx.globalCompositeOperation = 'destination-in';
                tx.drawImage(L.wind, 0, 0);
                ctx.drawImage(L.tmp, fg.x, fg.y);
            }

            // ⚡ energia pulsando
            if (L.energy) {
                ctx.globalCompositeOperation = 'lighter';
                const pulse = onBeat ? 0.12 + 0.6 * beat + 0.3 * phrase : 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(t * 2.3));
                ctx.globalAlpha = clamp((still ? 0.4 : pulse) + burst * 0.7, 0, 1);
                ctx.drawImage(L.energy, fg.x, fg.y);
                ctx.globalAlpha = 1;
                ctx.globalCompositeOperation = 'source-over';
            }

            // 👁️ olhos: brilho fraco sempre, e um clarão de tempos em tempos
            if (eyes.length && st.rect) {
                const ph = (t % 4.6) / 4.6;
                const flash = still ? 0 : onBeat ? strong : (ph < 0.1 ? ph / 0.1 : ph < 0.35 ? 1 - (ph - 0.1) / 0.25 : 0);
                const power = 0.28 + 0.72 * flash + burst * 1.3;
                ctx.globalCompositeOperation = 'lighter';
                eyes.forEach(e => {
                    const ex = st.rect.x + e.x * st.rect.w + fg.x, ey = st.rect.y + e.y * st.rect.h + fg.y;
                    const r = Math.max(PW, PH) * 0.035 * (1 + Math.min(1.5, power) * 0.55);
                    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, r);
                    g.addColorStop(0, `rgba(255, 255, 255, ${clamp(power, 0, 1)})`);
                    g.addColorStop(0.22, Codex.hexToRgba(color, clamp(power * 0.85, 0, 1)));
                    g.addColorStop(1, Codex.hexToRgba(color, 0));
                    ctx.fillStyle = g;
                    ctx.fillRect(ex - r, ey - r, r * 2, r * 2);
                });
                ctx.globalCompositeOperation = 'source-over';
            }

            if (!still) {
                ctx.setTransform(dpr, 0, 0, dpr, near.x, near.y);
                if (field) field.draw(ctx, t, color, L.char ? true : null, 1);
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                drawFog(st.fogFront, H * 0.6, 9, 0.55, t);

                // ⚡ relâmpago de vez em quando (elemento raio)
                if (cfg && cfg.bolts) {
                    if (!st.bolt && t > st.nextBolt) {
                        const pts = [];
                        let x = rand(0.2, 0.8) * W, y = 0;
                        const end = rand(0.5, 0.9) * H;
                        while (y < end) { pts.push([x, y]); y += rand(H * 0.05, H * 0.1); x += rand(-0.07, 0.07) * W; }
                        st.bolt = { pts, until: t + 0.24 };
                    }
                    if (st.bolt) {
                        const left = st.bolt.until - t;
                        if (left <= 0) { st.bolt = null; st.nextBolt = t + rand(2.5, 6.5); }
                        else if (Math.floor(t * 40) % 3 !== 0) {
                            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                            ctx.globalCompositeOperation = 'lighter';
                            ctx.fillStyle = Codex.hexToRgba(color, 0.14 * (left / 0.24));
                            ctx.fillRect(0, 0, W, H);
                            ctx.shadowColor = color;
                            ctx.shadowBlur = 10;
                            [[2.4, Codex.hexToRgba(color, 0.9)], [1, 'rgba(255, 255, 255, 0.95)']].forEach(([lw, col]) => {
                                ctx.strokeStyle = col;
                                ctx.lineWidth = lw;
                                ctx.beginPath();
                                st.bolt.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
                                ctx.stroke();
                            });
                            ctx.shadowBlur = 0;
                            ctx.globalCompositeOperation = 'source-over';
                            ctx.setTransform(1, 0, 0, 1, 0, 0);
                        }
                    }
                }
            }

            // partículas em volta do retrato (no cabeçalho da ficha)
            if (amb && !still) {
                const aw = amb.width / dpr, ah = amb.height / dpr;
                actx.setTransform(1, 0, 0, 1, 0, 0);
                actx.clearRect(0, 0, amb.width, amb.height);
                actx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ambField.step(dt * kick, t, aw, ah);
                ambField.draw(actx, t, color, null, 0.55);
            }
        }

        init();

        return {
            // Transformação: olhos e energia brilham forte por um instante
            burst() { st.burstT = (performance.now() - st.t0) / 1000; if (reduced()) frame(performance.now()); },
            stop() {
                st.stopped = true;
                if (st.raf) cancelAnimationFrame(st.raf);
                clearTimeout(st.rt);
                cleanups.forEach(fn => fn());
                if (cv) cv.remove();
                if (amb) amb.remove();
            }
        };
    }

    // ==========================================================
    // 🖼️ Personagem saindo da moldura (#193)
    // Com o contorno marcado no editor, a arte é posicionada para a cabeça do personagem
    // ficar acima da borda de cima, e uma cópia recortada passa por cima da moldura.
    // frame: caixa da arte (overflow hidden) · img: a <img> já carregada · host: o card
    // ==========================================================
    function popOut(frame, img, maskStr, opts = {}) {
        const m = usefulCut(Mask.decode(maskStr));
        if (!m || !frame || !img) return null;
        let top = -1, n = 0;
        for (let y = 0; y < m.h && top < 0; y++) for (let x = 0; x < m.w; x++) if (m.bits[y * m.w + x]) { top = y; break; }
        if (top < 0) return null;
        // centro horizontal da parte de cima (cabeça e ombros)
        let sum = 0;
        const headEnd = Math.min(m.h, top + Math.round(m.h * 0.22));
        for (let y = top; y < headEnd; y++) for (let x = 0; x < m.w; x++) if (m.bits[y * m.w + x]) { sum += x; n++; }
        const ty = top / m.h, cx = (sum / n + 0.5) / m.w;
        const maskCv = Mask.toCanvas(m);
        const host = opts.host || frame.parentElement;
        const wrap = document.createElement('div');
        wrap.className = 'pop-wrap';
        wrap.setAttribute('aria-hidden', 'true');
        const cv = document.createElement('canvas');
        wrap.appendChild(cv);
        let ro = null;

        function reset() {
            wrap.remove();
            host.classList.remove('has-pop');
            ['position', 'left', 'top', 'width', 'height', 'max-width', 'object-fit'].forEach(p => img.style.removeProperty(p));
        }
        function layout() {
            if (!frame.isConnected || !img.isConnected) { if (ro) ro.disconnect(); return; }
            const W = frame.clientWidth, H = frame.clientHeight;
            const iw = img.naturalWidth, ih = img.naturalHeight;
            if (!W || !H || !iw || !ih) return;
            const want = H * (opts.pop || 0.1);
            const s0 = Math.max(W / iw, H / ih);
            const s = Math.min(Math.max(s0, (H + want) / (ih * (1 - ty))), s0 * 1.5);
            const dw = iw * s, dh = ih * s;
            const oy = Math.max(-want - ty * dh, H - dh);
            const pop = -(oy + ty * dh);
            if (pop < H * 0.03) { reset(); return; } // o personagem está baixo demais na arte
            const ox = clamp(W / 2 - cx * dw, W - dw, 0);
            Object.assign(img.style, { position: 'absolute', left: `${ox}px`, top: `${oy}px`, width: `${dw}px`, height: `${dh}px`, maxWidth: 'none', objectFit: 'fill' });
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            cv.width = Math.round(W * dpr);
            cv.height = Math.round((H + pop) * dpr);
            const x = cv.getContext('2d');
            x.imageSmoothingQuality = 'high';
            const dx = ox * dpr, dy = (oy + pop) * dpr;
            x.drawImage(img, dx, dy, dw * dpr, dh * dpr);
            x.globalCompositeOperation = 'destination-in';
            x.drawImage(softBlur(maskCv, m.w * 4, m.h * 4, 2), dx, dy, dw * dpr, dh * dpr);
            wrap.style.cssText = `left: ${frame.offsetLeft}px; top: ${frame.offsetTop - pop}px; width: ${W}px; height: ${H + pop}px;`;
            if (!wrap.isConnected) host.appendChild(wrap);
            host.classList.add('has-pop');
            host.style.setProperty('--pop', `${Math.round(pop)}px`);
        }
        layout();
        let t = 0;
        ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(layout, 80); });
        ro.observe(frame);
        return { stop() { if (ro) ro.disconnect(); reset(); } };
    }

    // ==========================================================
    // 🪟 Inclinação 3D do retrato (#194): o retrato gira de leve na direção do mouse
    // (ou do celular inclinado) e um reflexo de luz corre pela arte.
    // ==========================================================
    function tilt3d(host) {
        if (!host || reduced()) return { stop() {} };
        const glare = document.createElement('span');
        glare.className = 'lp-glare';
        glare.setAttribute('aria-hidden', 'true');
        host.appendChild(glare);
        host.classList.add('is-tilt');
        const ptr = { x: 0, y: 0, at: 0 }, cur = { x: 0, y: 0 };
        let raf = 0, visible = true;
        const t0 = performance.now();
        const onMove = e => {
            if (e.pointerType === 'touch') return;
            const r = host.getBoundingClientRect();
            ptr.x = clamp((e.clientX - (r.left + r.width / 2)) / Math.max(r.width * 1.5, window.innerWidth * 0.4), -1, 1);
            ptr.y = clamp((e.clientY - (r.top + r.height / 2)) / Math.max(r.height * 1.5, window.innerHeight * 0.4), -1, 1);
            ptr.at = performance.now();
            run();
        };
        const onTilt = e => {
            if (e.gamma == null) return;
            ptr.x = clamp(e.gamma / 25, -1, 1);
            ptr.y = clamp((e.beta - 40) / 25, -1, 1);
            ptr.at = performance.now();
            run();
        };
        function frame(now) {
            raf = 0;
            // sem mouse por um tempo: balanço lento sozinho
            const idle = now - ptr.at > 2500;
            const t = (now - t0) / 1000;
            const tx = idle ? Math.sin(t * 0.6) * 0.35 : ptr.x;
            const tyv = idle ? Math.cos(t * 0.45) * 0.25 : ptr.y;
            cur.x += (tx - cur.x) * 0.08;
            cur.y += (tyv - cur.y) * 0.08;
            host.style.setProperty('--ry', `${(cur.x * 9).toFixed(2)}deg`);
            host.style.setProperty('--rx', `${(-cur.y * 7).toFixed(2)}deg`);
            host.style.setProperty('--gx', `${(50 + cur.x * 45).toFixed(1)}%`);
            host.style.setProperty('--gy', `${(40 + cur.y * 40).toFixed(1)}%`);
            run();
        }
        function run() {
            if (!raf && visible && document.visibilityState === 'visible') raf = requestAnimationFrame(frame);
        }
        const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (!visible && raf) { cancelAnimationFrame(raf); raf = 0; } else run(); });
        io.observe(host);
        const onVis = () => run();
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('deviceorientation', onTilt);
        document.addEventListener('visibilitychange', onVis);
        run();
        return {
            stop() {
                if (raf) cancelAnimationFrame(raf);
                io.disconnect();
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('deviceorientation', onTilt);
                document.removeEventListener('visibilitychange', onVis);
                glare.remove();
                host.classList.remove('is-tilt');
                ['--rx', '--ry', '--gx', '--gy'].forEach(p => host.style.removeProperty(p));
            }
        };
    }

    // ==========================================================
    // ✂️ Recorte automático (no estilo do GrabCut)
    // Recebe um retângulo em volta do personagem (o que está fora é fundo) e, se quiser,
    // riscos de "é personagem" / "é fundo". Aprende as cores de cada um e acha a linha
    // de corte que separa os dois passando onde a cor muda (corte mínimo num grafo).
    // img: imagem carregada · w, h: grade da máscara
    // opts: { rect: {x0, y0, x1, y1} em células, hint: Int8Array (1 personagem, -1 fundo), init: Uint8Array }
    // devolve Uint8Array (1 = personagem)
    // ==========================================================
    function segment(img, w, h, opts) {
        const N = w * h;
        // amostra da arte na grade (reduz em duas etapas para não serrilhar)
        const big = makeCanvas(w * 4, h * 4);
        const bx = big.getContext('2d');
        bx.imageSmoothingQuality = 'high';
        bx.drawImage(img, 0, 0, big.width, big.height);
        const small = makeCanvas(w, h);
        const sx = small.getContext('2d', { willReadFrequently: true });
        sx.imageSmoothingQuality = 'high';
        sx.drawImage(big, 0, 0, w, h);
        const px = sx.getImageData(0, 0, w, h).data; // pode lançar erro com imagem de outro site
        const col = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) { col[i * 3] = px[i * 4]; col[i * 3 + 1] = px[i * 4 + 1]; col[i * 3 + 2] = px[i * 4 + 2]; }

        const r = opts.rect || { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
        // preferência leve pelo centro do retângulo (ajuda quando personagem e fundo têm cores parecidas)
        const prior = new Float32Array(N);
        const pk = opts.prior == null ? 3 : opts.prior;
        const rcx = (r.x0 + r.x1) / 2, rcy = (r.y0 + r.y1) / 2, rrx = Math.max(1, (r.x1 - r.x0) / 2), rry = Math.max(1, (r.y1 - r.y0) / 2);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const d = Math.hypot((x - rcx) / rrx, (y - rcy) / rry);
            prior[y * w + x] = pk * (d - 0.75); // > 0 perto da borda (puxa para fundo), < 0 no meio
        }
        const hint = opts.hint || new Int8Array(N);
        // fixo: fora do retângulo e riscos de fundo = fundo; riscos de personagem = personagem
        const fixed = new Int8Array(N);
        const lab = new Uint8Array(N);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x;
            const inside = x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
            if (hint[i] > 0) fixed[i] = 1;
            else if (hint[i] < 0 || !inside) fixed[i] = -1;
            lab[i] = fixed[i] > 0 ? 1 : fixed[i] < 0 ? 0 : opts.init ? opts.init[i] : 1;
        }

        // ---- modelo de cores: mistura de gaussianas (k-médias + covariância) ----
        function fitGMM(sel) {
            const K = 5, idx = [];
            for (let i = 0; i < N; i++) if (sel(i)) idx.push(i);
            if (!idx.length) return null;
            const cen = [];
            for (let k = 0; k < K; k++) { const i = idx[Math.floor(((k + 0.5) / K) * idx.length)]; cen.push([col[i * 3], col[i * 3 + 1], col[i * 3 + 2]]); }
            const asg = new Uint8Array(idx.length);
            for (let it = 0; it < 6; it++) {
                const sum = cen.map(() => [0, 0, 0, 0]);
                idx.forEach((i, n) => {
                    let best = 0, bd = Infinity;
                    for (let k = 0; k < K; k++) {
                        const d = (col[i * 3] - cen[k][0]) ** 2 + (col[i * 3 + 1] - cen[k][1]) ** 2 + (col[i * 3 + 2] - cen[k][2]) ** 2;
                        if (d < bd) { bd = d; best = k; }
                    }
                    asg[n] = best;
                    const s = sum[best];
                    s[0] += col[i * 3]; s[1] += col[i * 3 + 1]; s[2] += col[i * 3 + 2]; s[3]++;
                });
                sum.forEach((s, k) => { if (s[3]) cen[k] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
            }
            const comps = [];
            for (let k = 0; k < K; k++) {
                let n = 0;
                const c = [0, 0, 0, 0, 0, 0]; // xx xy xz yy yz zz
                idx.forEach((i, m) => {
                    if (asg[m] !== k) return;
                    n++;
                    const a = col[i * 3] - cen[k][0], b = col[i * 3 + 1] - cen[k][1], d = col[i * 3 + 2] - cen[k][2];
                    c[0] += a * a; c[1] += a * b; c[2] += a * d; c[3] += b * b; c[4] += b * d; c[5] += d * d;
                });
                if (n < 3) continue;
                const e = 30; // regularização (tons quase iguais não viram uma gaussiana fina demais)
                const m = [c[0] / n + e, c[1] / n, c[2] / n, c[3] / n + e, c[4] / n, c[5] / n + e];
                const det = m[0] * (m[3] * m[5] - m[4] * m[4]) - m[1] * (m[1] * m[5] - m[4] * m[2]) + m[2] * (m[1] * m[4] - m[3] * m[2]);
                if (!(det > 0)) continue;
                const inv = [
                    (m[3] * m[5] - m[4] * m[4]) / det, (m[2] * m[4] - m[1] * m[5]) / det, (m[1] * m[4] - m[2] * m[3]) / det,
                    (m[0] * m[5] - m[2] * m[2]) / det, (m[1] * m[2] - m[0] * m[4]) / det, (m[0] * m[3] - m[1] * m[1]) / det
                ];
                comps.push({ w: n / idx.length, mu: cen[k], inv, norm: 1 / Math.sqrt(det) });
            }
            return comps.length ? comps : null;
        }
        function cost(gmm, i) {
            if (!gmm) return 0;
            const x = col[i * 3], y = col[i * 3 + 1], z = col[i * 3 + 2];
            let p = 0;
            for (const g of gmm) {
                const a = x - g.mu[0], b = y - g.mu[1], d = z - g.mu[2];
                const q = g.inv[0] * a * a + g.inv[3] * b * b + g.inv[5] * d * d + 2 * (g.inv[1] * a * b + g.inv[2] * a * d + g.inv[4] * b * d);
                p += g.w * g.norm * Math.exp(-0.5 * q);
            }
            return -Math.log(Math.max(p, 1e-40));
        }

        // ---- vizinhos (8 direções) e o peso de cortar entre eles ----
        const NB = [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT1_2], [-1, 1, Math.SQRT1_2]];
        let dsum = 0, dn = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of NB) {
            const X = x + dx, Y = y + dy;
            if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
            const i = y * w + x, j = Y * w + X;
            dsum += (col[i * 3] - col[j * 3]) ** 2 + (col[i * 3 + 1] - col[j * 3 + 1]) ** 2 + (col[i * 3 + 2] - col[j * 3 + 2]) ** 2;
            dn++;
        }
        const beta = 1 / (2 * Math.max(1, dsum / dn));
        const gamma = opts.smooth || 10;

        // ---- corte mínimo (Dinic) ----
        const S = N, T = N + 1, V = N + 2;
        const maxE = 2 * (2 * N + 4 * N) + 16;
        const head = new Int32Array(V), nxt = new Int32Array(maxE), to = new Int32Array(maxE), from = new Int32Array(maxE);
        const cap = new Float64Array(maxE);
        let E = 0;
        const add = (u, v, c, rc) => {
            to[E] = v; from[E] = u; cap[E] = c; nxt[E] = head[u]; head[u] = E++;
            to[E] = u; from[E] = v; cap[E] = rc; nxt[E] = head[v]; head[v] = E++;
        };
        const level = new Int32Array(V), it = new Int32Array(V), queue = new Int32Array(V);
        const INF = 1e9;
        function cutOnce(fg, bg) {
            head.fill(-1);
            E = 0;
            for (let i = 0; i < N; i++) {
                let cs, ct;
                if (fixed[i] > 0) { cs = INF; ct = 0; }
                else if (fixed[i] < 0) { cs = 0; ct = INF; }
                else {
                    cs = cost(bg, i);
                    ct = cost(fg, i);
                    if (prior[i] > 0) ct += prior[i]; else cs -= prior[i];
                    const m = Math.min(cs, ct);
                    cs -= m;
                    ct -= m;
                }
                if (cs > 0) add(S, i, cs, 0);
                if (ct > 0) add(i, T, ct, 0);
            }
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy, k] of NB) {
                const X = x + dx, Y = y + dy;
                if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
                const i = y * w + x, j = Y * w + X;
                const d = (col[i * 3] - col[j * 3]) ** 2 + (col[i * 3 + 1] - col[j * 3 + 1]) ** 2 + (col[i * 3 + 2] - col[j * 3 + 2]) ** 2;
                const c = gamma * k * Math.exp(-beta * d);
                add(i, j, c, c);
            }
            const bfs = () => {
                level.fill(-1);
                let qh = 0, qt = 0;
                queue[qt++] = S;
                level[S] = 0;
                while (qh < qt) {
                    const u = queue[qh++];
                    for (let e = head[u]; e !== -1; e = nxt[e]) {
                        if (cap[e] > 1e-9 && level[to[e]] < 0) { level[to[e]] = level[u] + 1; queue[qt++] = to[e]; }
                    }
                }
                return level[T] >= 0;
            };
            const path = new Int32Array(V);
            while (bfs()) {
                it.set(head);
                let len = 0, u = S;
                for (;;) {
                    if (u === T) {
                        let f = Infinity, cut = 0;
                        for (let k = 0; k < len; k++) if (cap[path[k]] < f) { f = cap[path[k]]; cut = k; }
                        for (let k = 0; k < len; k++) { cap[path[k]] -= f; cap[path[k] ^ 1] += f; }
                        len = cut;
                        u = len ? to[path[len - 1]] : S;
                        continue;
                    }
                    let e = it[u];
                    while (e !== -1 && !(cap[e] > 1e-9 && level[to[e]] === level[u] + 1)) e = nxt[e];
                    it[u] = e;
                    if (e !== -1) { path[len++] = e; u = to[e]; continue; }
                    level[u] = -1; // beco sem saída
                    if (!len) break;
                    const back = path[--len];
                    u = from[back];
                    it[u] = nxt[it[u]];
                }
            }
            // personagem = o que ainda é alcançável a partir da origem
            const seen = new Uint8Array(V);
            let qh = 0, qt = 0;
            queue[qt++] = S;
            seen[S] = 1;
            while (qh < qt) {
                const u = queue[qh++];
                for (let e = head[u]; e !== -1; e = nxt[e]) if (cap[e] > 1e-9 && !seen[to[e]]) { seen[to[e]] = 1; queue[qt++] = to[e]; }
            }
            for (let i = 0; i < N; i++) lab[i] = seen[i];
        }

        for (let round = 0; round < (opts.rounds || 4); round++) {
            const fg = fitGMM(i => lab[i] === 1), bg = fitGMM(i => lab[i] === 0);
            if (!fg || !bg) break;
            cutOnce(fg, bg);
        }

        // limpeza: tira ilhas pequenas soltas e fecha furinhos
        const comp = (val, keep) => {
            const id = new Int32Array(N).fill(-1), sizes = [], touches = [];
            for (let s = 0; s < N; s++) {
                if (lab[s] !== val || id[s] >= 0) continue;
                const c = sizes.length;
                let n = 0, edge = false;
                const st = [s];
                id[s] = c;
                while (st.length) {
                    const i = st.pop();
                    n++;
                    const x = i % w, y = (i / w) | 0;
                    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
                    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const X = x + dx, Y = y + dy;
                        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
                        const j = Y * w + X;
                        if (lab[j] === val && id[j] < 0) { id[j] = c; st.push(j); }
                    }
                }
                sizes.push(n);
                touches.push(edge);
            }
            for (let i = 0; i < N; i++) if (id[i] >= 0 && !keep(sizes[id[i]], touches[id[i]], sizes) && fixed[i] === 0) lab[i] = 1 - val;
        };
        comp(1, (n, edge, all) => n >= Math.max(4, Math.max(...all) * 0.04));
        comp(0, (n, edge) => edge || n > N * 0.004);
        return lab;
    }

    // ==========================================================
    // 🔥 Aura em WebGL: chamas de energia em volta do retrato (atrás dele), no jeito do elemento.
    // Calma parada; cresce ao carregar a transformação (charge) e explode ao transformar (burst).
    // Sem WebGL ou com "reduzir movimento", não faz nada (o brilho em CSS continua).
    // ==========================================================
    const AURA_KIND = { fogo: 1, raio: 2, gelo: 3, sombra: 4, cosmos: 5, natureza: 6 };
    const AURA_VS = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
    const AURA_FS = "precision mediump float;\nuniform vec2 uRes;\nuniform vec4 uRect;\nuniform float uRadius, uTime, uPower, uKind, uScale;\nuniform vec3 uColor;\nfloat hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat noise(vec2 p) {\n    vec2 i = floor(p), f = fract(p);\n    vec2 w = f * f * (3.0 - 2.0 * f);\n    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);\n}\nfloat fbm(vec2 p) {\n    float v = 0.0, a = 0.5;\n    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.02 + vec2(3.1, 1.7); a *= 0.5; }\n    return v;\n}\nfloat sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }\nvoid main() {\n    vec2 px = gl_FragCoord.xy / uScale;\n    vec2 p = px - uRect.xy;\n    float d = sdBox(p, uRect.zw, uRadius);\n    float t = uTime, pw = uPower, k = uKind;\n    float isFire = step(0.5, k) * step(k, 1.5);\n    float isBolt = step(1.5, k) * step(k, 2.5);\n    float isIce = step(2.5, k) * step(k, 3.5);\n    float isShadow = step(3.5, k) * step(k, 4.5);\n    float isCosmos = step(4.5, k) * step(k, 5.5);\n    float isNature = step(5.5, k);\n    float speed = 1.0 + isFire * 0.7 - isIce * 0.6 - isNature * 0.35 - isShadow * 0.3;\n    float upw = clamp(p.y / uRect.w, -1.0, 2.0);\n    float reach = (10.0 + 22.0 * pw) * (0.45 + 0.55 * smoothstep(-1.0, 1.2, upw));\n    vec2 q = vec2(p.x / 26.0, p.y / 34.0);\n    float n1 = fbm(vec2(q.x * 1.2, q.y - t * speed * 1.3));\n    float n2 = fbm(vec2(q.x * 2.4 + 5.2, q.y * 1.7 - t * speed * 2.2));\n    float dd = d - (n1 * 1.25 + n2 * 0.55 - 0.8) * reach;\n    float f = 1.0 - smoothstep(0.0, reach, dd);\n    f *= smoothstep(-4.0, 1.5, d);\n    f = pow(clamp(f, 0.0, 1.0), 1.5 + isIce * 0.8);\n    float core = smoothstep(0.55, 1.0, f);\n    vec3 col = uColor;\n    col = mix(col, mix(vec3(1.0, 0.42, 0.08), uColor, 0.35), isFire);\n    col = mix(col, mix(uColor, vec3(0.75, 0.95, 1.0), 0.4), isIce);\n    vec3 c = mix(col, vec3(1.0, 0.97, 0.9), core * (0.55 + 0.25 * isFire)) * f;\n    float a = f * (0.85 + 0.15 * core);\n    // fogo: brasas subindo\n    vec2 g = vec2(p.x / 7.0, p.y / 7.0 - t * 6.0);\n    float ember = step(0.982, hash(floor(g))) * smoothstep(reach * 2.2, 0.0, d) * step(0.0, d) * isFire;\n    c += vec3(1.0, 0.7, 0.3) * ember;\n    a = max(a, ember);\n    // raio: arcos elétricos piscando\n    float arc = 1.0 - abs(noise(vec2(p.x / 11.0 + t * 9.0, p.y / 11.0 - t * 6.0)) * 2.0 - 1.0);\n    arc = pow(arc, 22.0) * step(0.0, d) * smoothstep(reach * 1.6, reach * 0.2, d) * step(0.35, hash(vec2(floor(t * 16.0), 3.0))) * isBolt * (0.6 + pw * 0.5);\n    c += mix(uColor, vec3(1.0), 0.6) * arc;\n    a = max(a, min(1.0, arc));\n    // gelo: cristais cintilando\n    float spark = pow(noise(px / 2.5 + vec2(0.0, t * 0.6)), 16.0) * 30.0 * f * isIce;\n    c += vec3(0.85, 0.97, 1.0) * spark;\n    a = max(a, min(1.0, spark));\n    // sombra: fumaça escura com a borda colorida\n    float rim = clamp(f * (1.0 - f) * 4.0, 0.0, 1.0);\n    vec3 smoke = vec3(0.015, 0.01, 0.03) * f + uColor * rim * 0.9;\n    c = mix(c, smoke, isShadow);\n    a = mix(a, clamp(f * 0.9 + rim * 0.3, 0.0, 1.0), isShadow);\n    // cosmos: estrelas dentro da aura e cor que muda\n    vec2 cell = floor(px / 2.0);\n    float star = step(0.992, hash(cell)) * (0.5 + 0.5 * sin(t * 3.0 + hash(cell + 7.0) * 40.0)) * f * isCosmos;\n    c = mix(c, mix(c, c.zxy, 0.35 * n1), isCosmos);\n    c += vec3(1.0) * star * 1.5;\n    a = max(a, min(1.0, star));\n    // natureza: mais suave e esverdeada\n    c = mix(c, c * vec3(0.8, 1.1, 0.85), isNature * 0.5);\n    gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));\n}";
    function hexRgb(c) {
        let m = /^#?([0-9a-f]{3})$/i.exec(String(c || '').trim());
        if (m) m = [0, m[1].split('').map(x => x + x).join('')];
        else m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim());
        if (!m) return [0.31, 0.8, 0.77];
        const n = parseInt(m[1], 16);
        return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
    }
    // Monta um programa WebGL sem travar a página: com KHR_parallel_shader_compile o navegador compila
    // em outra linha de execução e a gente só confere quando ficou pronto (antes travava ~50-100 ms).
    function glProgram(gl, vsSrc, fsSrc, tag) {
        const ext = gl.getExtension('KHR_parallel_shader_compile');
        const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
        const vs = mk(gl.VERTEX_SHADER, vsSrc), fs = mk(gl.FRAGMENT_SHADER, fsSrc);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        let state = 0; // 0 compilando · 1 pronto · -1 falhou
        return {
            prog,
            ready() {
                if (state) return state > 0;
                if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) return false;
                if (gl.getProgramParameter(prog, gl.LINK_STATUS)) { state = 1; return true; }
                console.warn(tag + ':', gl.getShaderInfoLog(vs) || '', gl.getShaderInfoLog(fs) || '', gl.getProgramInfoLog(prog) || '');
                state = -1;
                return false;
            },
            failed() { return state < 0; }
        };
    }

    function auraGL(host, opts = {}) {
        const stub = { charge() {}, burst() {}, stop() {}, retint() {} };
        if (!host || !host.parentElement || reduced()) return stub;
        const cv = document.createElement('canvas');
        cv.className = 'aura-gl';
        cv.setAttribute('aria-hidden', 'true');
        let gl = null;
        try { gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' }); } catch {}
        if (!gl) return stub;
        const P = glProgram(gl, AURA_VS, AURA_FS, 'aura');
        let u = null, base = hexRgb(opts.color), kind = AURA_KIND[opts.element] || 0, beat = opts.beat || null;
        const st = { raf: 0, stopped: false, t0: performance.now(), charge: 0, color2: base, burstT: -99, visible: true, size: null };
        host.parentElement.insertBefore(cv, host);
        function init() {
            gl.useProgram(P.prog);
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            const loc = gl.getAttribLocation(P.prog, 'a');
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
            const U = n => gl.getUniformLocation(P.prog, n);
            u = { res: U('uRes'), rect: U('uRect'), rad: U('uRadius'), time: U('uTime'), col: U('uColor'), pow: U('uPower'), kind: U('uKind'), scale: U('uScale') };
            gl.uniform1f(u.kind, kind);
            layout();
        }

        function layout() {
            const w = host.offsetWidth, h = host.offsetHeight;
            if (!w || !h) return;
            const side = Math.round(Math.max(48, w * 0.42)), top = Math.round(Math.max(70, h * 0.48)), bottom = Math.round(Math.max(24, h * 0.14));
            const W = w + side * 2, H = h + top + bottom;
            const s = Math.max(0.75, Math.min(1.25, (window.devicePixelRatio || 1) * 0.6));
            cv.style.left = (host.offsetLeft - side) + 'px';
            cv.style.top = (host.offsetTop - top) + 'px';
            cv.style.width = W + 'px';
            cv.style.height = H + 'px';
            const cw = Math.round(W * s), ch = Math.round(H * s);
            if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
            if (!u) return;
            gl.viewport(0, 0, cv.width, cv.height);
            gl.uniform1f(u.scale, s);
            gl.uniform2f(u.res, W, H);
            // centro e metade do retrato, com o y para cima (como o WebGL conta)
            gl.uniform4f(u.rect, side + w / 2, bottom + h / 2, w / 2, h / 2);
            gl.uniform1f(u.rad, parseFloat(getComputedStyle(host).borderTopLeftRadius) || 18);
        }
        const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layout()) : null;
        if (ro) ro.observe(host);
        layout();
        const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { st.visible = es[es.length - 1].isIntersecting; }) : null;
        if (io) io.observe(cv);

        function frame(now) {
            if (st.stopped) return;
            st.raf = requestAnimationFrame(frame);
            if (!u) {
                if (P.ready()) init();
                else if (P.failed()) { api.stop(); }
                return;
            }
            if (!st.visible || document.hidden) return;
            const t = ((now - st.t0) / 1000) % 1000;
            let pw = 0.42 + 0.06 * Math.sin(t * 1.7);
            if (beat) {
                const b = beat();
                if (b !== null && b !== undefined) pw += 0.22 * Math.pow(1 - (b - Math.floor(b)), 3);
            }
            pw += st.charge * 1.5;
            const bt = (now - st.t0) / 1000 - st.burstT;
            if (bt >= 0 && bt < 1.6) pw += 2.2 * Math.pow(1 - bt / 1.6, 2);
            const k = Math.min(1, st.charge);
            gl.uniform3f(u.col, base[0] + (st.color2[0] - base[0]) * k, base[1] + (st.color2[1] - base[1]) * k, base[2] + (st.color2[2] - base[2]) * k);
            gl.uniform1f(u.pow, pw);
            gl.uniform1f(u.time, t);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        st.raf = requestAnimationFrame(frame);

        const api = {
            // k: 0 a ~1,3 (carga do botão) · color: cor da próxima forma
            charge(k, color) { st.charge = Math.max(0, k || 0); if (color) st.color2 = hexRgb(color); },
            burst() { st.burstT = (performance.now() - st.t0) / 1000; },
            // troca de forma/personagem: reaproveita o mesmo WebGL (nada de compilar de novo)
            retint(color, element, beatFn) {
                base = hexRgb(color);
                st.color2 = base;
                kind = AURA_KIND[element] || 0;
                beat = beatFn || null;
                if (u) gl.uniform1f(u.kind, kind);
                if (cv.parentNode !== host.parentElement || cv.nextSibling !== host) host.parentElement.insertBefore(cv, host);
                layout();
            },
            stop() {
                if (st.stopped) return;
                st.stopped = true;
                cancelAnimationFrame(st.raf);
                if (ro) ro.disconnect();
                if (io) io.disconnect();
                const ext = gl.getExtension('WEBGL_lose_context');
                if (ext) ext.loseContext();
                cv.remove();
            }
        };
        return api;
    }

    // 🔥 Calor no retrato em WebGL (antes era filtro SVG, que travava o celular):
    // só desenha enquanto está carregando ou no estouro da transformação; parado, não gasta nada.
    const HEAT_VS = 'attribute vec2 a; varying vec2 vUv; void main() { vUv = vec2(a.x * 0.5 + 0.5, 0.5 - a.y * 0.5); gl_Position = vec4(a, 0.0, 1.0); }';
    const HEAT_FS = "precision mediump float;\nvarying vec2 vUv;\nuniform sampler2D uImg;\nuniform vec4 uCrop;\nuniform vec2 uFreq;\nuniform float uTime, uPow, uSpeed;\nuniform vec3 uColor;\nfloat hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat noise(vec2 p) {\n    vec2 i = floor(p), f = fract(p);\n    vec2 w = f * f * (3.0 - 2.0 * f);\n    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);\n}\nvoid main() {\n    vec2 q = vUv * uFreq + vec2(0.0, uTime * uSpeed);\n    vec2 d = vec2(noise(q) - 0.5, noise(q * 1.7 + vec2(5.2, 1.3)) - 0.5) * uPow * 0.045;\n    vec2 uv = clamp(vUv + d, 0.001, 0.999);\n    vec2 base = uCrop.xy + uv * uCrop.zw;\n    float ca = uPow * 0.006 * uCrop.z;\n    vec3 c = vec3(texture2D(uImg, base + vec2(ca, 0.0)).r, texture2D(uImg, base).g, texture2D(uImg, base - vec2(ca, 0.0)).b);\n    float l = dot(c, vec3(0.299, 0.587, 0.114));\n    float k = min(1.0, uPow);\n    c = mix(vec3(l), c, 1.0 + k * 0.45) * (1.0 + k * 0.28);\n    float rim = smoothstep(0.35, 0.75, length((vUv - 0.5) * vec2(1.0, 0.8)));\n    c += uColor * rim * k * 0.35;\n    gl_FragColor = vec4(c, 1.0);\n}";
    // [frequência x, frequência y, velocidade, força]
    const HEAT_STYLE = { gelo: [26, 26, 0.6, 0.5], sombra: [3, 5, 0.5, 1.5], fogo: [6, 12, 1.8, 1.25], raio: [12, 18, 2.4, 1], cosmos: [4, 6, 0.4, 1], natureza: [5, 8, 0.8, 0.9] };
    function heatGL(host, element, color) {
        const stub = { set() {}, burst() {}, stop() {}, retint() {} };
        if (!host || reduced()) return stub;
        const cv = document.createElement('canvas');
        cv.className = 'heat-gl';
        cv.setAttribute('aria-hidden', 'true');
        let gl = null;
        try { gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' }); } catch {}
        if (!gl) return stub;
        const P = glProgram(gl, HEAT_VS, HEAT_FS, 'calor');
        let u = null, style = HEAT_STYLE[element] || [8, 12, 1.2, 1], tint = hexRgb(color);
        let power = 0, burstAt = -1e9, raf = 0, stopped = false, texSrc = '', t0 = performance.now(), tex = null;
        function init() {
            gl.useProgram(P.prog);
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            const loc = gl.getAttribLocation(P.prog, 'a');
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
            const U = n => gl.getUniformLocation(P.prog, n);
            u = { crop: U('uCrop'), freq: U('uFreq'), time: U('uTime'), pow: U('uPow'), speed: U('uSpeed'), color: U('uColor') };
            gl.uniform1i(U('uImg'), 0);
            tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        }
        // a foto atual do retrato (o retrato é refeito a cada forma, então procura de novo)
        function prepare() {
            const img = host.querySelector('.portrait-open img');
            if (!img || !img.complete || !img.naturalWidth) return false;
            const btn = img.closest('.portrait-open');
            if (cv.previousSibling !== btn) btn.after(cv);
            const W = img.clientWidth, H = img.clientHeight;
            if (!W || !H) return false;
            const s = Math.min(1.5, window.devicePixelRatio || 1);
            const cw = Math.round(W * s), ch = Math.round(H * s);
            if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; gl.viewport(0, 0, cw, ch); }
            cv.style.left = img.offsetLeft + 'px';
            cv.style.top = img.offsetTop + 'px';
            cv.style.width = W + 'px';
            cv.style.height = H + 'px';
            if (texSrc !== img.currentSrc) {
                try { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); } catch { return false; }
                texSrc = img.currentSrc;
            }
            // recorte igual ao object-fit: cover + object-position da foto
            const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(W / iw, H / ih), vw = W / k, vh = H / k;
            const pos = getComputedStyle(img).objectPosition.split(' ').map(x => x.endsWith('%') ? parseFloat(x) / 100 : 0.5);
            gl.uniform4f(u.crop, (iw - vw) * (pos[0] ?? 0.5) / iw, (ih - vh) * (pos[1] ?? 0.5) / ih, vw / iw, vh / ih);
            return true;
        }
        function tick(now) {
            raf = 0;
            if (stopped) return;
            if (!u) {
                if (P.ready()) init();
                else if (P.failed()) return;
                else { raf = requestAnimationFrame(tick); return; }
            }
            const bt = (now - burstAt) / 1000;
            const p = Math.max(power, bt >= 0 && bt < 1.1 ? 1.6 * Math.pow(1 - bt / 1.1, 2) : 0);
            if (p <= 0.01 || !prepare()) { cv.classList.remove('is-on'); cv.style.opacity = ''; return; }
            cv.classList.add('is-on');
            cv.style.opacity = Math.min(1, p * 3).toFixed(2);
            gl.uniform2f(u.freq, style[0], style[1]);
            gl.uniform1f(u.speed, style[2]);
            gl.uniform1f(u.pow, p * style[3]);
            gl.uniform1f(u.time, ((now - t0) / 1000) % 1000);
            gl.uniform3f(u.color, tint[0], tint[1], tint[2]);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            raf = requestAnimationFrame(tick);
        }
        const kick = () => { if (!raf && !stopped) raf = requestAnimationFrame(tick); };
        // sobe a foto para a placa de vídeo com a página parada, para o primeiro "segurar" não engasgar
        let warmT = 0;
        function warm() {
            clearTimeout(warmT);
            let tries = 0;
            const go = () => {
                if (stopped) return;
                if (!u) { if (P.ready()) init(); else if (!P.failed() && ++tries < 30) warmT = setTimeout(go, 300); return; }
                if (prepare()) return;
                if (++tries < 30) warmT = setTimeout(go, 400);
            };
            warmT = setTimeout(() => (window.requestIdleCallback || (f => f()))(go, { timeout: 1500 }), 250);
        }
        warm();
        return {
            // p: 0 a ~1,3 (carga)
            set(p) { power = Math.max(0, p || 0); if (power > 0.01) kick(); },
            burst() { burstAt = performance.now(); kick(); },
            retint(el, col) { style = HEAT_STYLE[el] || [8, 12, 1.2, 1]; tint = hexRgb(col); texSrc = ''; warm(); },
            stop() {
                stopped = true;
                clearTimeout(warmT);
                if (raf) cancelAnimationFrame(raf);
                const ext = gl.getExtension('WEBGL_lose_context');
                if (ext) ext.loseContext();
                cv.remove();
            }
        };
    }

    Object.assign(Codex, { ELEMENTS, Mask, livePortrait, energyMap, popOut, tilt3d, segment, auraGL, heatGL });
})();
