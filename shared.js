/* ==========================================================
   ⚔️ Character Codex — código compartilhado entre as páginas
   (site, mundo, mapa, cartas). Tudo fica dentro de window.Codex
   para não brigar com o código de cada página.
   ========================================================== */
(function () {
    const RARITIES = [
        { key: 'comum', label: 'Comum', color: '#808080' },
        { key: 'incomum', label: 'Incomum', color: '#4CAF50' },
        { key: 'raro', label: 'Raro', color: '#2196F3' },
        { key: 'epico', label: 'Épico', color: '#9C27B0' },
        { key: 'mitico', label: 'Mítico', color: '#F44336' },
        { key: 'lendario', label: 'Lendário', color: '#FF9800' },
        { key: 'calamidades', label: 'Calamidades', color: '#8B00FF' }
    ];
    const RARITY_ORDER = Object.fromEntries(RARITIES.map((r, i) => [r.key, i + 1]));

    // Tipos de fichas do mundo (arquivo world.json)
    const WORLD_TYPES = [
        { key: 'places', slug: 'locais', label: 'Locais', singular: 'Local', icon: '🏰' },
        { key: 'items', slug: 'itens', label: 'Itens e armas', singular: 'Item', icon: '🗡️' },
        { key: 'factions', slug: 'faccoes', label: 'Facções', singular: 'Facção', icon: '🛡️' },
        { key: 'creatures', slug: 'criaturas', label: 'Criaturas', singular: 'Criatura', icon: '🐉' }
    ];

    const STATS = [
        { key: 'power', label: 'Força', icon: '⚔️' },
        { key: 'defense', label: 'Defesa', icon: '🛡️' },
        { key: 'speed', label: 'Velocidade', icon: '⚡' },
        { key: 'intelligence', label: 'Inteligência', icon: '🧠' },
        { key: 'magic', label: 'Magia', icon: '✨' },
        { key: 'stamina', label: 'Resistência', icon: '💪' }
    ];

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function rarity(key) {
        return RARITIES.find(r => r.key === key) || { key, label: key || '—', color: '#808080' };
    }

    function hexToRgba(hex, alpha) {
        const clean = String(hex || '#808080').replace('#', '');
        const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
        const num = parseInt(full, 16) || 0;
        return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
    }

    function slugify(text) {
        return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';
    }

    // Texto simples → parágrafos (linha em branco separa parágrafos)
    function paragraphs(text) {
        return String(text || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean)
            .map(t => `<p>${escapeHtml(t).replace(/\n/g, '<br>')}</p>`).join('');
    }

    function emptyWorld() {
        return { map: { image: '' }, places: [], items: [], factions: [], creatures: [] };
    }

    function normalizeWorld(data) {
        const world = emptyWorld();
        if (data && typeof data === 'object') {
            world.map = Object.assign({ image: '' }, data.map || {});
            WORLD_TYPES.forEach(t => { world[t.key] = Array.isArray(data[t.key]) ? data[t.key] : []; });
        }
        return world;
    }

    async function loadJSON(path, fallback) {
        const response = await fetch(path, { cache: 'no-cache' });
        if (response.status === 404 && fallback !== undefined) return fallback;
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
    }

    async function loadWorld() {
        try { return normalizeWorld(await loadJSON('./world.json', emptyWorld())); }
        catch { return emptyWorld(); }
    }

    function typeOf(key) {
        return WORLD_TYPES.find(t => t.key === key || t.slug === key);
    }

    function findEntity(world, typeKey, id) {
        return (world[typeKey] || []).find(e => e.id === id) || null;
    }

    // Ligações de um personagem (local, facção, itens) já resolvidas
    function characterLinks(world, character) {
        const out = [];
        if (character.place) {
            const e = findEntity(world, 'places', character.place);
            if (e) out.push({ type: typeOf('places'), entity: e });
        }
        if (character.faction) {
            const e = findEntity(world, 'factions', character.faction);
            if (e) out.push({ type: typeOf('factions'), entity: e });
        }
        (Array.isArray(character.items) ? character.items : []).forEach(id => {
            const e = findEntity(world, 'items', id);
            if (e) out.push({ type: typeOf('items'), entity: e });
        });
        return out;
    }

    // Quem aponta para uma ficha do mundo
    function charactersLinkedTo(characters, typeKey, id) {
        return characters.filter(c => {
            if (typeKey === 'places') return c.place === id;
            if (typeKey === 'factions') return c.faction === id;
            if (typeKey === 'items') return Array.isArray(c.items) && c.items.includes(id);
            return false;
        });
    }

    function entityUrl(typeKey, id) {
        return `mundo.html#${typeOf(typeKey).slug}/${encodeURIComponent(id)}`;
    }

    function characterUrl(id) {
        return `index.html#p/${encodeURIComponent(id)}`;
    }

    // ===== Menu do site =====
    const NAV = [
        { href: 'index.html', key: 'personagens', label: 'Personagens', icon: '⚔️' },
        { href: 'mundo.html', key: 'mundo', label: 'Mundo', icon: '🌍' },
        { href: 'mapa.html', key: 'mapa', label: 'Mapa', icon: '🗺️' },
        { href: 'cartas.html', key: 'cartas', label: 'Cartas', icon: '🃏' }
    ];

    function renderNav(active) {
        const el = document.getElementById('siteNav');
        if (!el) return;
        el.innerHTML = `
            <div class="site-nav-inner">
                <a class="site-brand" href="index.html" aria-label="Character Codex, página inicial">⚔️ <span>Codex</span></a>
                <ul class="site-nav-links">
                    ${NAV.map(n => `<li><a href="${n.href}" ${n.key === active ? 'aria-current="page"' : ''}><span aria-hidden="true">${n.icon}</span> ${n.label}</a></li>`).join('')}
                </ul>
            </div>`;
    }

    // ===== #20 Efeitos por raridade =====
    // Calamidades: "glitch" cósmico · Lendário: faíscas douradas · Mítico: pulso vermelho
    function rarityFx(target, rarityKey) {
        if (!target) return;
        target.classList.remove('fx-glitch', 'fx-pulse');
        const old = target.querySelector(':scope > .fx-sparks');
        if (old) old.remove();
        if (reducedMotion.matches) return;
        void target.offsetWidth; // reinicia a animação
        if (rarityKey === 'calamidades') {
            target.classList.add('fx-glitch');
            setTimeout(() => target.classList.remove('fx-glitch'), 950);
        } else if (rarityKey === 'lendario') {
            sparks(target, ['#ffd36b', '#ffb020', '#fff1c1', '#ff9800']);
        } else if (rarityKey === 'mitico') {
            target.classList.add('fx-pulse');
        }
    }

    function sparks(target, colors) {
        const canvas = document.createElement('canvas');
        canvas.className = 'fx-sparks';
        canvas.setAttribute('aria-hidden', 'true');
        target.appendChild(canvas);
        const rect = target.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(Math.min(rect.height, 520)));
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.height = h + 'px';
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        const parts = Array.from({ length: 70 }, () => ({
            x: w / 2 + (Math.random() - 0.5) * w * 0.5,
            y: 60 + Math.random() * 60,
            vx: (Math.random() - 0.5) * 5,
            vy: -Math.random() * 5 - 1,
            life: 0,
            max: 55 + Math.random() * 50,
            size: 1 + Math.random() * 2.4,
            color: colors[Math.floor(Math.random() * colors.length)]
        }));
        let frame = 0;
        const tick = () => {
            frame++;
            ctx.clearRect(0, 0, w, h);
            let alive = 0;
            parts.forEach(p => {
                if (p.life > p.max) return;
                alive++;
                p.life++;
                p.vy += 0.09;
                p.x += p.vx;
                p.y += p.vy;
                const a = 1 - p.life / p.max;
                ctx.globalAlpha = a;
                ctx.fillStyle = p.color;
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 8;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
            });
            if (alive && frame < 260 && canvas.isConnected) requestAnimationFrame(tick);
            else canvas.remove();
        };
        requestAnimationFrame(tick);
        setTimeout(() => canvas.remove(), 4500);
    }

    // ===== Poder total e Rank =====
    // Poder = soma dos 6 atributos + atributos únicos; Rank = média de todos eles
    // (ou o rank escolhido no editor, guardado em "rank")
    const RANKS = [
        { min: 100, rank: 'Ω', label: 'Ômega', color: '#7df9ff' },
        { min: 98, rank: 'EX', label: 'Fora da escala', color: '#ff3355' },
        { min: 95, rank: 'SSS', color: '#ff4fd8' },
        { min: 90, rank: 'SS', color: '#ff9800' },
        { min: 80, rank: 'S', color: '#ffd36b' },
        { min: 65, rank: 'A', color: '#4ecdc4' },
        { min: 50, rank: 'B', color: '#45b7d1' },
        { min: 35, rank: 'C', color: '#9ca3af' },
        { min: 20, rank: 'D', color: '#6b7280' },
        { min: 10, rank: 'E', color: '#8a7f76' },
        { min: 0, rank: 'F', color: '#6f6259' }
    ];
    // Só escolhendo no editor: esconde o rank e o poder
    const SPECIAL_RANKS = [
        { rank: '???', label: 'Desconhecido', color: '#a78bfa', hidden: true }
    ];
    function rankByKey(key) {
        return RANKS.concat(SPECIAL_RANKS).find(r => r.rank === key) || null;
    }
    function uniqueValues(uniqueStats) {
        return (Array.isArray(uniqueStats) ? uniqueStats : [])
            .filter(u => u && String(u.name || '').trim())
            .slice(0, 8)
            .map(u => Math.max(0, Math.min(100, Math.round(Number(u.value) || 0))));
    }
    function powerOf(stats, uniqueStats) {
        const base = STATS.reduce((sum, s) => sum + (Number(stats && stats[s.key]) || 0), 0);
        return base + uniqueValues(uniqueStats).reduce((sum, v) => sum + v, 0);
    }
    // Atributos únicos numa forma: a forma pode ter valores próprios em "uniqueValues" ({ nome: valor })
    function uniqueStatsFor(uniqueStats, form) {
        const list = Array.isArray(uniqueStats) ? uniqueStats : [];
        const own = form && form.uniqueValues && typeof form.uniqueValues === 'object' ? form.uniqueValues : null;
        if (!own) return list;
        return list.map(u => {
            const key = u && String(u.name || '').trim();
            return key && own[key] !== undefined ? Object.assign({}, u, { value: own[key] }) : u;
        });
    }
    function rankOf(stats, uniqueStats, chosen) {
        const pick = chosen ? rankByKey(chosen) : null;
        if (pick) return pick;
        const avg = powerOf(stats, uniqueStats) / (STATS.length + uniqueValues(uniqueStats).length);
        return RANKS.find(r => avg >= r.min) || RANKS[RANKS.length - 1];
    }
    // Texto do poder: "???" quando o rank esconde
    function powerText(stats, uniqueStats, chosen) {
        return rankOf(stats, uniqueStats, chosen).hidden ? '???' : String(powerOf(stats, uniqueStats));
    }

    // Habilidade de destaque: a ultimate, ou a primeira
    function mainAbility(character) {
        const list = Array.isArray(character.abilities) ? character.abilities.filter(a => a && a.name) : [];
        return list.find(a => a.type === 'ultimate') || list[0] || null;
    }

    // Miniatura leve para as cartas: ./images/x.jpg → ./images/thumbs/x.jpg
    function thumbFor(src) {
        const m = String(src || '').match(/^(\.\/)?images\/([^/]+)\.(jpe?g|png|webp)$/i);
        return m ? `./images/thumbs/${m[2]}.jpg` : null;
    }

    // Versão nítida (720 px) para telas de alta densidade, e a minúscula (24 px) que aparece desfocada enquanto carrega
    function hdFor(src) { const t = thumbFor(src); return t ? t.replace(/\.jpg$/, '-hd.jpg') : null; }
    function tinyFor(src) { const t = thumbFor(src); return t ? t.replace(/\.jpg$/, '-tiny.jpg') : null; }

    // 🎯 Ponto de foco da imagem ("50% 20%"): a parte que nunca é cortada (rosto do personagem)
    const DEFAULT_FOCUS = { x: 50, y: 18 };
    function focusXY(obj) {
        const m = String((obj && obj.imageFocus) || '').match(/^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/);
        if (!m) return { ...DEFAULT_FOCUS };
        const c = v => Math.max(0, Math.min(100, Math.round(Number(v))));
        return { x: c(m[1]), y: c(m[2]) };
    }
    function focusOf(obj) {
        const f = focusXY(obj);
        return `${f.x}% ${f.y}%`;
    }

    // 🔍 Foto ampliada: pinça e toque duplo dão zoom, arrastar move a foto (ou troca de foto),
    // um toque na foto esconde os botões. box = .lightbox; onStep(±1) troca a foto.
    function photoZoom(box, onStep) {
        const img = box.querySelector('.lightbox-figure img');
        img.draggable = false;
        const z = { s: 1, x: 0, y: 0, dx: 0, pts: new Map(), pinch: null, pan: null, moved: false, lastTap: 0, tapTimer: null, block: false, hinted: false };
        const MAX = 5;

        function apply(animate) {
            img.style.transition = animate && !reducedMotion.matches ? 'transform 0.25s ease' : 'none';
            const tx = z.x + z.dx;
            img.style.transform = (z.s === 1 && !tx && !z.y) ? '' : `translate(${tx}px, ${z.y}px) scale(${z.s})`;
            box.classList.toggle('is-zoomed', z.s > 1.01);
        }
        function clampPan() {
            const mx = Math.max(0, (img.offsetWidth * z.s - box.clientWidth) / 2);
            const my = Math.max(0, (img.offsetHeight * z.s - box.clientHeight) / 2);
            z.x = Math.max(-mx, Math.min(mx, z.x));
            z.y = Math.max(-my, Math.min(my, z.y));
        }
        // Zoom mantendo parado o ponto (cx, cy) da tela
        function zoomTo(s, cx, cy, animate) {
            s = Math.max(1, Math.min(MAX, s));
            const r = img.getBoundingClientRect();
            const ox = r.left + r.width / 2 - z.x - z.dx, oy = r.top + r.height / 2 - z.y;
            const qx = (cx - ox - z.x) / z.s, qy = (cy - oy - z.y) / z.s;
            z.s = s;
            if (s <= 1.01) { z.s = 1; z.x = 0; z.y = 0; }
            else { z.x = cx - ox - s * qx; z.y = cy - oy - s * qy; clampPan(); }
            apply(animate);
        }
        const two = () => [...z.pts.values()].slice(0, 2);
        const dist = () => { const [a, b] = two(); return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
        const mid = () => { const [a, b] = two(); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

        box.addEventListener('pointerdown', e => {
            if (e.target.closest('button') || e.button > 0) return;
            z.block = false;
            z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (z.pts.size === 2) {
                z.pinch = { d: dist(), s: z.s };
                z.moved = true;
                clearTimeout(z.tapTimer);
            } else if (z.pts.size === 1) {
                z.pan = { x: e.clientX, y: e.clientY, tx: z.x, ty: z.y, onImg: e.target === img };
                z.moved = false;
            }
        });
        window.addEventListener('pointermove', e => {
            if (box.hidden || !z.pts.has(e.pointerId)) return;
            z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (z.pinch && z.pts.size >= 2) {
                const m = mid();
                zoomTo(z.pinch.s * dist() / z.pinch.d, m.x, m.y);
                return;
            }
            if (!z.pan) return;
            const dx = e.clientX - z.pan.x, dy = e.clientY - z.pan.y;
            if (!z.moved && Math.hypot(dx, dy) < 8) return;
            z.moved = true;
            if (z.s > 1.01) { z.x = z.pan.tx + dx; z.y = z.pan.ty + dy; clampPan(); apply(); }
            else { z.dx = dx; apply(); }
        });
        const end = e => {
            if (!z.pts.has(e.pointerId)) return;
            z.pts.delete(e.pointerId);
            if (z.pinch) {
                if (z.pts.size < 2) {
                    z.pinch = null;
                    z.block = true;
                    if (z.s < 1.08) zoomTo(1, 0, 0, true);
                    const rest = [...z.pts.values()][0];
                    z.pan = rest ? { x: rest.x, y: rest.y, tx: z.x, ty: z.y, onImg: false } : null;
                }
                return;
            }
            const pan = z.pan;
            z.pan = null;
            if (!pan) return;
            if (z.moved) {
                z.block = true; // arrastar não conta como clique (não fecha a foto)
                if (z.dx) {
                    const d = z.dx;
                    z.dx = 0;
                    if (Math.abs(d) > 60 && e.type === 'pointerup' && onStep) {
                        apply();
                        onStep(d < 0 ? 1 : -1);
                        img.classList.remove('lb-in-l', 'lb-in-r');
                        void img.offsetWidth;
                        img.classList.add(d < 0 ? 'lb-in-r' : 'lb-in-l');
                    } else apply(true);
                }
                return;
            }
            if (!pan.onImg) return; // toque no fundo: o clique normal fecha a foto
            const now = Date.now();
            if (now - z.lastTap < 300) {
                clearTimeout(z.tapTimer);
                z.lastTap = 0;
                if (z.s > 1.01) zoomTo(1, 0, 0, true); else zoomTo(2.5, e.clientX, e.clientY, true);
            } else {
                z.lastTap = now;
                z.tapTimer = setTimeout(() => box.classList.toggle('ui-hidden'), 280);
            }
        };
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
        box.addEventListener('click', e => {
            if (!z.block) return;
            z.block = false;
            e.stopPropagation();
            e.preventDefault();
        }, true);
        box.addEventListener('wheel', e => {
            if (box.hidden || e.target.closest('button')) return;
            e.preventDefault();
            zoomTo(z.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
        }, { passive: false });
        img.addEventListener('animationend', () => img.classList.remove('lb-in-l', 'lb-in-r'));

        return {
            // Nova foto: volta ao tamanho normal. showUi: mostra os botões (ao abrir)
            reset(showUi) {
                clearTimeout(z.tapTimer);
                Object.assign(z, { s: 1, x: 0, y: 0, dx: 0, pinch: null, pan: null });
                z.pts.clear();
                apply(false);
                if (!showUi) return;
                box.classList.remove('ui-hidden');
                if (z.hinted) return;
                z.hinted = true;
                const hint = document.createElement('p');
                hint.className = 'lightbox-hint';
                hint.setAttribute('aria-hidden', 'true');
                hint.textContent = window.matchMedia('(pointer: coarse)').matches
                    ? 'Toque duplo ou pinça para dar zoom · um toque esconde os botões'
                    : 'Duplo clique ou roda do mouse para dar zoom';
                box.appendChild(hint);
                setTimeout(() => hint.remove(), 3600);
            },
            isZoomed: () => z.s > 1.01
        };
    }

    // Estilos de verso das cartas (o personagem escolhe no editor)
    const CARD_BACKS = [
        { key: 'cosmico', label: 'Cósmico', icon: '🌌' },
        { key: 'runas', label: 'Runas', icon: '🔮' },
        { key: 'chamas', label: 'Chamas', icon: '🔥' },
        { key: 'gelo', label: 'Gelo', icon: '❄️' },
        { key: 'sombra', label: 'Sombra', icon: '🌑' }
    ];

    // ===== 💥 Palco de impacto (WebGL) =====
    // Uma tela de efeitos de anime desenhada na placa de vídeo, por cima do que estiver atrás:
    // - linhas de velocidade (traço de mangá que fecha num ponto, redesenhadas 12 vezes por segundo como no desenho à mão);
    // - impact frame (a imagem vira preto e branco chapado e inverte uma vez);
    // - onda de choque (um anel que corre para fora e entorta o que está atrás), zoom de impacto e separação de cor;
    // - íris de energia (a cor se abre em círculo com a borda viva).
    // Quem anima os números é o Motion: Motion.animate(fx.u, { shock: [0, 1] }, { duration: 0.8 }).
    // Sem WebGL devolve null e quem chamou segue só com o DOM.
    const IMPACT_VS = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
    const IMPACT_FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uT;
uniform sampler2D uImg;
uniform vec4 uRect;
uniform vec3 uCol;
uniform vec2 uC;
uniform float uLines, uInner, uInk, uSpin, uShock, uShockA, uImpact, uInvert, uZoom, uChroma, uIris, uFlash, uDim, uImgA, uAlpha, uThr;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 w = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}
vec3 tex(vec2 px) {
    vec2 uv = (px - uRect.xy) / uRect.zw;
    vec2 k = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(uImg, clamp(uv, 0.0, 1.0)).rgb * k.x * k.y;
}
void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 c = uC * uRes;
    vec2 d = px - c;
    float len = max(length(d), 1.0);
    float r = len / uRes.y;
    vec2 dir = d / len;
    float ang = atan(d.y, d.x) / 6.28318 + 0.5 + uSpin;

    // onda de choque: anel que corre para fora e entorta o que está atrás
    float rd = r - uShock * 1.7;
    float rw = 0.014 + 0.06 * uShock;
    float ring = exp(-(rd * rd) / (rw * rw)) * uShockA;
    vec2 p = px - dir * ring * 0.05 * uRes.y;

    vec4 o = vec4(0.0);
    if (uImgA > 0.001) {
        vec3 acc = vec3(0.0);
        vec2 cof = dir * (uChroma * 0.014 * uRes.y + ring * 10.0);
        for (int i = 0; i < 6; i++) {
            vec2 q = c + (p - c) * (1.0 - float(i) * uZoom * 0.03);
            acc += vec3(tex(q + cof).r, tex(q).g, tex(q - cof).b);
        }
        vec2 uv = (p - uRect.xy) / uRect.zw;
        vec2 k = step(vec2(0.0), uv) * step(uv, vec2(1.0));
        o = vec4(acc / 6.0, 1.0) * uImgA * k.x * k.y;
    }
    // impact frame: preto e branco chapado; inverte quando uInvert passa de 0,5
    float inv = step(0.5, uInvert);
    float ia = o.a;
    if (uImpact > 0.001) {
        float l = dot(o.rgb, vec3(0.299, 0.587, 0.114)) / max(o.a, 0.001);
        float b = smoothstep(uThr - 0.035, uThr + 0.035, l);
        float m = ia > 0.01 ? mix(b, 1.0 - b, inv) : 0.0;
        vec3 mono = mix(vec3(0.02), mix(vec3(1.0), uCol, 0.15), m);
        o = mix(o, vec4(mono, 1.0), uImpact);
    }
    o = mix(o, vec4(0.0, 0.0, 0.0, 1.0), uDim);

    // íris de energia: a cor se abre do centro com a borda viva
    if (uIris > 0.001) {
        float e = r - uIris + (noise(vec2(ang * 34.0, uT * 0.9)) - 0.5) * 0.09 * min(uIris, 1.0);
        float fill = 1.0 - smoothstep(-0.01, 0.01, e);
        vec3 ic = mix(uCol * 1.1 + 0.28, uCol * 0.5, clamp(r / 1.1, 0.0, 1.0));
        ic *= 0.82 + 0.36 * noise(vec2(ang * 70.0, r * 4.0 - uT * 0.35));
        o = mix(o, vec4(ic, 1.0), fill);
        float rim = (1.0 - smoothstep(0.0, 0.035, abs(e))) * step(uIris, 1.6);
        o = mix(o, vec4(1.0), rim * 0.85);
    }

    // linhas de velocidade (concentração de mangá)
    if (uLines > 0.001) {
        float N = 150.0;
        float cell = ang * N;
        float id = floor(cell);
        float f = fract(cell) - 0.5;
        float h = hash(vec2(id, uT));
        float h2 = hash(vec2(id * 1.7 + 3.1, uT + 11.0));
        float on = step(1.0 - (0.22 + 0.5 * uLines), h);
        float rin = uInner + h2 * 0.32 * (1.15 - uLines);
        float taper = clamp((r - rin) / 0.4, 0.0, 1.0);
        float wd = (0.1 + 0.42 * h2) * taper * 0.5;
        float aa = N / (6.28318 * max(r, 0.02) * uRes.y);
        float ln = on * (1.0 - smoothstep(wd - aa, wd + aa, abs(f))) * smoothstep(rin, rin + 0.05, r);
        float ink = uImpact > 0.5 ? (ia > 0.01 ? 1.0 - inv : 0.0) : uInk;
        vec3 lc = mix(mix(vec3(1.0), uCol, 0.25), vec3(0.0), ink);
        o = mix(o, vec4(lc, 1.0), clamp(ln * uLines * 1.6, 0.0, 1.0));
    }

    float rb = ring * (1.0 - uShock * 0.55);
    o = clamp(o + vec4(mix(vec3(1.0), uCol, 0.2) * rb, rb), 0.0, 1.0);
    o = mix(o, vec4(1.0), uFlash);
    gl_FragColor = o * uAlpha;
}`;
    const IMPACT_U = { lines: 0, inner: 0.3, ink: 0, spin: 0, shock: 0, shockA: 0, impact: 0, invert: 0, zoom: 0, chroma: 0, iris: 0, flash: 0, dim: 0, img: 0, alpha: 1, imgScale: 1, cx: 0.5, cy: 0.45 };
    function cssRGB(css) {
        const g = document.createElement('canvas').getContext('2d');
        if (!g) return [1, 1, 1];
        g.fillStyle = '#fff';
        g.fillStyle = String(css || '#fff');
        const v = g.fillStyle;
        if (v[0] === '#') return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255);
        const m = v.match(/[\d.]+/g);
        return m ? m.slice(0, 3).map(n => Number(n) / 255) : [1, 1, 1];
    }
    function impactGL(parent, opts) {
        const o = Object.assign({ color: '#ffffff', className: '', dpr: 1.25 }, opts || {});
        if (!parent || reducedMotion.matches) return null;
        const canvas = document.createElement('canvas');
        canvas.className = 'impact-gl' + (o.className ? ' ' + o.className : '');
        canvas.setAttribute('aria-hidden', 'true');
        let gl = null;
        try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }); } catch {}
        if (!gl) return null;
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : (console.warn('impacto:', gl.getShaderInfoLog(s)), null); };
        const vs = sh(gl.VERTEX_SHADER, IMPACT_VS), fs = sh(gl.FRAGMENT_SHADER, IMPACT_FS);
        if (!vs || !fs) return null;
        const prog = gl.createProgram();
        gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        gl.useProgram(prog);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const aLoc = gl.getAttribLocation(prog, 'a');
        gl.enableVertexAttribArray(aLoc);
        gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
        const U = {};
        ['uRes', 'uT', 'uImg', 'uRect', 'uCol', 'uC', 'uLines', 'uInner', 'uInk', 'uSpin', 'uShock', 'uShockA', 'uImpact', 'uInvert', 'uZoom', 'uChroma', 'uIris', 'uFlash', 'uDim', 'uImgA', 'uAlpha', 'uThr']
            .forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
        gl.uniform1i(U.uImg, 0);
        // textura vazia até alguma imagem chegar
        const blank = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, blank);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
        const u = Object.assign({}, IMPACT_U);
        let rgb = cssRGB(o.color);
        const cache = new Map();
        let cur = null, focus = { x: 50, y: 25 };
        const loadTex = src => {
            if (cache.has(src)) return cache.get(src);
            const p = new Promise(res => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                    if (dead) return res(null);
                    try {
                        const t = gl.createTexture();
                        gl.bindTexture(gl.TEXTURE_2D, t);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
                        // o corte do preto e branco segue a própria imagem (arte escura ou clara dá o mesmo tanto de branco)
                        let thr = 0.4;
                        try {
                            const c = document.createElement('canvas');
                            c.width = c.height = 48;
                            const g = c.getContext('2d', { willReadFrequently: true });
                            g.drawImage(img, 0, 0, 48, 48);
                            const d = g.getImageData(0, 0, 48, 48).data, L = [];
                            for (let i = 0; i < d.length; i += 4) L.push((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255);
                            L.sort((x, y) => x - y);
                            thr = Math.min(0.85, Math.max(0.06, L[Math.floor(L.length * 0.6)]));
                        } catch {}
                        res({ t, w: img.naturalWidth, h: img.naturalHeight, thr });
                    } catch { res(null); } // imagem de outro site sem permissão: segue sem ela
                };
                img.onerror = () => res(null);
                img.src = src;
            });
            p.then(v => { p.ready = v; });
            cache.set(src, p);
            return p;
        };
        let dead = false, raf = 0, drew = false;
        const t0 = performance.now();
        const W = () => Math.round((canvas.clientWidth || innerWidth) * dpr), H = () => Math.round((canvas.clientHeight || innerHeight) * dpr);
        const dpr = Math.min(window.devicePixelRatio || 1, o.dpr);
        function draw(now) {
            if (dead) return;
            raf = requestAnimationFrame(draw);
            const w = W(), h = H();
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
            const busy = u.lines > 0.002 || u.shockA > 0.002 || u.impact > 0.002 || u.iris > 0.002 || u.flash > 0.002 || u.dim > 0.002 || (u.img > 0.002 && cur);
            if (!busy || u.alpha <= 0.002) {
                if (drew) { gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); drew = false; }
                return;
            }
            drew = true;
            gl.viewport(0, 0, w, h);
            gl.bindTexture(gl.TEXTURE_2D, cur ? cur.t : blank);
            // a imagem cobre a tela, mirando no ponto de foco (e dá zoom nele)
            if (cur) {
                const s = Math.max(w / cur.w, h / cur.h) * u.imgScale, dw = cur.w * s, dh = cur.h * s;
                gl.uniform4f(U.uRect, (w - dw) * focus.x / 100, (h - dh) * focus.y / 100, dw, dh);
            } else gl.uniform4f(U.uRect, 0, 0, 1, 1);
            gl.uniform2f(U.uRes, w, h);
            gl.uniform1f(U.uT, Math.floor((now - t0) / 1000 * 12) % 997);
            gl.uniform3f(U.uCol, rgb[0], rgb[1], rgb[2]);
            gl.uniform2f(U.uC, u.cx, u.cy);
            gl.uniform1f(U.uLines, u.lines); gl.uniform1f(U.uInner, u.inner); gl.uniform1f(U.uInk, u.ink); gl.uniform1f(U.uSpin, u.spin);
            gl.uniform1f(U.uShock, u.shock); gl.uniform1f(U.uShockA, u.shockA); gl.uniform1f(U.uImpact, u.impact); gl.uniform1f(U.uInvert, u.invert);
            gl.uniform1f(U.uZoom, u.zoom); gl.uniform1f(U.uChroma, u.chroma); gl.uniform1f(U.uIris, u.iris); gl.uniform1f(U.uFlash, u.flash);
            gl.uniform1f(U.uDim, u.dim); gl.uniform1f(U.uImgA, cur ? u.img : 0); gl.uniform1f(U.uAlpha, Math.min(1, Math.max(0, u.alpha))); gl.uniform1f(U.uThr, cur ? cur.thr : 0.4);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        raf = requestAnimationFrame(draw);
        (o.before && o.before.parentNode === parent) ? parent.insertBefore(canvas, o.before) : parent.appendChild(canvas);
        return {
            u, canvas,
            // prepara a imagem sem mostrar
            preload(src) { return src ? loadTex(src) : Promise.resolve(null); },
            // usa a imagem (se já carregou, troca no mesmo quadro)
            image(src, f) {
                if (f) focus = { x: Number(f.x) || 50, y: Number(f.y) || 25 };
                if (!src) { cur = null; return Promise.resolve(null); }
                const p = loadTex(src);
                if (p.ready !== undefined) { cur = p.ready; return Promise.resolve(cur); }
                return p.then(v => { if (!dead) cur = v; return v; });
            },
            color(css) { rgb = cssRGB(css); },
            // põe os números de volta no repouso (sem animar)
            reset(extra) { Object.assign(u, IMPACT_U, extra || {}); },
            destroy() {
                if (dead) return;
                dead = true;
                cancelAnimationFrame(raf);
                try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch {}
                canvas.remove();
            }
        };
    }

    // ===== ⚡ Sequência de transformação (ficha, cartas e prévia do editor) =====
    // Motion controla tudo (DOM e os números do palco WebGL):
    // carga: linhas de velocidade fecham no personagem, anéis finos e tremor cada vez maior;
    // auge: impact frame (o retrato em preto e branco, invertendo uma vez), depois a cor da forma explode em íris
    // de borda viva com onda de choque, o nome em Anton sobe letra por letra e o rank novo bate com outra onda.
    // onPeak() roda no auge (é quando a ficha troca por baixo). Toque pula a cena.
    function transformFx(opts) {
        const o = Object.assign({ name: '', kicker: 'Transformação', color: '#4ecdc4', rarity: '', image: '', emoji: '',
            rankFrom: '', rankTo: '', unlocked: [], quick: false, onPeak: null, charge: undefined, perfect: false }, opts || {});
        const skipAll = () => { if (o.onPeak) o.onPeak(); return Promise.resolve(); };
        if (reducedMotion.matches) return skipAll();
        return loadMotion().then(M => new Promise(resolve => {
            // carga já feita no botão (segurar) = só um respiro antes do auge
            const charge = o.quick ? 0 : (Number.isFinite(o.charge) ? o.charge : 1000);
            const hold = o.quick ? 1100 : 2100;
            const OUT = [0.16, 1, 0.3, 1], IN_OUT = [0.76, 0, 0.24, 1], IN = [0.7, 0, 0.84, 0];
            const color = o.perfect ? '#ffc93a' : o.color;
            const el = document.createElement('div');
            el.className = `tfx${o.quick ? ' is-quick' : ''}${o.rarity ? ' tfx-' + o.rarity : ''}${o.perfect ? ' is-perfect' : ''}`;
            el.style.setProperty('--tfx', o.color);
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            const masked = text => String(text || '').trim().split(/\s+/).filter(Boolean).map(w =>
                `<span class="tfx-word">${[...w].map(c => `<span class="tfx-mask"><span class="tfx-ch">${escapeHtml(c)}</span></span>`).join('')}</span>`).join(' ');
            const rank = o.rankFrom && o.rankTo && o.rankFrom !== o.rankTo
                ? `<p class="tfx-rank"><span class="tfx-rank-old">Rank ${escapeHtml(o.rankFrom)}</span> <i>→</i> <b>${escapeHtml(o.rankTo)}</b></p>` : '';
            const unlock = o.unlocked && o.unlocked.length
                ? `<p class="tfx-unlock">🔓 Nova habilidade: ${o.unlocked.map(escapeHtml).join(' · ')}</p>` : '';
            el.innerHTML = `
                <div class="tfx-iris" aria-hidden="true"></div>
                ${[0, 1, 2].map(() => '<span class="tfx-ring" aria-hidden="true"></span>').join('')}
                <div class="tfx-core" aria-hidden="true"><span class="tfx-avatar">${o.image ? `<img src="${escapeHtml(o.image)}" alt="">` : `<span>${escapeHtml(o.emoji || '⚡')}</span>`}</span></div>
                <div class="tfx-title"><p class="tfx-kicker">${masked(o.perfect ? '⚡ Liberação perfeita' : o.kicker)}</p><h2 class="tfx-name" aria-label="${escapeHtml(o.name)}">${masked(o.name)}</h2>${rank}${unlock}</div>
                <p class="tfx-skip" aria-hidden="true">toque para pular</p>`;
            document.body.appendChild(el);
            const q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)];
            const fx = impactGL(el, { color, before: el.firstChild });
            const u = fx ? fx.u : null;
            if (fx) { u.cx = 0.5; u.cy = 0.42; if (o.image) fx.preload(o.image); }
            const anims = [];
            const A = (t, kf, opt) => { if (!t || (Array.isArray(t) && !t.length)) return null; const a = M.animate(t, kf, opt); anims.push(a); return a; };
            const AU = (kf, opt) => (u ? A(u, kf, opt) : null);
            const avatar = q('.tfx-avatar'), core = q('.tfx-core'), rings = qa('.tfx-ring');
            A(el, { opacity: [0, 1] }, { duration: 0.2 });

            // carga: linhas de velocidade fecham no personagem, ele encolhe e treme, anéis finos se fecham cada vez mais rápido
            let charging = [];
            if (charge > 0) {
                const secs = charge / 1000;
                charging.push(AU({ lines: [0, 0.75], inner: [0.75, 0.2] }, { duration: secs, ease: 'easeIn' }));
                A(avatar, { scale: [0.92, 0.78] }, { duration: secs, ease: 'easeIn' });
                charging.push(A(core, { x: [0, -2, 3, -3, 4, -4, 5, -5, 0], rotate: [0, -1, 1, -2, 2, -2, 3, -3, 0] }, { duration: secs, ease: 'linear' }));
                rings.forEach((r, i) => charging.push(A(r, { scale: [3.2, 0.9], opacity: [0, 0.9, 0] }, { duration: Math.max(0.3, secs / 2.2), delay: i * Math.max(0.1, secs / 7), repeat: Infinity, ease: 'easeIn' })));
            }

            let peaked = false, ended = false;
            const timers = [];
            const later = (ms, fn) => timers.push(setTimeout(() => { if (!ended) fn(); }, ms));
            // a explosão: cor, onda, nome
            let bursted = false;
            const burst = () => {
                if (bursted) return;
                bursted = true;
                if (u) {
                    fx.reset({ cx: 0.5, cy: 0.42 });
                    u.iris = 0.02; u.lines = 1; u.inner = 0.1; u.chroma = 1;
                    AU({ iris: [0.02, 1.9] }, { duration: o.quick ? 0.45 : 0.6, ease: OUT });
                    AU({ shock: [0, 1], shockA: [1, 0] }, { duration: 1.1, ease: OUT });
                    AU({ lines: [1, 0.32], inner: [0.1, 0.46] }, { duration: 1.6, ease: OUT });
                    AU({ spin: [0, 0.035] }, { duration: 3, ease: 'linear' });
                    AU({ flash: [0.55, 0], chroma: [1, 0] }, { duration: 0.35, ease: 'easeOut' });
                    // a cor assenta num fundo profundo para o nome ler bem
                    AU({ alpha: [1, 0.62] }, { duration: 0.9, delay: 0.55, ease: 'easeInOut' });
                } else {
                    const iris = A(q('.tfx-iris'), { clipPath: ['circle(0% at 50% 42%)', 'circle(150% at 50% 42%)'], opacity: [1, 1] }, { duration: 0.5, ease: IN_OUT });
                    Promise.resolve(iris).catch(() => {}).then(() => { if (!ended) A(q('.tfx-iris'), { opacity: [1, 0.55] }, { duration: 0.55, ease: 'easeOut' }); });
                }
                A(el, { x: [0, -16, 13, -9, 6, -3, 0] }, { duration: 0.45, ease: 'linear' });
                A(core, { opacity: [0, 1] }, { duration: 0.08 });
                A(avatar, { scale: [0.45, 1] }, { type: 'spring', stiffness: 380, damping: 13 });
                q('.tfx-title').style.opacity = '1';
                A(qa('.tfx-kicker .tfx-ch'), { y: ['110%', '0%'], opacity: [0, 1] }, { type: 'spring', stiffness: 320, damping: 28, delay: M.stagger(0.016, { startDelay: 0.12 }) });
                const chs = qa('.tfx-name .tfx-ch');
                const name = A(chs, { y: ['115%', '0%'], opacity: [0, 1] }, { type: 'spring', stiffness: 340, damping: 19, delay: M.stagger(0.035, { startDelay: 0.18 }) });
                Promise.resolve(name).catch(() => {}).then(() => {
                    if (ended) return;
                    q('.tfx-title').classList.add('is-open');
                    A(q('.tfx-name'), { scale: [1.08, 1] }, { type: 'spring', stiffness: 500, damping: 16 });
                });
                // rank: o velho aparece, o novo bate com mais uma onda
                const rk = q('.tfx-rank');
                if (rk) {
                    const at = 0.55 + chs.length * 0.035;
                    A(rk, { opacity: [0, 1] }, { duration: 0.2, delay: at });
                    A(rk.querySelector('.tfx-rank-old'), { opacity: [0, 0.6], x: [-14, 0] }, { duration: 0.35, delay: at, ease: OUT });
                    A(rk.querySelector('b'), { scale: [2.8, 1], opacity: [0, 1] }, { type: 'spring', stiffness: 520, damping: 15, delay: at + 0.25 });
                    later((at + 0.3) * 1000, () => {
                        const b = rk.querySelector('b').getBoundingClientRect();
                        if (u) { u.cx = (b.left + b.width / 2) / innerWidth; u.cy = (b.top + b.height / 2) / innerHeight; AU({ shock: [0, 0.55], shockA: [0.8, 0] }, { duration: 0.8, ease: OUT }); }
                        A(q('.tfx-title'), { x: [0, -6, 5, -3, 0] }, { duration: 0.3, ease: 'linear' });
                    });
                }
                A(q('.tfx-unlock'), { opacity: [0, 1], y: [18, 0] }, { type: 'spring', stiffness: 260, damping: 24, delay: 1.25 });
            };
            const peak = () => {
                if (peaked) return;
                peaked = true;
                charging.forEach(a => { try { a && a.stop(); } catch {} });
                A(rings, { opacity: 0 }, { duration: 0.12 });
                if (navigator.vibrate) navigator.vibrate(o.quick ? 20 : o.perfect ? [60, 30, 120] : [30, 40, 60]);
                try { if (o.onPeak) o.onPeak(); } catch (err) { console.error(err); }
                // impact frame: o retrato toma a tela em preto e branco chapado e inverte uma vez
                const impact = o.quick ? 0 : 0.26;
                if (u && impact) {
                    if (o.image) fx.image(o.image, { x: 50, y: 22 });
                    fx.reset({ cx: 0.5, cy: 0.42, img: 1, impact: 1, lines: 1, inner: 0.16, zoom: 1, imgScale: 1.3 });
                    AU({ imgScale: [1.3, 1.08], inner: [0.16, 0.22] }, { duration: impact, ease: OUT });
                    AU({ invert: [0, 0, 1, 1] }, { duration: impact, ease: 'linear' });
                    core.style.opacity = '0';
                    A(el, { scale: [1.04, 1] }, { duration: impact, ease: OUT });
                    later(impact * 1000, burst);
                } else burst();
            };
            const finish = () => {
                if (ended) return;
                ended = true;
                timers.forEach(clearTimeout);
                anims.forEach(a => { try { a && a.stop(); } catch {} });
                if (fx) fx.destroy();
                el.remove();
                resolve();
            };
            let leaving = false;
            const out = delay => later(delay, () => {
                if (leaving) return;
                leaving = true;
                // o nome sai por cima, as linhas somem e a tela apaga junto
                q('.tfx-title').classList.remove('is-open');
                A(qa('.tfx-name .tfx-ch'), { y: ['0%', '-115%'], opacity: 0 }, { duration: 0.28, ease: IN, delay: M.stagger(0.012) });
                AU({ lines: 0, alpha: 0 }, { duration: 0.35, ease: IN });
                const gone = A(el, { opacity: 0 }, { duration: 0.32, delay: 0.12 });
                Promise.resolve(gone).catch(() => {}).then(finish);
                timers.push(setTimeout(finish, 900));
            });
            later(charge, peak);
            out(charge + hold);
            el.addEventListener('click', () => {
                if (leaving) return;
                timers.forEach(clearTimeout);
                timers.length = 0;
                if (!peaked) peak(); else burst();
                out(o.quick ? 250 : 600);
            });
        }), skipAll);
    }

    // ===== 🌊 Deformações com filtros SVG: calor no retrato e onda de choque =====
    // O WebGL só deforma o que ele mesmo desenha; textos e botões da página são deformados por filtros SVG.
    // No Safari (iPhone) ficam desligados, porque lá esses filtros bugam em elementos da página.
    const warpOk = typeof navigator !== 'undefined' && !/^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    let warpRoot = null;
    function warpDefs() {
        if (warpRoot) return warpRoot;
        warpRoot = document.createElement('div');
        warpRoot.setAttribute('aria-hidden', 'true');
        warpRoot.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
        warpRoot.innerHTML = `<svg width="0" height="0" focusable="false"><defs>
            <filter id="cxHeat" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">
                <feTurbulence id="cxHeatN" type="fractalNoise" baseFrequency="0.02 0.08" numOctaves="2" seed="4" result="n"/>
                <feDisplacementMap id="cxHeatD" in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/>
            </filter>
            <filter id="cxShock" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
                <feImage id="cxShockM" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="m"/>
                <feDisplacementMap id="cxShockR" in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G" result="r0"/>
                <feColorMatrix in="r0" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
                <feDisplacementMap id="cxShockG" in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G" result="g0"/>
                <feColorMatrix in="g0" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb"/>
                <feBlend in="r" in2="gb" mode="screen"/>
            </filter>
        </defs></svg>`;
        document.body.appendChild(warpRoot);
        return warpRoot;
    }

    // 🔥 calor no retrato: a imagem ondula como ar quente (gelo: tremor fino; sombra: ondas largas)
    const HEAT_STYLE = { gelo: [0.05, 0.05, 0.45], sombra: [0.008, 0.02, 1.6], fogo: [0.018, 0.09, 1.25] };
    function heatWarp(el, element) {
        const stub = { set() {}, burst() {}, stop() {} };
        if (!el || !warpOk || reducedMotion.matches) return stub;
        warpDefs();
        const n = document.getElementById('cxHeatN'), d = document.getElementById('cxHeatD');
        const [fx, fy, mult] = HEAT_STYLE[element] || [0.02, 0.08, 1];
        let power = 0, extra = '', raf = 0, burstAt = -9999, stopped = false;
        const tick = now => {
            raf = 0;
            if (stopped) return;
            const bt = (now - burstAt) / 1000;
            const p = Math.max(power, bt >= 0 && bt < 1.1 ? 1.6 * Math.pow(1 - bt / 1.1, 2) : 0);
            if (p <= 0.01) { el.style.filter = extra; d.setAttribute('scale', '0'); return; }
            const t = now / 1000;
            n.setAttribute('baseFrequency', `${(fx * (1 + 0.15 * Math.sin(t * 2.1))).toFixed(4)} ${(fy * (1 + 0.2 * Math.sin(t * 3.3 + 1))).toFixed(4)}`);
            d.setAttribute('scale', (p * 16 * mult).toFixed(1));
            el.style.filter = `url(#cxHeat)${extra ? ' ' + extra : ''}`;
            raf = requestAnimationFrame(tick);
        };
        const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
        return {
            // p: 0 a ~1,3 · more: filtros extras (brilho) aplicados junto
            set(p, more) { power = Math.max(0, p || 0); extra = more || ''; kick(); },
            burst() { burstAt = performance.now(); kick(); },
            stop() { stopped = true; if (raf) cancelAnimationFrame(raf); raf = 0; el.style.filter = ''; }
        };
    }

    // 🌊 onda de choque: anel que deforma tudo e separa as cores (vermelho × azul) ao passar
    const shockCache = new Map();
    function prepareShock(W, H, cx, cy) {
        if (!warpOk || reducedMotion.matches || !W || !H) return null;
        const key = [W, H, Math.round(cx), Math.round(cy)].join('x');
        if (shockCache.has(key)) return shockCache.get(key);
        const MW = 150, MH = Math.max(60, Math.round(MW * H / W));
        const c = document.createElement('canvas');
        c.width = MW; c.height = MH;
        const x = c.getContext('2d');
        const maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
        const band = Math.max(50, maxR * 0.14);
        const frames = [];
        for (let f = 0; f < 12; f++) {
            const R = maxR * ((f + 1) / 12) * 1.05;
            const img = x.createImageData(MW, MH);
            const dd = img.data;
            for (let j = 0; j < MH; j++) {
                for (let i = 0; i < MW; i++) {
                    const px = (i + 0.5) / MW * W - cx, py = (j + 0.5) / MH * H - cy;
                    const r = Math.hypot(px, py) || 1;
                    const o = (r - R) / band;
                    const s = Math.abs(o) < 1 ? Math.sin(o * Math.PI) * (1 - Math.abs(o)) * 1.6 : 0;
                    const k = (j * MW + i) * 4;
                    dd[k] = 128 + 127 * Math.max(-1, Math.min(1, s * px / r));
                    dd[k + 1] = 128 + 127 * Math.max(-1, Math.min(1, s * py / r));
                    dd[k + 2] = 128;
                    dd[k + 3] = 255;
                }
            }
            x.putImageData(img, 0, 0);
            frames.push(c.toDataURL());
        }
        const out = { frames, W };
        if (shockCache.size > 4) shockCache.clear();
        shockCache.set(key, out);
        return out;
    }
    function shockwave(el, shock, strength = 1) {
        if (!el || !shock || !warpOk) return;
        warpDefs();
        const m = document.getElementById('cxShockM'), dr = document.getElementById('cxShockR'), dg = document.getElementById('cxShockG');
        const t0 = performance.now(), dur = 720;
        el.style.filter = 'url(#cxShock)';
        const step = now => {
            const p = Math.min(1, (now - t0) / dur);
            m.setAttribute('href', shock.frames[Math.min(shock.frames.length - 1, Math.floor(p * shock.frames.length))]);
            const amp = Math.min(90, shock.W * 0.07) * strength * (1 - p);
            dr.setAttribute('scale', (amp * 1.3).toFixed(1));
            dg.setAttribute('scale', (amp * 0.85).toFixed(1));
            if (p < 1 && el.isConnected) requestAnimationFrame(step);
            else el.style.filter = '';
        };
        requestAnimationFrame(step);
    }

    // 👁️ Despertar ocular: padrões da íris (desenhados em traços, raio ~40, centro 0 0).
    // Cada traço tem pathLength="1" para a animação "desenhar" funcionar igual em todos.
    const OCULAR_PATTERNS = [
        { key: 'aneis', label: 'Anéis' }, { key: 'espiral', label: 'Espiral' }, { key: 'estrela', label: 'Estrela' },
        { key: 'fenda', label: 'Fenda' }, { key: 'rachadura', label: 'Rachadura' }, { key: 'flor', label: 'Flor' },
        { key: 'lua', label: 'Luas' }, { key: 'vortice', label: 'Vórtice' }
    ];
    function ocularPattern(kind) {
        const f = n => n.toFixed(1);
        const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
        const P = d => `<path d="${d}" pathLength="1"/>`;
        const C = r => `<circle r="${r}" pathLength="1"/>`;
        const seg = (a, r1, r2) => { const [x1, y1] = rot(0, -r1, a), [x2, y2] = rot(0, -r2, a); return P(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`); };
        const out = [];
        switch (kind) {
            case 'aneis':
                [13, 21, 29, 37].forEach(r => out.push(C(r)));
                for (let i = 0; i < 12; i++) out.push(seg(i * Math.PI / 6, 37, 42));
                break;
            case 'espiral':
                for (let arm = 0; arm < 2; arm++) {
                    let d = '';
                    for (let i = 0; i <= 90; i++) { const [x, y] = rot(5 + 33 * i / 90, 0, i / 90 * Math.PI * 5 + arm * Math.PI); d += (i ? 'L' : 'M') + f(x) + ' ' + f(y); }
                    out.push(P(d));
                }
                out.push(C(40));
                break;
            case 'estrela': {
                let d = '';
                for (let i = 0; i < 12; i++) { const [x, y] = rot(0, -(i % 2 ? 15 : 38), i * Math.PI / 6); d += (i ? 'L' : 'M') + f(x) + ' ' + f(y); }
                out.push(P(d + 'Z'), C(40), C(15));
                break;
            }
            case 'fenda':
                for (let i = 0; i < 20; i++) out.push(seg(i * Math.PI / 10, 13, i % 2 ? 30 : 40));
                out.push('<path class="oc-slit" d="M0 -36Q10 0 0 36Q-10 0 0 -36Z" pathLength="1"/>');
                break;
            case 'rachadura': {
                let s = 7;
                const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
                for (let i = 0; i < 7; i++) {
                    let a = i * Math.PI * 2 / 7 + rnd() * 0.4, r = 7;
                    let [x, y] = rot(0, -r, a);
                    let d = `M${f(x)} ${f(y)}`;
                    while (r < 40) {
                        r += 5 + rnd() * 6;
                        a += (rnd() - 0.5) * 0.5;
                        [x, y] = rot(0, -Math.min(r, 41), a);
                        d += `L${f(x)} ${f(y)}`;
                        if (r > 18 && r < 30 && rnd() > 0.55) {
                            const [bx, by] = rot(0, -(r + 9), a + (rnd() > 0.5 ? 0.35 : -0.35));
                            out.push(P(`M${f(x)} ${f(y)}L${f(bx)} ${f(by)}`));
                        }
                    }
                    out.push(P(d));
                }
                out.push(C(7));
                break;
            }
            case 'flor':
                for (let i = 0; i < 8; i++) {
                    const p = [[0, -9], [11, -24], [0, -39], [-11, -24]].map(([x, y]) => rot(x, y, i * Math.PI / 4));
                    out.push(P(`M${f(p[0][0])} ${f(p[0][1])}Q${f(p[1][0])} ${f(p[1][1])} ${f(p[2][0])} ${f(p[2][1])}Q${f(p[3][0])} ${f(p[3][1])} ${f(p[0][0])} ${f(p[0][1])}`));
                }
                out.push(C(9));
                break;
            case 'lua':
                out.push(C(24));
                for (let i = 0; i < 3; i++) out.push(`<g transform="rotate(${i * 120}) translate(0 -24)">${P('M0 -9A9 9 0 1 1 0 9A12 12 0 0 0 0 -9Z')}</g>`);
                out.push(C(40));
                break;
            case 'vortice':
                out.push(C(40));
                for (let i = 0; i < 5; i++) {
                    const p = [[0, -8], [20, -14], [22, -38]].map(([x, y]) => rot(x, y, i * Math.PI * 2 / 5));
                    out.push(P(`M${f(p[0][0])} ${f(p[0][1])}Q${f(p[1][0])} ${f(p[1][1])} ${f(p[2][0])} ${f(p[2][1])}`));
                }
                out.push(C(8));
                break;
            default:
                return '';
        }
        return out.join('');
    }
    // Olho pequeno (prévia no editor e olhos acesos no retrato)
    function ocularIcon(kind, color) {
        const pat = ocularPattern(kind);
        if (!pat) return '';
        const c = escapeHtml(color || '#b06bff');
        return `<svg viewBox="-48 -48 96 96" aria-hidden="true" focusable="false"><circle r="45" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="2"/><g fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${pat.replace('class="oc-slit"', 'class="oc-slit" fill="#05030a"')}</g>${kind === 'fenda' ? '' : `<circle r="6" fill="#05030a" stroke="${c}" stroke-width="1.5"/>`}</svg>`;
    }

    // 🌌 Fundo vivo: estrelas em 3 camadas que piscam e andam com a rolagem (paralaxe),
    // névoa colorida que respira devagar e, de vez em quando, uma estrela cadente.
    // As estrelas são as mesmas em todas as páginas, então a troca de página não "pisca".
    // Com "reduzir movimento" o céu é desenhado uma vez só, parado.
    // 🌌 Versão 3D (WebGL): você voa devagar por um campo de estrelas de verdade (as perto passam mais rápido),
    // a rolagem e o mouse/celular mexem a câmera, e a nebulosa é fumaça viva que pode ganhar a cor do personagem.
    const skyTintState = { target: null, set: null };
    function skyTint(color) {
        skyTintState.target = color || null;
        if (skyTintState.set) skyTintState.set(skyTintState.target);
    }
    function startSkyGL() {
        const canvas = document.createElement('canvas');
        canvas.className = 'sky-canvas sky-gl';
        canvas.setAttribute('aria-hidden', 'true');
        let gl = null;
        try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); } catch {}
        if (!gl) return false;
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
        const prog = (v, f) => {
            const a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f);
            if (!a || !b) return null;
            const p = gl.createProgram();
            gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
            return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
        };
        const bg = prog('attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }', "precision mediump float;\nuniform vec2 uRes;\nuniform float uTime, uScroll, uTintK;\nuniform vec3 uTint;\nuniform vec2 uLook;\nfloat hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat noise(vec2 p) {\n    vec2 i = floor(p), f = fract(p);\n    vec2 w = f * f * (3.0 - 2.0 * f);\n    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);\n}\nfloat fbm(vec2 p) {\n    float v = 0.0, a = 0.5;\n    for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }\n    return v;\n}\nvoid main() {\n    vec2 uv = gl_FragCoord.xy / uRes.y;\n    uv.y -= uScroll * 0.00018;\n    uv += uLook * 0.035;\n    float t = uTime * 0.012;\n    float n1 = fbm(uv * 1.5 + vec2(t, -t * 0.6));\n    float n2 = fbm(uv * 2.3 - vec2(t * 0.7, t * 0.3) + n1 * 1.4);\n    vec3 c1 = mix(vec3(0.54, 0.17, 0.89), uTint, uTintK);\n    vec3 c2 = mix(vec3(0.12, 0.45, 1.0), uTint * 0.7 + vec3(0.05, 0.05, 0.1), uTintK * 0.75);\n    vec3 c3 = mix(vec3(0.0, 0.75, 0.8), uTint, uTintK * 0.4);\n    vec3 col = c1 * smoothstep(0.3, 0.85, n1) * 0.62 + c2 * smoothstep(0.35, 0.9, n2) * 0.48 + c3 * smoothstep(0.5, 0.95, n1 * n2 * 1.7) * 0.25;\n    col *= 1.0 + uTintK * 0.6;\n    float a = max(col.r, max(col.g, col.b));\n    gl_FragColor = vec4(col, a);\n}");
        const st = prog("attribute vec3 aP;\nattribute vec3 aS;\nuniform float uTime, uScroll, uAspect, uDpr, uTintK;\nuniform vec2 uLook;\nuniform vec3 uTint;\nvarying float vA;\nvarying vec3 vC;\nvoid main() {\n    float z = fract(aP.z + uTime * 0.006);\n    float depth = mix(5.0, 0.35, z);\n    float y = mod(aP.y + uScroll * 0.0009 + 3.0, 6.0) - 3.0;\n    vec2 p = (vec2(aP.x, y) + uLook * vec2(0.25, 0.18) * (1.0 - z)) / depth;\n    gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0);\n    gl_PointSize = clamp(aS.x * uDpr * 2.6 / depth, 1.4 * uDpr, 8.0 * uDpr);\n    float tw = 0.6 + 0.4 * sin(uTime * aS.y + aS.z * 6.283);\n    vA = tw * smoothstep(0.0, 0.18, z) * smoothstep(1.0, 0.86, z) * min(1.0, 0.75 + 1.2 / depth);\n    vC = aS.z < 0.08 ? vec3(0.63, 0.92, 1.0) : aS.z < 0.14 ? vec3(0.84, 0.75, 1.0) : aS.z < 0.26 ? mix(vec3(1.0), uTint, uTintK) : vec3(1.0);\n}", "precision mediump float;\nvarying float vA;\nvarying vec3 vC;\nvoid main() {\n    float d = length(gl_PointCoord - 0.5);\n    float a = (smoothstep(0.5, 0.1, d) * 0.55 + smoothstep(0.22, 0.0, d)) * vA;\n    gl_FragColor = vec4(vC * a, a);\n}");
        if (!bg || !st) return false;
        document.body.prepend(canvas);
        document.documentElement.classList.add('has-sky');

        const quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        // as estrelas são as mesmas em todas as páginas (mesma semente)
        let seed = 20261206;
        const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
        const COUNT = window.innerWidth < 700 ? 420 : 900;
        const data = new Float32Array(COUNT * 6);
        for (let i = 0; i < COUNT; i++) {
            data.set([(rnd() * 2 - 1) * 3.2, (rnd() * 2 - 1) * 3, rnd(), 0.8 + rnd() * rnd() * 2.4, 0.6 + rnd() * 2.2, rnd()], i * 6);
        }
        const stars = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, stars);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        const U = (p, n) => gl.getUniformLocation(p, n);
        const ub = { res: U(bg, 'uRes'), time: U(bg, 'uTime'), scroll: U(bg, 'uScroll'), k: U(bg, 'uTintK'), tint: U(bg, 'uTint'), look: U(bg, 'uLook') };
        const us = { time: U(st, 'uTime'), scroll: U(st, 'uScroll'), asp: U(st, 'uAspect'), dpr: U(st, 'uDpr'), k: U(st, 'uTintK'), tint: U(st, 'uTint'), look: U(st, 'uLook') };
        const aBg = gl.getAttribLocation(bg, 'a'), aP = gl.getAttribLocation(st, 'aP'), aS = gl.getAttribLocation(st, 'aS');

        let w = 0, h = 0, dpr = 1, raf = 0, last = 0;
        const look = { x: 0, y: 0, tx: 0, ty: 0 };
        const tint = { r: 0.6, g: 0.3, b: 1, k: 0, tr: 0.6, tg: 0.3, tb: 1, tk: 0 };
        skyTintState.set = color => {
            const m = /^#?([0-9a-f]{6})$/i.exec(String(color || '').trim());
            if (!m) { tint.tk = 0; return; }
            const n = parseInt(m[1], 16);
            tint.tr = (n >> 16 & 255) / 255; tint.tg = (n >> 8 & 255) / 255; tint.tb = (n & 255) / 255;
            if (tint.k < 0.02) { tint.r = tint.tr; tint.g = tint.tg; tint.b = tint.tb; }
            tint.tk = 1;
            kick();
        };
        if (skyTintState.target) skyTintState.set(skyTintState.target);
        function size() {
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            w = window.innerWidth;
            h = window.innerHeight;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            gl.viewport(0, 0, canvas.width, canvas.height);
        }
        function draw(t) {
            const ease = 0.05;
            for (const c of ['r', 'g', 'b', 'k']) tint[c] += (tint['t' + c] - tint[c]) * ease;
            look.x += (look.tx - look.x) * 0.06;
            look.y += (look.ty - look.y) * 0.06;
            const time = t / 1000, scroll = window.scrollY || 0;
            gl.disable(gl.BLEND);
            gl.useProgram(bg);
            gl.bindBuffer(gl.ARRAY_BUFFER, quad);
            gl.enableVertexAttribArray(aBg);
            gl.vertexAttribPointer(aBg, 2, gl.FLOAT, false, 0, 0);
            gl.uniform2f(ub.res, canvas.width, canvas.height);
            gl.uniform1f(ub.time, time);
            gl.uniform1f(ub.scroll, scroll);
            gl.uniform1f(ub.k, tint.k);
            gl.uniform3f(ub.tint, tint.r, tint.g, tint.b);
            gl.uniform2f(ub.look, look.x, look.y);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.disableVertexAttribArray(aBg);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE);
            gl.useProgram(st);
            gl.bindBuffer(gl.ARRAY_BUFFER, stars);
            gl.enableVertexAttribArray(aP);
            gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0);
            gl.enableVertexAttribArray(aS);
            gl.vertexAttribPointer(aS, 3, gl.FLOAT, false, 24, 12);
            gl.uniform1f(us.time, time);
            gl.uniform1f(us.scroll, scroll);
            gl.uniform1f(us.asp, w / Math.max(1, h));
            gl.uniform1f(us.dpr, dpr);
            gl.uniform1f(us.k, tint.k);
            gl.uniform3f(us.tint, tint.r, tint.g, tint.b);
            gl.uniform2f(us.look, look.x, look.y);
            gl.drawArrays(gl.POINTS, 0, COUNT);
            gl.disableVertexAttribArray(aP);
            gl.disableVertexAttribArray(aS);
        }
        let busyUntil = 0;
        const kick = () => { busyUntil = performance.now() + 1500; };
        function frame(t) {
            raf = requestAnimationFrame(frame);
            // parado: ~30 quadros por segundo bastam; rolando, mexendo o mouse ou trocando de cor: todos
            if (t > busyUntil && t - last < 32) return;
            last = t;
            draw(t);
        }
        function start() {
            cancelAnimationFrame(raf);
            raf = 0;
            if (reducedMotion.matches) { tint.k = tint.tk; draw(40000); return; }
            if (!document.hidden) raf = requestAnimationFrame(frame);
        }
        size();
        start();
        window.addEventListener('resize', () => { size(); if (reducedMotion.matches) draw(40000); });
        window.addEventListener('scroll', kick, { passive: true });
        window.addEventListener('pointermove', e => {
            if (e.pointerType === 'touch') return;
            look.tx = (e.clientX / Math.max(1, w)) * 2 - 1;
            look.ty = 1 - (e.clientY / Math.max(1, h)) * 2;
            kick();
        }, { passive: true });
        document.addEventListener('visibilitychange', start);
        if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', start);
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); canvas.remove(); document.documentElement.classList.remove('has-sky'); skyTintState.set = null; startSky2D(); });
        return true;
    }

    function startSky() {
        if (!document.getElementById('siteNav') || document.querySelector('.sky-canvas')) return;
        if (startSkyGL()) return;
        startSky2D();
    }
    function startSky2D() {
        const canvas = document.createElement('canvas');
        canvas.className = 'sky-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        document.body.prepend(canvas);
        document.documentElement.classList.add('has-sky');

        const LAYER = [
            { r: 0.75, speed: 0.025 },
            { r: 1.15, speed: 0.06 },
            { r: 1.7, speed: 0.12 }
        ];
        const NEBULA = [
            { rgb: '138, 43, 226', x: 0.2, y: 0.18, r: 0.55, a: 0.13, sp: 0.00006, ph: 0 },
            { rgb: '30, 144, 255', x: 0.85, y: 0.6, r: 0.5, a: 0.11, sp: 0.00005, ph: 2 },
            { rgb: '0, 206, 209', x: 0.5, y: 0.98, r: 0.5, a: 0.08, sp: 0.00007, ph: 4 }
        ];
        let w = 0, h = 0, dpr = 1, stars = [], raf = 0, last = 0, lastScroll = -1;
        let shoot = null, nextShoot = performance.now() + 6000 + Math.random() * 8000;

        function build() {
            dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            w = window.innerWidth;
            h = Math.max(window.innerHeight, document.documentElement.clientHeight);
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            let seed = 20261206;
            const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
            const count = Math.max(60, Math.min(320, Math.round(w * h / 4200)));
            stars = Array.from({ length: count }, () => {
                const p = rnd();
                const layer = p < 0.62 ? 0 : p < 0.9 ? 1 : 2;
                const tint = rnd();
                return {
                    x: rnd(), y: rnd(), layer,
                    r: LAYER[layer].r * (0.75 + rnd() * 0.5),
                    a: 0.45 + rnd() * 0.55,
                    tw: 0.5 + rnd() * 1.8,
                    ph: rnd() * 6.283,
                    color: tint < 0.08 ? '160, 235, 255' : tint < 0.14 ? '215, 190, 255' : '255, 255, 255'
                };
            });
        }

        function draw(t, still) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);
            const span = Math.max(w, h);
            // névoa
            for (const n of NEBULA) {
                const k = still ? 0 : t * n.sp;
                const x = (n.x + Math.sin(k + n.ph) * 0.06) * w;
                const y = (n.y + Math.cos(k * 0.8 + n.ph) * 0.05) * h;
                const a = n.a * (still ? 1 : 0.8 + 0.2 * Math.sin(k * 1.7 + n.ph));
                const g = ctx.createRadialGradient(x, y, 0, x, y, n.r * span);
                g.addColorStop(0, `rgba(${n.rgb}, ${a})`);
                g.addColorStop(1, `rgba(${n.rgb}, 0)`);
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, w, h);
            }
            // estrelas
            const scroll = still ? 0 : window.scrollY || 0;
            for (const s of stars) {
                let y = s.y * h - scroll * LAYER[s.layer].speed;
                y = ((y % h) + h) % h;
                const a = still ? s.a : s.a * (0.6 + 0.4 * Math.sin(t * 0.001 * s.tw + s.ph));
                ctx.fillStyle = `rgba(${s.color}, ${a})`;
                ctx.beginPath();
                ctx.arc(s.x * w, y, s.r, 0, 6.283);
                ctx.fill();
                if (s.layer === 2 && a > 0.6) {
                    ctx.fillStyle = `rgba(${s.color}, ${(a - 0.6) * 0.35})`;
                    ctx.beginPath();
                    ctx.arc(s.x * w, y, s.r * 3.2, 0, 6.283);
                    ctx.fill();
                }
            }
            // estrela cadente
            if (still) return;
            if (!shoot && t > nextShoot) {
                shoot = { t0: t, x: w * (0.15 + Math.random() * 0.7), y: h * (0.05 + Math.random() * 0.3), dx: (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.3), len: 90 + Math.random() * 80 };
            }
            if (shoot) {
                const p = (t - shoot.t0) / 900;
                if (p >= 1) { shoot = null; nextShoot = t + 12000 + Math.random() * 16000; return; }
                const d = p * Math.max(w, 600) * 0.45;
                const hx = shoot.x + shoot.dx * d, hy = shoot.y + d * 0.55;
                const tx = hx - shoot.dx * shoot.len, ty = hy - shoot.len * 0.55;
                const fade = Math.sin(p * Math.PI);
                const g = ctx.createLinearGradient(hx, hy, tx, ty);
                g.addColorStop(0, `rgba(255, 255, 255, ${0.9 * fade})`);
                g.addColorStop(1, 'rgba(160, 235, 255, 0)');
                ctx.strokeStyle = g;
                ctx.lineWidth = 1.4;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(tx, ty);
                ctx.stroke();
            }
        }

        function frame(t) {
            raf = requestAnimationFrame(frame);
            const scroll = window.scrollY || 0;
            // parado: ~30 quadros por segundo bastam (economiza bateria); rolando: todos
            if (scroll === lastScroll && !shoot && t - last < 32) return;
            last = t;
            lastScroll = scroll;
            draw(t, false);
        }

        function start() {
            cancelAnimationFrame(raf);
            raf = 0;
            if (reducedMotion.matches) { draw(0, true); return; }
            if (!document.hidden) raf = requestAnimationFrame(frame);
        }

        build();
        start();
        let lastW = w;
        window.addEventListener('resize', () => {
            // no celular a barra do navegador muda a altura ao rolar: só refaz o céu se a largura mudar
            const nh = Math.max(window.innerHeight, document.documentElement.clientHeight);
            if (window.innerWidth !== lastW || Math.abs(nh - h) > 160) { build(); lastW = w; }
            if (reducedMotion.matches) draw(0, true);
        });
        document.addEventListener('visibilitychange', start);
        if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', start);
    }

    // 🎞️ Motion (motion.dev, licença MIT, versão 15.0.2): animações com física de mola, sequências e rolagem.
    // O arquivo fica em vendor/motion.js e só é baixado quando alguma página pedir: Codex.loadMotion().then(M => M.animate(...))
    let motionPromise = null;
    // ===== 📦 Scripts sob demanda =====
    // Os efeitos do retrato e a abertura só são baixados na primeira vez que alguém precisa deles.
    const scriptLoads = new Map();
    function loadScript(src) {
        if (!scriptLoads.has(src)) {
            scriptLoads.set(src, new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = src;
                s.async = true;
                s.onload = () => resolve();
                s.onerror = () => { scriptLoads.delete(src); s.remove(); reject(new Error(src + ' não carregou')); };
                document.head.appendChild(s);
            }));
        }
        return scriptLoads.get(src);
    }
    // Elementos (a ficha usa já na primeira tela, então ficam aqui e não nos efeitos do retrato)
    const ELEMENTS = [
        { key: 'gelo', label: 'Gelo', icon: '❄️' },
        { key: 'fogo', label: 'Fogo', icon: '🔥' },
        { key: 'raio', label: 'Raio', icon: '⚡' },
        { key: 'sombra', label: 'Sombra', icon: '🌑' },
        { key: 'cosmos', label: 'Cosmos', icon: '🌌' },
        { key: 'natureza', label: 'Natureza', icon: '🍃' }
    ];

    function loadMotion() {
        if (window.Motion && window.Motion.animate) return Promise.resolve(window.Motion);
        if (!motionPromise) {
            motionPromise = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = 'vendor/motion.js?v=15.0.2';
                s.async = true;
                s.onload = () => (window.Motion && window.Motion.animate ? resolve(window.Motion) : reject(new Error('Motion não carregou')));
                s.onerror = () => { motionPromise = null; s.remove(); reject(new Error('Motion não carregou')); };
                document.head.appendChild(s);
            });
        }
        return motionPromise;
    }

    // ===== 🎞️ Ajudantes do Motion (usados pelas páginas) =====
    // Só animam se o Motion já carregou e a pessoa não pediu "reduzir movimento"; senão mostram o valor final.
    function motionNow() { return !reducedMotion.matches && window.Motion && window.Motion.animate ? window.Motion : null; }
    const done = a => Promise.resolve(a).catch(() => {});

    // 🔢 número que sobe contando e dá um "soco" no final (com faíscas se for alto)
    function countUp(el, to, o = {}) {
        if (!el) return;
        const target = Number(to);
        if (!Number.isFinite(target)) return;
        const M = motionNow();
        if (el._cxCount) { try { el._cxCount.stop(); } catch {} el._cxCount = null; }
        const show = v => { el.textContent = String(Math.round(v)); };
        const from = Number.isFinite(Number(o.from)) ? Number(o.from) : 0;
        if (!M || from === target) { show(target); return; }
        el.classList.add('cx-num');
        show(from);
        const a = M.animate(from, target, { duration: o.duration || Math.min(1.3, 0.45 + Math.abs(target - from) / 900), delay: o.delay || 0, ease: [0.16, 1, 0.3, 1], onUpdate: show });
        el._cxCount = a;
        done(a).then(() => {
            if (el._cxCount !== a) return;
            el._cxCount = null;
            show(target);
            if (o.punch !== false) M.animate(el, { scale: [1.35, 1] }, { type: 'spring', stiffness: 520, damping: 11 });
            if (o.sparks) sparkBurst(el, o.color);
        });
    }

    // ✨ faíscas saindo de um elemento
    function sparkBurst(el, color, n = 12) {
        const M = motionNow();
        if (!M || !el) return;
        const r = el.getBoundingClientRect();
        if (!r.width) return;
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        for (let i = 0; i < n; i++) {
            const s = document.createElement('span');
            s.className = 'cx-spark';
            s.style.left = cx + 'px';
            s.style.top = cy + 'px';
            if (color) s.style.setProperty('--spark', color);
            document.body.appendChild(s);
            const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 48;
            done(M.animate(s, { x: [0, Math.cos(a) * d], y: [0, Math.sin(a) * d - 12], scale: [1, 0], opacity: [1, 0] }, { duration: 0.5 + Math.random() * 0.35, ease: [0.2, 0.8, 0.3, 1] })).then(() => s.remove());
        }
    }

    // ✂️ quebra um texto em letras (cada palavra fica inteira na linha); o texto real continua para leitores de tela
    function splitLetters(el) {
        if (!el) return [];
        if (!el.dataset.split) {
            const text = el.textContent;
            el.dataset.split = '1';
            el.innerHTML = `<span class="sr-only">${escapeHtml(text)}</span>` + text.split(/(\s+)/).map(w => /^\s+$/.test(w) ? ' '
                : w ? `<span class="cx-w" aria-hidden="true">${[...w].map(c => `<span class="cx-ch">${escapeHtml(c)}</span>`).join('')}</span>` : '').join('');
        }
        return [...el.querySelectorAll('.cx-ch')];
    }

    // 📊 barras que enchem com mola (passam do ponto e voltam); from = valores de antes (0 a 100)
    function springBars(bars, from = []) {
        const M = motionNow();
        bars.forEach((bar, i) => {
            const v = Math.max(0, Math.min(100, Number(bar.dataset.value) || 0));
            if (!M) { bar.style.width = v + '%'; return; }
            bar.classList.add('cx-spring-bar');
            bar.style.width = v + '%';
            const f = v ? Math.max(0, Math.min(1.6, (Number(from[i]) || 0) / v)) : 1;
            M.animate(bar, { scaleX: [f, 1] }, { type: 'spring', stiffness: 170, damping: 10, delay: i * 0.045 });
        });
    }

    window.Codex = {
        RARITIES, RARITY_ORDER, WORLD_TYPES, STATS, RANKS, SPECIAL_RANKS, CARD_BACKS,
        reducedMotion,
        escapeHtml, rarity, hexToRgba, slugify, paragraphs,
        emptyWorld, normalizeWorld, loadJSON, loadWorld,
        typeOf, findEntity, characterLinks, charactersLinkedTo,
        entityUrl, characterUrl,
        renderNav, rarityFx, transformFx, impactGL, loadScript, ELEMENTS, skyTint, loadMotion, motionNow, countUp, sparkBurst, splitLetters, springBars, OCULAR_PATTERNS, ocularPattern, ocularIcon, heatWarp, prepareShock, shockwave, warpOk,
        powerOf, rankOf, rankByKey, powerText, uniqueStatsFor, mainAbility, thumbFor, hdFor, tinyFor, focusXY, focusOf, photoZoom
    };

    startSky();
})();
