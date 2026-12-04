/* ==========================================================
   🖼️ Galeria de fotos e 🎵 tema musical das fichas do mundo
   (lugares, itens, facções e criaturas). Mesmo visual da ficha
   de personagem: usa as classes de codex.css.
   Precisa de shared.js antes.
   ========================================================== */
(function () {
    const { escapeHtml } = Codex;
    const lightSrc = src => Codex.thumbFor(src) || src;
    const smooth = () => (Codex.reducedMotion.matches ? 'auto' : 'smooth');

    // Aceita: youtube.com/watch?v=ID, youtu.be/ID, /shorts/ID, /embed/ID, music.youtube.com ou só o ID
    function parseYouTube(link) {
        if (!link) return null;
        const text = String(link).trim();
        if (/^[\w-]{11}$/.test(text)) return { id: text, start: 0 };
        let url;
        try { url = new URL(text.startsWith('http') ? text : 'https://' + text); } catch { return null; }
        const host = url.hostname.replace(/^(www|m|music)\./, '');
        let id = null;
        if (host === 'youtu.be') id = url.pathname.slice(1, 12);
        else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
            id = url.searchParams.get('v') || (url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/) || [])[1];
        }
        if (!id || !/^[\w-]{11}$/.test(id)) return null;
        const t = url.searchParams.get('t') || url.searchParams.get('start') || '';
        const m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
        const start = m ? (Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)) : 0;
        return { id, start };
    }

    // Fotos da ficha: a imagem principal primeiro, depois a galeria (sem repetir)
    function galleryItems(entity) {
        const items = [];
        const seen = new Set();
        const add = (src, caption) => {
            if (!src || seen.has(src)) return;
            seen.add(src);
            items.push({ src, caption: (caption || '').trim() });
        };
        add(entity.image, '');
        (Array.isArray(entity.gallery) ? entity.gallery : []).forEach(item => {
            if (typeof item === 'string') add(item, '');
            else if (item && item.src) add(item.src, item.caption);
        });
        return items;
    }

    // ---------- foto ampliada (uma só para a página) ----------
    const lightbox = {
        el: null, zoom: null, items: [], index: 0, name: '', onClose: null, returnFocus: null,
        build() {
            if (this.el) return;
            const el = document.createElement('div');
            el.className = 'lightbox';
            el.setAttribute('role', 'dialog');
            el.setAttribute('aria-modal', 'true');
            el.setAttribute('aria-label', 'Foto ampliada');
            el.hidden = true;
            el.innerHTML = `
                <button type="button" class="lightbox-close" aria-label="Fechar foto">×</button>
                <button type="button" class="lightbox-nav prev" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
                <figure class="lightbox-figure"><img alt=""><figcaption class="lightbox-caption"></figcaption></figure>
                <button type="button" class="lightbox-nav next" aria-label="Próxima foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
            document.body.appendChild(el);
            el.querySelector('.lightbox-close').addEventListener('click', () => this.close());
            el.querySelector('.lightbox-nav.prev').addEventListener('click', () => this.step(-1));
            el.querySelector('.lightbox-nav.next').addEventListener('click', () => this.step(1));
            el.addEventListener('click', e => { if (e.target === el || e.target.classList.contains('lightbox-figure')) this.close(); });
            // Pinça / toque duplo = zoom; arrastar = mover ou trocar de foto; um toque esconde os botões
            this.zoom = Codex.photoZoom(el, delta => this.step(delta));
            // Captura: com a foto aberta, o teclado controla só ela
            document.addEventListener('keydown', e => {
                if (this.el.hidden) return;
                if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); this.step(1); }
                else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); this.step(-1); }
                else if (e.key === 'Tab') {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    const list = [...this.el.querySelectorAll('button')].filter(b => !b.hidden);
                    const i = list.indexOf(document.activeElement);
                    list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
                }
            }, true);
            this.el = el;
        },
        open(items, index, name, onClose) {
            this.build();
            Object.assign(this, { items, index, name, onClose, returnFocus: document.activeElement });
            this.el.hidden = false;
            this.show();
            this.zoom.reset(true);
            this.el.querySelector('.lightbox-close').focus();
        },
        show() {
            const item = this.items[this.index];
            const img = this.el.querySelector('img');
            this.zoom.reset();
            img.src = item.src;
            img.alt = item.caption || `${this.name} — foto ${this.index + 1}`;
            this.el.querySelector('.lightbox-caption').textContent =
                (item.caption ? item.caption + ' · ' : '') + (this.items.length > 1 ? `${this.index + 1} / ${this.items.length}` : '');
            this.el.querySelector('.lightbox-nav.prev').hidden = this.items.length < 2;
            this.el.querySelector('.lightbox-nav.next').hidden = this.items.length < 2;
        },
        step(delta) {
            if (this.items.length < 2) return;
            this.index = (this.index + delta + this.items.length) % this.items.length;
            this.show();
        },
        close() {
            this.el.hidden = true;
            if (this.onClose) this.onClose(this.index);
            if (this.returnFocus && document.contains(this.returnFocus)) this.returnFocus.focus({ preventScroll: true });
        },
        isOpen() { return Boolean(this.el && !this.el.hidden); }
    };

    // ---------- galeria ----------
    function createGallery(section, getName) {
        const st = { items: [], index: 0, timer: null };
        section.classList.add('gallery');
        section.setAttribute('aria-label', 'Galeria de fotos');
        section.innerHTML = `
            <div class="gallery-stage">
                <div class="gallery-track" tabindex="0" aria-label="Fotos. Use as setas para trocar."></div>
                <button type="button" class="gallery-nav prev" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
                <button type="button" class="gallery-nav next" aria-label="Próxima foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
                <span class="gallery-count" aria-live="polite"></span>
            </div>
            <p class="gallery-caption"></p>
            <div class="gallery-thumbs"></div>`;
        const q = s => section.querySelector(s);
        const track = q('.gallery-track'), prev = q('.gallery-nav.prev'), next = q('.gallery-nav.next');
        const count = q('.gallery-count'), caption = q('.gallery-caption'), thumbs = q('.gallery-thumbs');

        // A foto grande só carrega quando está na tela ou é vizinha
        function loadNearby() {
            track.querySelectorAll('img[data-src]').forEach((img, i) => {
                if (Math.abs(i - st.index) <= 1 && !img.getAttribute('src')) img.src = img.dataset.src;
            });
        }
        // A galeria toma o formato da foto atual (vertical ou horizontal), sem faixas dos lados
        function fit() {
            const img = track.querySelectorAll('.gallery-slide img')[st.index];
            if (!img || !img.naturalWidth || !track.clientWidth) return;
            const ratio = img.naturalWidth / img.naturalHeight;
            const max = window.innerWidth <= 560 ? window.innerHeight * 0.7 : Math.min(window.innerHeight * 0.72, 640);
            track.style.height = `${Math.round(Math.max(200, Math.min(track.clientWidth / ratio, max)))}px`;
            track.classList.add('is-fitted');
        }
        function ui() {
            loadNearby();
            fit();
            count.textContent = `${st.index + 1} / ${st.items.length}`;
            caption.textContent = st.items[st.index] ? st.items[st.index].caption : '';
            prev.disabled = st.index === 0;
            next.disabled = st.index === st.items.length - 1;
            thumbs.querySelectorAll('.gallery-thumb').forEach((t, i) => {
                t.classList.toggle('is-active', i === st.index);
                if (i === st.index) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
            });
            const active = thumbs.querySelector('.is-active');
            if (active) thumbs.scrollTo({ left: active.offsetLeft - thumbs.clientWidth / 2 + active.clientWidth / 2, behavior: smooth() });
        }
        function go(i) {
            st.index = Math.max(0, Math.min(st.items.length - 1, i));
            track.scrollTo({ left: st.index * track.clientWidth, behavior: smooth() });
            ui();
        }
        function draw() {
            const items = st.items;
            const name = getName();
            section.hidden = items.length === 0;
            if (!items.length) { track.innerHTML = ''; thumbs.innerHTML = ''; return; }
            track.innerHTML = items.map((it, i) => `
                <figure class="gallery-slide" style="--img: url('${escapeHtml(lightSrc(it.src))}')">
                    <button type="button" class="gallery-open" data-index="${i}" aria-label="Ampliar foto ${i + 1} de ${items.length}">
                        <img data-src="${escapeHtml(it.src)}" data-i="${i}" alt="${escapeHtml(it.caption || `${name} — foto ${i + 1}`)}" decoding="async">
                    </button>
                </figure>`).join('');
            // Foto que não carrega sai da galeria
            track.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
                const failed = st.items[Number(img.dataset.i)];
                st.items = st.items.filter(x => x !== failed);
                st.index = 0;
                draw();
            }, { once: true }));
            track.querySelectorAll('img').forEach(img => img.addEventListener('load', () => {
                img.closest('.gallery-slide').classList.add('is-ready');
                fit();
            }));
            track.scrollLeft = 0;
            track.classList.remove('is-fitted');
            track.style.removeProperty('height');
            const many = items.length > 1;
            prev.hidden = next.hidden = count.hidden = thumbs.hidden = !many;
            thumbs.innerHTML = many ? items.map((it, i) => `
                <button type="button" class="gallery-thumb" data-index="${i}" aria-label="Ver foto ${i + 1} de ${items.length}">
                    <img src="${escapeHtml(lightSrc(it.src))}" data-full="${escapeHtml(it.src)}" alt="" loading="lazy" decoding="async">
                </button>`).join('') : '';
            thumbs.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
                if (img.getAttribute('src') !== img.dataset.full) img.src = img.dataset.full;
            }));
            ui();
        }

        prev.addEventListener('click', () => go(st.index - 1));
        next.addEventListener('click', () => go(st.index + 1));
        thumbs.addEventListener('click', e => {
            const t = e.target.closest('.gallery-thumb');
            if (t) go(Number(t.dataset.index));
        });
        track.addEventListener('click', e => {
            const open = e.target.closest('.gallery-open');
            if (open) lightbox.open(st.items, Number(open.dataset.index), getName(), i => go(i));
        });
        track.addEventListener('scroll', () => {
            clearTimeout(st.timer);
            st.timer = setTimeout(() => {
                const w = Math.max(1, track.clientWidth);
                const i = Math.round(track.scrollLeft / w);
                if (Math.abs(track.scrollLeft - i * w) > 4) return;
                if (i !== st.index) { st.index = Math.max(0, Math.min(st.items.length - 1, i)); ui(); }
            }, 80);
        });
        track.addEventListener('keydown', e => {
            if (e.key === 'ArrowRight') { e.preventDefault(); go(st.index + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(st.index - 1); }
        });
        window.addEventListener('resize', () => { if (!section.hidden) { fit(); track.scrollLeft = st.index * track.clientWidth; } });

        return { render(items) { st.items = items; st.index = 0; draw(); } };
    }

    // ---------- tema musical (YouTube) ----------
    const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
    const PAUSE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
    const SOUND_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>';
    const MUTED_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/></svg>';

    let apiPromise = null;
    function loadYouTubeApi() {
        if (window.YT && window.YT.Player) return Promise.resolve();
        if (!apiPromise) {
            apiPromise = new Promise((resolve, reject) => {
                const previous = window.onYouTubeIframeAPIReady;
                window.onYouTubeIframeAPIReady = () => { if (previous) previous(); resolve(); };
                const script = document.createElement('script');
                script.src = 'https://www.youtube.com/iframe_api';
                script.async = true;
                script.onerror = () => { apiPromise = null; reject(new Error('api')); };
                document.head.appendChild(script);
                setTimeout(() => reject(new Error('timeout')), 15000);
            });
        }
        return apiPromise;
    }

    function fmtTime(seconds) {
        const s = Math.max(0, Math.floor(seconds || 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }

    function themeErrorMessage(code) {
        if (code === 101 || code === 150) return 'O YouTube não deixou tocar este vídeo aqui.';
        if (code === 100) return 'Esse vídeo não existe mais ou é privado.';
        if (code === 2) return 'O link da música está incorreto.';
        return 'Não foi possível tocar a música agora.';
    }

    // isActive(): diz se a ficha ainda está aberta (para não tocar depois de fechar)
    function createThemePlayer(box, isActive) {
        const videoId = 'themeVideo-' + Math.random().toString(36).slice(2, 8);
        box.classList.add('theme-player');
        box.setAttribute('aria-label', 'Tema musical');
        box.hidden = true;
        box.innerHTML = `
            <div class="theme-video"><div id="${videoId}"></div></div>
            <div class="theme-info">
                <div class="theme-top">
                    <div class="theme-disc" aria-hidden="true"><span class="theme-disc-label"></span></div>
                    <div class="theme-text">
                        <p class="theme-eyebrow">🎵 Tema musical</p>
                        <p class="theme-title"></p>
                        <p class="theme-artist"></p>
                    </div>
                    <div class="theme-waves" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
                </div>
                <div class="theme-controls">
                    <button type="button" class="theme-btn theme-play" aria-label="Tocar tema">${PLAY_SVG}</button>
                    <input type="range" class="theme-progress" min="0" max="100" step="1" value="0" aria-label="Posição da música" disabled>
                    <span class="theme-time"><span class="t-el">0:00</span> / <span class="t-du">0:00</span></span>
                    <button type="button" class="theme-btn theme-mute" aria-label="Silenciar" aria-pressed="false">${SOUND_SVG}</button>
                </div>
                <p class="theme-status" role="status" aria-live="polite"></p>
            </div>`;
        const q = s => box.querySelector(s);
        const t = { player: null, ready: false, videoId: null, pendingStart: 0, playing: false, timer: null, check: null, seeking: false, token: 0 };
        const status = html => { q('.theme-status').innerHTML = html || ''; };

        function setPlaying(playing) {
            t.playing = playing;
            q('.theme-play').innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
            q('.theme-play').setAttribute('aria-label', playing ? 'Pausar tema' : 'Tocar tema');
            box.classList.toggle('is-playing', playing);
            clearInterval(t.timer);
            if (playing) { clearTimeout(t.check); status(''); t.timer = setInterval(progress, 500); }
            progress();
        }
        function progress() {
            const p = t.player;
            if (!p || !t.ready || typeof p.getCurrentTime !== 'function') return;
            const duration = p.getDuration() || 0;
            const current = p.getCurrentTime() || 0;
            const range = q('.theme-progress');
            range.disabled = !duration;
            if (!t.seeking && duration) {
                range.max = Math.floor(duration);
                range.value = Math.floor(current);
                range.style.setProperty('--fill', `${(current / duration) * 100}%`);
                range.setAttribute('aria-valuetext', `${fmtTime(current)} de ${fmtTime(duration)}`);
            }
            q('.t-el').textContent = fmtTime(t.seeking ? range.value : current);
            q('.t-du').textContent = fmtTime(duration);
        }
        function blocked(message, id, start) {
            box.classList.add('is-blocked');
            setPlaying(false);
            status(`${message} <a class="theme-yt-link" href="https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}" target="_blank" rel="noopener">▶ Ouvir no YouTube</a>`);
        }
        function syncMute() {
            const muted = Boolean(t.player && t.ready && t.player.isMuted && t.player.isMuted());
            const btn = q('.theme-mute');
            btn.innerHTML = muted ? MUTED_SVG : SOUND_SVG;
            btn.setAttribute('aria-pressed', String(muted));
            btn.setAttribute('aria-label', muted ? 'Ativar som' : 'Silenciar');
        }

        async function start(entity) {
            const info = entity && entity.theme ? parseYouTube(entity.theme.youtube) : null;
            const token = ++t.token;
            clearTimeout(t.check);
            box.classList.remove('is-blocked');
            if (!info) { box.hidden = true; stop(); return; }
            const begin = Number(entity.theme.start) || info.start || 0;
            box.hidden = false;
            q('.theme-title').textContent = (entity.theme.title || '').trim() || `Tema de ${entity.name}`;
            q('.theme-artist').textContent = (entity.theme.artist || '').trim();
            const label = q('.theme-disc-label');
            label.style.backgroundImage = entity.image ? `url("${lightSrc(entity.image).replace(/"/g, '%22')}")` : '';
            label.textContent = entity.image ? '' : (entity.emoji || '🎵');
            q('.t-el').textContent = '0:00';
            q('.t-du').textContent = '0:00';
            q('.theme-progress').value = 0;
            q('.theme-progress').style.setProperty('--fill', '0%');
            setPlaying(false);
            status('<span class="theme-loading">Carregando música…</span>');
            try { await loadYouTubeApi(); } catch { blocked('Não foi possível carregar o player do YouTube.', info.id, begin); return; }
            if (token !== t.token || !isActive()) return; // a ficha mudou ou fechou enquanto carregava
            t.videoId = info.id;
            t.pendingStart = begin;
            if (t.player && t.ready) {
                t.player.loadVideoById({ videoId: info.id, startSeconds: begin });
            } else if (!t.player) {
                t.player = new YT.Player(videoId, {
                    videoId: info.id,
                    playerVars: { autoplay: 1, start: begin, rel: 0, playsinline: 1, modestbranding: 1 },
                    events: {
                        onReady: e => {
                            t.ready = true;
                            if (!isActive()) { e.target.pauseVideo(); return; }
                            if (t.videoId !== info.id) e.target.loadVideoById({ videoId: t.videoId, startSeconds: t.pendingStart || 0 });
                            else e.target.playVideo();
                            syncMute();
                        },
                        onStateChange: e => {
                            if (e.data === YT.PlayerState.PLAYING) setPlaying(true);
                            if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED || e.data === YT.PlayerState.CUED) setPlaying(false);
                        },
                        onError: e => blocked(themeErrorMessage(e.data), t.videoId, 0),
                        onAutoplayBlocked: () => { setPlaying(false); status('▶ Toque no play para ouvir o tema.'); }
                    }
                });
            }
            t.check = setTimeout(() => {
                if (!t.playing && !box.hidden && !box.classList.contains('is-blocked')) status('▶ Toque no play para ouvir o tema.');
            }, 3500);
        }

        function stop() {
            t.token++;
            clearTimeout(t.check);
            clearInterval(t.timer);
            if (t.player && t.ready && typeof t.player.pauseVideo === 'function') t.player.pauseVideo();
            t.playing = false;
            box.classList.remove('is-playing');
        }

        q('.theme-play').addEventListener('click', () => {
            if (!t.player || !t.ready) return;
            if (t.playing) t.player.pauseVideo(); else { status(''); t.player.playVideo(); }
        });
        q('.theme-mute').addEventListener('click', () => {
            if (!t.player || !t.ready) return;
            if (t.player.isMuted()) t.player.unMute(); else t.player.mute();
            setTimeout(syncMute, 150);
        });
        const range = q('.theme-progress');
        range.addEventListener('input', () => {
            t.seeking = true;
            range.style.setProperty('--fill', `${(range.value / (Number(range.max) || 1)) * 100}%`);
            q('.t-el').textContent = fmtTime(range.value);
        });
        range.addEventListener('change', () => {
            if (t.player && t.ready) t.player.seekTo(Number(range.value), true);
            t.seeking = false;
        });

        return { start, stop };
    }

    Codex.Media = { parseYouTube, galleryItems, createGallery, createThemePlayer, lightboxOpen: () => lightbox.isOpen() };
})();
