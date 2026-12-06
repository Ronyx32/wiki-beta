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
        const cutM = Mask.decode(opts.cutMask);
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
            if (cutM) {
                // profundidade: o mouse (ou inclinar o celular) move o personagem e o fundo em velocidades diferentes
                const onMove = e => {
                    const r = host.getBoundingClientRect();
                    st.ptr.x = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * 1.6), -1, 1);
                    st.ptr.y = clamp((e.clientY - (r.top + r.height / 2)) / (r.height * 1.6), -1, 1);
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
            const bg = cutM ? { x: -sx * 2 * k, y: -sy * 1.4 * k } : { x: 0, y: 0 };
            const fg = cutM ? { x: sx * 3.4 * k, y: sy * 2.4 * k } : { x: 0, y: 0 };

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
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

    Object.assign(Codex, { ELEMENTS, Mask, livePortrait, energyMap });
})();
