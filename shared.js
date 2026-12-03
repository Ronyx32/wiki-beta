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

    // ===== Poder total e Rank (somando os 6 atributos) =====
    const RANKS = [
        { min: 95, rank: 'SSS', color: '#ff4fd8' },
        { min: 90, rank: 'SS', color: '#ff9800' },
        { min: 80, rank: 'S', color: '#ffd36b' },
        { min: 65, rank: 'A', color: '#4ecdc4' },
        { min: 50, rank: 'B', color: '#45b7d1' },
        { min: 35, rank: 'C', color: '#9ca3af' },
        { min: 0, rank: 'D', color: '#6b7280' }
    ];
    function powerOf(stats) {
        return STATS.reduce((sum, s) => sum + (Number(stats && stats[s.key]) || 0), 0);
    }
    function rankOf(stats) {
        const avg = powerOf(stats) / STATS.length;
        return RANKS.find(r => avg >= r.min);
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

    // Estilos de verso das cartas (o personagem escolhe no editor)
    const CARD_BACKS = [
        { key: 'cosmico', label: 'Cósmico', icon: '🌌' },
        { key: 'runas', label: 'Runas', icon: '🔮' },
        { key: 'chamas', label: 'Chamas', icon: '🔥' },
        { key: 'gelo', label: 'Gelo', icon: '❄️' },
        { key: 'sombra', label: 'Sombra', icon: '🌑' }
    ];

    // ===== ⚡ Sequência de transformação (ficha, cartas e prévia do editor) =====
    // Tela escurece, a energia converge, flash + onda de choque e o nome da forma aparece grande.
    // onPeak() roda no auge (é quando a ficha troca por baixo). Toque pula a cena.
    function transformFx(opts) {
        const o = Object.assign({ name: '', kicker: 'Transformação', color: '#4ecdc4', rarity: '', image: '', emoji: '',
            rankFrom: '', rankTo: '', unlocked: [], quick: false, onPeak: null }, opts || {});
        if (reducedMotion.matches) { if (o.onPeak) o.onPeak(); return Promise.resolve(); }
        return new Promise(resolve => {
            const charge = o.quick ? 0 : 1000;
            const hold = o.quick ? 750 : 1500;
            const el = document.createElement('div');
            el.className = `tfx${o.quick ? ' is-quick' : ''}${o.rarity ? ' tfx-' + o.rarity : ''}`;
            el.style.setProperty('--tfx', o.color);
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            const rank = o.rankFrom && o.rankTo && o.rankFrom !== o.rankTo
                ? `<p class="tfx-rank">Rank <b>${escapeHtml(o.rankFrom)}</b> → <b>${escapeHtml(o.rankTo)}</b></p>` : '';
            const unlock = o.unlocked && o.unlocked.length
                ? `<p class="tfx-unlock">🔓 Nova habilidade: ${o.unlocked.map(escapeHtml).join(' · ')}</p>` : '';
            el.innerHTML = `
                <canvas class="tfx-canvas" aria-hidden="true"></canvas>
                <div class="tfx-core" aria-hidden="true"><span class="tfx-avatar">${o.image ? `<img src="${escapeHtml(o.image)}" alt="">` : `<span>${escapeHtml(o.emoji || '⚡')}</span>`}</span></div>
                <div class="tfx-ring" aria-hidden="true"></div>
                <div class="tfx-flash" aria-hidden="true"></div>
                <div class="tfx-title"><p class="tfx-kicker">${escapeHtml(o.kicker)}</p><h2 class="tfx-name">${escapeHtml(o.name)}</h2>${rank}${unlock}</div>
                <p class="tfx-skip" aria-hidden="true">toque para pular</p>`;
            document.body.appendChild(el);

            // Partículas: convergem até o auge e explodem para fora depois
            const canvas = el.querySelector('canvas');
            const ctx = canvas.getContext('2d');
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const W = window.innerWidth, H = window.innerHeight;
            canvas.width = W * dpr; canvas.height = H * dpr;
            ctx.scale(dpr, dpr);
            const cx = W / 2, cy = H * 0.42;
            const far = Math.hypot(W, H) * 0.6;
            const cols = [o.color, '#ffffff', o.color];
            const inward = Array.from({ length: o.quick ? 0 : 110 }, () => {
                const a = Math.random() * Math.PI * 2;
                return { a, r0: far * (0.6 + Math.random() * 0.5), delay: Math.random() * 0.45, size: 1 + Math.random() * 2.2, c: cols[Math.floor(Math.random() * 3)] };
            });
            const burst = Array.from({ length: 80 }, () => {
                const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 9;
                return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 40 + Math.random() * 40, size: 1 + Math.random() * 2.6, c: cols[Math.floor(Math.random() * 3)] };
            });
            const t0 = performance.now();
            let peaked = false, ended = false, raf = 0;
            const draw = now => {
                const t = now - t0;
                ctx.clearRect(0, 0, W, H);
                ctx.globalCompositeOperation = 'lighter';
                if (!peaked) {
                    inward.forEach(p => {
                        const k = Math.max(0, Math.min(1, (t / charge - p.delay) / (1 - p.delay)));
                        const e = k * k;
                        const r = p.r0 * (1 - e);
                        const x = cx + Math.cos(p.a + e * 1.2) * r, y = cy + Math.sin(p.a + e * 1.2) * r;
                        ctx.globalAlpha = 0.25 + k * 0.75;
                        ctx.fillStyle = p.c;
                        ctx.beginPath(); ctx.arc(x, y, p.size, 0, 7); ctx.fill();
                    });
                } else {
                    burst.forEach(p => {
                        if (p.life > p.max) return;
                        p.life++; p.x += p.vx; p.y += p.vy; p.vx *= 0.97; p.vy *= 0.97;
                        ctx.globalAlpha = 1 - p.life / p.max;
                        ctx.fillStyle = p.c;
                        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
                    });
                }
                if (!ended) raf = requestAnimationFrame(draw);
            };
            raf = requestAnimationFrame(draw);

            const timers = [];
            const peak = () => {
                if (peaked) return;
                peaked = true;
                el.classList.add('is-peak');
                if (navigator.vibrate) navigator.vibrate(o.quick ? 20 : [30, 40, 60]);
                try { if (o.onPeak) o.onPeak(); } catch (err) { console.error(err); }
            };
            const finish = () => {
                if (ended) return;
                ended = true;
                timers.forEach(clearTimeout);
                cancelAnimationFrame(raf);
                el.remove();
                resolve();
            };
            const out = delay => timers.push(setTimeout(() => {
                el.classList.add('is-out');
                timers.push(setTimeout(finish, 380));
            }, delay));
            timers.push(setTimeout(peak, charge));
            out(charge + hold);
            el.addEventListener('click', () => {
                timers.forEach(clearTimeout);
                timers.length = 0;
                peak();
                out(250);
            });
        });
    }

    window.Codex = {
        RARITIES, RARITY_ORDER, WORLD_TYPES, STATS, RANKS, CARD_BACKS,
        reducedMotion,
        escapeHtml, rarity, hexToRgba, slugify, paragraphs,
        emptyWorld, normalizeWorld, loadJSON, loadWorld,
        typeOf, findEntity, characterLinks, charactersLinkedTo,
        entityUrl, characterUrl,
        renderNav, rarityFx, transformFx,
        powerOf, rankOf, mainAbility, thumbFor
    };
})();
