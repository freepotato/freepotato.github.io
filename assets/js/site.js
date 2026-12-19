(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const body = document.body;
  const homeURL = body.dataset.index ? body.dataset.index.replace(/index\.json.*$/, '') : '/';

  const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const escapeRegExp = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const highlight = (text, tokens) => {
    let out = escapeHTML(text);
    tokens.forEach((token) => {
      if (!token) return;
      out = out.replace(new RegExp(escapeRegExp(escapeHTML(token)), 'gi'), (match) => `<mark>${match}</mark>`);
    });
    return out;
  };

  /* ---------- 外观 ---------- */

  const themeLabel = $('[data-theme-label]');
  const themeMeta = $('meta[name="theme-color"]');

  const applyTheme = (theme) => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('freepotato-theme', theme); } catch (error) {}
    if (themeLabel) themeLabel.textContent = theme === 'dark' ? '切换到亮色' : '切换到暗色';
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#121311' : '#faf9f6');
  };

  applyTheme(document.documentElement.dataset.theme || 'light');

  $$('[data-theme-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  });

  /* ---------- 顶栏 ---------- */

  const topbar = $('#topbar');
  const onScroll = () => {
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 24);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- 浮层 ---------- */

  const layers = {
    menu: $('#menu-layer'),
    about: $('#about-layer'),
    density: $('#density-layer')
  };

  const setLayer = (name, open) => {
    Object.entries(layers).forEach(([key, layer]) => {
      if (!layer) return;
      layer.hidden = !(open && key === name);
    });
    body.classList.toggle('overlay-open', open);
    const menuButton = $('[data-menu-open]');
    if (menuButton) menuButton.setAttribute('aria-expanded', String(open && name === 'menu'));
    if (open) {
      const target = layers[name];
      const focusable = target && $('button, a[href]', target);
      if (focusable) requestAnimationFrame(() => focusable.focus());
    } else if (name === 'menu') {
      const trigger = $('[data-menu-open]');
      if (trigger) trigger.focus();
    }
  };

  $$('[data-menu-open]').forEach((button) => {
    button.addEventListener('click', () => setLayer('menu', true));
  });
  $$('[data-menu-close]').forEach((button) => {
    button.addEventListener('click', () => setLayer('menu', false));
  });
  $$('[data-about-open]').forEach((button) => {
    button.addEventListener('click', () => {
      setLayer('menu', false);
      setLayer('about', true);
    });
  });
  $$('[data-about-close]').forEach((button) => {
    button.addEventListener('click', () => setLayer('about', false));
  });
  $$('[data-density-open]').forEach((button) => {
    button.addEventListener('click', () => setLayer('density', true));
  });
  $$('[data-density-close]').forEach((button) => {
    button.addEventListener('click', () => setLayer('density', false));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (layers.density && !layers.density.hidden) setLayer('density', false);
    else if (layers.about && !layers.about.hidden) setLayer('about', false);
    else if (layers.menu && !layers.menu.hidden) setLayer('menu', false);
  });

  /* ---------- 回到顶部 ---------- */

  const toTop = $('#to-top');
  const searchZone = $('.search-zone');

  function updateToTop() {
    if (!toTop) return;
    const show = searchZone
      ? (searchZone.getBoundingClientRect().bottom < 8 && window.scrollY > 240)
      : window.scrollY > 520;
    toTop.hidden = !show;
  }

  if (toTop) {
    window.addEventListener('scroll', updateToTop, { passive: true });
    updateToTop();
    toTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 最近记录：渐进加载 ---------- */

  const feed = $('#recent-feed');
  const sentinel = $('#recent-sentinel');
  const feedEnd = $('#feed-end');

  if (feed) {
    const rows = $$('.row', feed);
    const batch = 8;
    let shown = Math.min(batch, rows.length);

    const refreshGroups = () => {
      $$('.month-group', feed).forEach((group) => {
        const visible = $$('.row:not([hidden])', group).length;
        group.hidden = visible === 0;
      });
      if (feedEnd) feedEnd.hidden = shown < rows.length;
    };

    rows.forEach((row, index) => { row.hidden = index >= shown; });
    refreshGroups();

    const showMore = () => {
      const next = Math.min(shown + batch, rows.length);
      for (let i = shown; i < next; i += 1) rows[i].hidden = false;
      shown = next;
      refreshGroups();
      if (shown >= rows.length && sentinel) sentinel.hidden = true;
    };

    if (sentinel && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) showMore();
      }, { rootMargin: '0px' });
      observer.observe(sentinel);
    }
  }

  /* ---------- 站内搜索 ---------- */

  const form = $('[data-inline-search]');
  const input = $('#inline-search-input');
  const resultsBox = $('#inline-search-results');
  const historyBox = $('#inline-search-history');
  const recentSection = $('#recent-section');
  const HISTORY_KEY = 'freepotato-search-history';
  const state = { index: null, results: [], active: -1, composing: false, timer: 0 };

  const getHistory = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string').slice(0, 5) : [];
    } catch (error) { return []; }
  };

  const saveHistory = (items) => {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 5))); } catch (error) {}
  };

  const remember = (query) => {
    const value = query.trim();
    if (!value) return;
    saveHistory([value, ...getHistory().filter((item) => item !== value)]);
  };

  const renderHistory = () => {
    if (!historyBox) return;
    const items = getHistory();
    if (!items.length || (input && input.value.trim())) {
      historyBox.hidden = true;
      return;
    }
    historyBox.innerHTML = `
      <div class="history-head"><span>历史搜索</span><button type="button" data-clear-history>清空</button></div>
      ${items.map((item) => `
        <div class="history-item">
          <button class="history-value" type="button" data-history-value="${escapeHTML(item)}">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="5.6" stroke="currentColor" stroke-width="1.2"/>
              <path d="M8 4.8V8l2.2 1.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
            </svg>
            <span>${escapeHTML(item)}</span>
          </button>
          <button class="history-delete" type="button" data-history-delete="${escapeHTML(item)}" aria-label="删除这条搜索记录">×</button>
        </div>`).join('')}`;
    historyBox.hidden = false;
  };

  const loadIndex = () => {
    if (!state.index) {
      const url = body.dataset.index || '/index.json';
      state.index = fetch(url, { cache: 'no-cache' }).then((response) => {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      });
    }
    return state.index;
  };

  const scorePost = (post, tokens, mustTag) => {
    const title = (post.title || '').toLowerCase();
    const domain = (post.domain || '').toLowerCase();
    const summary = (post.summary || '').toLowerCase();
    const text = (post.text || '').toLowerCase();
    const tags = (post.tags || []).map((tag) => tag.toLowerCase());
    let score = 0;

    if (mustTag && !tags.some((tag) => tag === mustTag)) return -1;

    const allHit = tokens.every((token) => {
      let hit = false;
      if (title.includes(token)) {
        score += title === token ? 24 : (title.startsWith(token) ? 18 : 12);
        hit = true;
      }
      if (tags.some((tag) => tag === token)) { score += 14; hit = true; }
      else if (tags.some((tag) => tag.includes(token))) { score += 8; hit = true; }
      if (domain.includes(token)) { score += 5; hit = true; }
      if (summary.includes(token)) { score += 3; hit = true; }
      if (text.includes(token)) { score += 1; hit = true; }
      return hit;
    });

    return allHit ? score : -1;
  };

  const snippetFor = (post, tokens) => {
    const text = String(post.summary || post.text || '').replace(/\s+/g, ' ').trim();
    if (!text) return '';
    const lower = text.toLowerCase();
    const token = tokens.find((item) => lower.includes(item));
    if (!token) return text.slice(0, 96) + (text.length > 96 ? '…' : '');
    const at = lower.indexOf(token);
    const start = Math.max(0, at - 32);
    return (start > 0 ? '…' : '') + text.slice(start, start + 104) + (text.length > start + 104 ? '…' : '');
  };

  const setSearchActive = (index) => {
    if (!resultsBox) return;
    const links = $$('.result-row', resultsBox);
    if (!links.length) return;
    state.active = Math.max(0, Math.min(index, links.length - 1));
    links.forEach((link, i) => link.classList.toggle('is-active', i === state.active));
    links[state.active].scrollIntoView({ block: 'nearest' });
  };

  const setRecentVisible = (visible) => {
    if (recentSection) recentSection.hidden = !visible;
  };

  const renderResults = () => {
    if (!resultsBox || !input) return;
    const query = input.value.trim();
    if (!query) {
      resultsBox.hidden = true;
      resultsBox.innerHTML = '';
      setRecentVisible(true);
      renderHistory();
      return;
    }
    setRecentVisible(false);
    if (historyBox) historyBox.hidden = true;
    resultsBox.hidden = false;
    resultsBox.innerHTML = '<p class="results-status">正在查找…</p>';

    const tokens = query.replace(/#/g, ' ').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const mustTag = query.startsWith('#') && tokens.length ? tokens[0] : null;

    loadIndex().then((data) => {
      const hits = [];
      data.posts.forEach((post) => {
        const score = scorePost(post, tokens, mustTag);
        if (score >= 0) hits.push({ post, score });
      });
      hits.sort((a, b) => (b.score - a.score) || String(b.post.date).localeCompare(String(a.post.date)));
      const posts = hits.slice(0, 30).map((hit) => hit.post);
      state.results = posts;
      state.active = -1;

      if (!posts.length) {
        resultsBox.innerHTML = `<p class="results-status">没有找到“${escapeHTML(query)}”。试试更短的关键词，或输入 #标签。</p>`;
        return;
      }

      resultsBox.innerHTML = `
        <div class="results-head"><span>“${escapeHTML(query)}”</span><em>${hits.length} 条</em></div>
        ${posts.map((post, index) => {
          const meta = [post.sectionTitle];
          if (post.section === 'knowledge' && post.domain) meta.push(post.domain);
          meta.push(post.dateLabel || post.date);
          return `<a class="result-row" href="${post.url}" data-result-index="${index}">
            <span class="result-title">${highlight(post.title, tokens)}</span>
            <span class="result-meta">${escapeHTML(meta.join(' · '))}</span>
            <span class="result-snippet">${highlight(snippetFor(post, tokens), tokens)}</span>
          </a>`;
        }).join('')}`;
    }).catch(() => {
      resultsBox.innerHTML = '<p class="results-status">索引读取失败，请通过本地服务器打开站点。</p>';
    });
  };

  if (form && input && resultsBox) {
    input.addEventListener('compositionstart', () => { state.composing = true; });
    input.addEventListener('compositionend', () => {
      state.composing = false;
      renderResults();
    });
    input.addEventListener('input', () => {
      if (state.composing) return;
      const query = input.value.trim();
      state.results = [];
      state.active = -1;
      if (!query) {
        renderResults();
        return;
      }
      setRecentVisible(false);
      if (historyBox) historyBox.hidden = true;
      resultsBox.hidden = false;
      resultsBox.innerHTML = '<p class="results-status">按回车搜索</p>';
    });
    input.addEventListener('focus', renderHistory);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' && !resultsBox.hidden) {
        event.preventDefault();
        setSearchActive(state.active + 1);
      } else if (event.key === 'ArrowUp' && !resultsBox.hidden) {
        event.preventDefault();
        setSearchActive(state.active - 1);
      } else if (event.key === 'Enter') {
        if (event.isComposing) return;
        const query = input.value.trim();
        if (!query) return;
        event.preventDefault();
        if (!resultsBox.hidden && state.active >= 0 && state.results.length) {
          const active = $$('.result-row', resultsBox)[state.active];
          if (active) {
            remember(query);
            window.location.href = active.getAttribute('href');
            return;
          }
        }
        remember(query);
        renderResults();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        input.value = '';
        renderResults();
        input.blur();
      }
    });
    form.addEventListener('submit', (event) => event.preventDefault());

    document.addEventListener('pointerdown', (event) => {
      if (!event.target.closest('.search-zone')) {
        if (historyBox) historyBox.hidden = true;
      }
    });

    if (historyBox) {
      historyBox.addEventListener('click', (event) => {
        const remove = event.target.closest('[data-history-delete]');
        if (remove) {
          const value = remove.dataset.historyDelete;
          saveHistory(getHistory().filter((item) => item !== value));
          renderHistory();
          return;
        }
        if (event.target.closest('[data-clear-history]')) {
          saveHistory([]);
          renderHistory();
          return;
        }
        const value = event.target.closest('[data-history-value]');
        if (value) {
          input.value = value.dataset.historyValue;
          renderResults();
          input.focus();
        }
      });
    }

    resultsBox.addEventListener('click', (event) => {
      const result = event.target.closest('.result-row');
      if (result) remember(input.value);
    });

    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) {
      input.value = initial;
      renderResults();
    }
  }

  document.addEventListener('click', (event) => {
    const tag = event.target.closest('[data-search-tag]');
    if (!tag) return;
    event.preventDefault();
    const query = '#' + tag.dataset.searchTag;
    if (input) {
      input.value = query;
      input.focus();
      renderResults();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.location.href = homeURL + '?q=' + encodeURIComponent(query);
    }
  });

  document.addEventListener('keydown', (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (input) {
        input.focus();
        input.select();
      } else {
        window.location.href = homeURL + '#main';
      }
      return;
    }
    if (event.key === '/' && !typing) {
      if (input) {
        event.preventDefault();
        input.focus();
      }
    }
  });

  /* ---------- 标题里的土豆：坐在两个 t 的尖顶上 ---------- */
  (() => {
    const tail = document.querySelector('.hero-word-tail');
    if (!tail) return;
    const holes = Array.from(tail.querySelectorAll('.potato-hole'));
    if (holes.length < 2) return;

    const place = () => {
      const textHost = tail.querySelector('.hero-tail-text') || tail;
      const node = Array.from(textHost.childNodes)
        .find((item) => item.nodeType === 3 && item.textContent.indexOf('t') !== -1);
      if (!node) return;
      const text = node.textContent;
      const indices = [];
      for (let i = 0; i < text.length; i += 1) {
        if (text[i] === 't') indices.push(i);
      }
      if (indices.length < 2) return;

      const style = getComputedStyle(textHost);
      const fontSize = parseFloat(style.fontSize);
      if (!fontSize) return;
      const font = `${style.fontStyle} ${style.fontWeight} ${fontSize}px ${style.fontFamily}`;

      // 用等宽零高探针取页面基线
      const probe = document.createElement('span');
      probe.style.cssText = 'display:inline-block;width:0;height:0;';
      node.parentNode.insertBefore(probe, node.nextSibling);
      const baselinePage = probe.getBoundingClientRect().bottom;
      probe.remove();

      // 在 canvas 上以相同字体画出同一条文字，量出每个 t 的字形顶端
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.font = font;
      const metrics = ctx.measureText('t');
      const ascent = metrics.fontBoundingBoxAscent || fontSize * 0.8;
      const descent = metrics.fontBoundingBoxDescent || fontSize * 0.25;
      const textWidth = ctx.measureText(text).width;
      const pad = Math.ceil(fontSize);
      canvas.width = Math.ceil(textWidth + pad * 2);
      canvas.height = Math.ceil(ascent + descent + pad * 2);
      ctx.font = font;
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#000';
      const originX = pad;
      const originY = pad + ascent;
      ctx.fillText(text, originX, originY);

      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const alphaAt = (x, y) => pixels[(y * canvas.width + x) * 4 + 3];
      const prefix = (idx) => ctx.measureText(text.slice(0, idx)).width;

      const box = tail.getBoundingClientRect();
      const range = document.createRange();

      indices.slice(0, 2).forEach((index, order) => {
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.width) return;

        const x0 = Math.max(0, Math.floor(originX + prefix(index) - 2));
        const x1 = Math.min(canvas.width, Math.ceil(originX + prefix(index + 1) + 2));

        let minX = canvas.width;
        let maxX = -1;
        let minY = canvas.height;
        for (let y = 0; y < canvas.height; y += 1) {
          for (let x = x0; x < x1; x += 1) {
            if (alphaAt(x, y) > 24) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
            }
          }
        }
        if (maxX < 0) return;

        // 取字形最上面几行像素的平均横坐标，作为 t 的尖端
        let tipSum = 0;
        let tipCount = 0;
        for (let y = minY; y <= minY + 3 && y < canvas.height; y += 1) {
          for (let x = x0; x < x1; x += 1) {
            if (alphaAt(x, y) > 24) {
              tipSum += x;
              tipCount += 1;
            }
          }
        }

        const offsetX = rect.left - (originX + prefix(index));
        const offsetY = baselinePage - originY;
        const tipX = (tipCount ? tipSum / tipCount : (minX + maxX) / 2) + offsetX;
        const tipY = minY + offsetY;

        const width = fontSize * 0.3;
        const height = width * 0.8;
        const hole = holes[order];
        hole.style.width = width + 'px';
        hole.style.height = height + 'px';
        hole.style.left = (tipX - width / 2 - box.left) + 'px';
        hole.style.top = (tipY - height + 6 - box.top) + 'px';
        hole.classList.add('is-placed');
      });
    };

    place();
    window.addEventListener('resize', place);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(place).catch(() => {});
    }
  })();

  /* ---------- 冬季特效（默认关闭） ---------- */
  const winterRoot = document.documentElement;
  const winterToggle = $('[data-winter-toggle]');
  const winterLabel = $('[data-winter-label]');
  const winterState = $('[data-winter-state]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const snow = { canvas: null, ctx: null, flakes: [], raf: 0, width: 0, height: 0 };

  const resizeSnow = () => {
    const canvas = snow.canvas;
    if (!canvas || !snow.ctx) return;
    snow.width = window.innerWidth;
    snow.height = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = snow.width * dpr;
    canvas.height = snow.height * dpr;
    canvas.style.width = snow.width + 'px';
    canvas.style.height = snow.height + 'px';
    snow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const seedSnow = () => {
    const count = Math.max(36, Math.min(110, Math.round(snow.width / 16)));
    snow.flakes = Array.from({ length: count }, () => ({
      x: Math.random() * snow.width,
      y: Math.random() * snow.height,
      r: 1 + Math.random() * 1.5,
      speed: 0.35 + Math.random() * 1.15,
      drift: 0.15 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      wobble: 0.008 + Math.random() * 0.016
    }));
  };

  const drawSnow = () => {
    const ctx = snow.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, snow.width, snow.height);
    ctx.fillStyle = winterRoot.dataset.theme === 'dark'
      ? 'rgba(240, 245, 252, 0.9)'
      : 'rgba(140, 154, 170, 0.62)';
    snow.flakes.forEach((flake) => {
      flake.y += flake.speed;
      flake.phase += flake.wobble;
      flake.x += Math.sin(flake.phase) * flake.drift;
      if (flake.y > snow.height + flake.r * 2) {
        flake.y = -flake.r * 2;
        flake.x = Math.random() * snow.width;
      }
      if (flake.x < -flake.r * 2) flake.x = snow.width + flake.r;
      if (flake.x > snow.width + flake.r * 2) flake.x = -flake.r;
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    });
    snow.raf = requestAnimationFrame(drawSnow);
  };

  const startSnow = () => {
    if (snow.canvas) return;
    const canvas = document.createElement('canvas');
    canvas.id = 'snow-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    snow.canvas = canvas;
    snow.ctx = canvas.getContext('2d');
    resizeSnow();
    seedSnow();
    snow.raf = requestAnimationFrame(drawSnow);
  };

  const stopSnow = () => {
    if (!snow.canvas) return;
    cancelAnimationFrame(snow.raf);
    snow.canvas.remove();
    snow.canvas = null;
    snow.ctx = null;
    snow.flakes = [];
    snow.raf = 0;
  };

  const syncWinter = () => {
    const on = winterRoot.dataset.winter === 'on';
    if (winterToggle) {
      winterToggle.setAttribute('aria-pressed', String(on));
      if (winterLabel) winterLabel.textContent = on ? '关闭冬季特效' : '开启冬季特效';
      if (winterState) winterState.textContent = on ? '开启' : '关闭';
    }
    if (on && !reduceMotion.matches) startSnow();
    else stopSnow();
  };

  if (winterToggle) {
    winterToggle.addEventListener('click', () => {
      const on = winterRoot.dataset.winter !== 'on';
      winterRoot.dataset.winter = on ? 'on' : 'off';
      try { localStorage.setItem('freepotato-winter', on ? 'on' : 'off'); } catch (error) {}
      syncWinter();
    });
  }

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener('change', syncWinter);
  }

  window.addEventListener('resize', () => {
    if (!snow.canvas) return;
    resizeSnow();
    seedSnow();
  });

  syncWinter();
})();
