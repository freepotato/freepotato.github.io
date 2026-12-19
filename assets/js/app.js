(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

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

  /* ---------- 移动端导航 ---------- */

  const sidebar = $('#sidebar');
  const scrim = $('#scrim');
  const navToggles = $$('[data-nav-toggle]');

  const setNav = (open) => {
    if (!sidebar) return;
    sidebar.classList.toggle('is-open', open);
    document.body.classList.toggle('nav-open', open);
    if (scrim) scrim.hidden = !open;
    navToggles.forEach((btn) => btn.setAttribute('aria-expanded', String(open)));
  };

  navToggles.forEach((btn) => {
    btn.addEventListener('click', () => setNav(!sidebar.classList.contains('is-open')));
  });

  if (scrim) scrim.addEventListener('click', () => setNav(false));

  $$('.sidebar a').forEach((link) => {
    link.addEventListener('click', () => setNav(false));
  });

  if (window.matchMedia) {
    const wide = window.matchMedia('(min-width: 1081px)');
    wide.addEventListener('change', (event) => {
      if (event.matches) setNav(false);
    });
  }

  /* ---------- 搜索 ---------- */

  const searchLayer = $('#search-layer');
  const searchInput = $('#search-input');
  const searchResults = $('#search-results');
  const searchState = {
    loaded: null,
    results: [],
    active: -1,
    composing: false,
    lastFocus: null
  };

  const loadIndex = () => {
    if (!searchState.loaded) {
      const url = document.body.dataset.index || '/index.json';
      searchState.loaded = fetch(url, { cache: 'no-cache' }).then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      });
    }
    return searchState.loaded;
  };

  const tagList = (post) => (post.tags || []).map((tag) => tag.toLowerCase());

  const scorePost = (post, tokens, mustTag) => {
    const title = (post.title || '').toLowerCase();
    const domain = (post.domain || '').toLowerCase();
    const summary = (post.summary || '').toLowerCase();
    const text = (post.text || '').toLowerCase();
    const tags = tagList(post);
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

  const drawSearch = (rawQuery) => {
    if (!searchResults) return;
    const query = (rawQuery || '').trim();

    if (!query) {
      if (!searchState.loaded) {
        searchResults.innerHTML = '<div class="search-empty">正在读取索引…</div>';
        loadIndex().then(() => drawSearch('')).catch(() => {
          searchResults.innerHTML = '<div class="search-empty">索引读取失败。<br>请通过本地服务器打开站点。</div>';
        });
        return;
      }
      loadIndex().then((data) => {
        const latest = data.posts.slice(0, 8);
        renderResults(latest, [], true);
      }).catch(() => {
        searchResults.innerHTML = '<div class="search-empty">索引读取失败。<br>请通过本地服务器打开站点。</div>';
      });
      return;
    }

    const tokens = query.replace(/#/g, ' ').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const mustTag = query.startsWith('#') && tokens.length ? tokens[0] : null;
    searchResults.innerHTML = '<div class="search-empty">正在查找…</div>';

    loadIndex().then((data) => {
      const hits = [];
      data.posts.forEach((post) => {
        const score = scorePost(post, tokens, mustTag);
        if (score >= 0) hits.push({ post, score });
      });
      hits.sort((a, b) => (b.score - a.score) || String(b.post.date).localeCompare(String(a.post.date)));
      renderResults(hits.slice(0, 10).map((hit) => hit.post), tokens, false);
    }).catch(() => {
      searchResults.innerHTML = '<div class="search-empty">索引读取失败。<br>请通过本地服务器打开站点。</div>';
    });
  };

  const renderResults = (posts, tokens, isEmptyQuery) => {
    if (!searchResults) return;
    searchState.results = posts;
    searchState.active = posts.length ? 0 : -1;

    if (!posts.length) {
      searchResults.innerHTML = '<div class="search-empty">没有找到匹配的笔记。<br>试试更短的关键词，或直接输入 #标签。</div>';
      return;
    }

    searchResults.innerHTML = posts.map((post, index) => {
      const meta = [post.sectionTitle];
      if (post.section === 'knowledge' && post.domain) meta.push(post.domain);
      meta.push(post.date);
      const title = isEmptyQuery ? escapeHTML(post.title) : highlight(post.title, tokens);
      return `<a class="search-result${index === 0 ? ' is-active' : ''}" href="${post.url}" role="option" data-index="${index}">
        <span class="sr-main">
          <span class="sr-title">${title}</span>
          <span class="sr-meta">${escapeHTML(meta.join(' · '))}</span>
        </span>
        <span class="sr-kind"><i class="kind-dot kind-${post.section}"></i>${post.section === 'knowledge' ? '知识' : '随笔'}</span>
      </a>`;
    }).join('');
  };

  const setSearchActive = (index) => {
    const links = $$('.search-result', searchResults);
    if (!links.length) return;
    searchState.active = Math.max(0, Math.min(index, links.length - 1));
    links.forEach((link, i) => link.classList.toggle('is-active', i === searchState.active));
    links[searchState.active].scrollIntoView({ block: 'nearest' });
  };

  const openSearch = (query = '') => {
    if (!searchLayer) return;
    searchState.lastFocus = document.activeElement;
    searchLayer.hidden = false;
    document.body.classList.add('search-open');
    if (searchInput) {
      searchInput.value = query;
      requestAnimationFrame(() => {
        searchInput.focus();
        searchInput.select();
      });
    }
    drawSearch(query);
  };

  const closeSearch = () => {
    if (!searchLayer || searchLayer.hidden) return;
    searchLayer.hidden = true;
    document.body.classList.remove('search-open');
    if (searchInput) searchInput.value = '';
    if (searchState.lastFocus instanceof HTMLElement) searchState.lastFocus.focus();
  };

  if (searchInput) {
    searchInput.addEventListener('compositionstart', () => { searchState.composing = true; });
    searchInput.addEventListener('compositionend', () => {
      searchState.composing = false;
      drawSearch(searchInput.value);
    });
    searchInput.addEventListener('input', () => {
      if (searchState.composing) return;
      drawSearch(searchInput.value);
    });
    searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSearchActive(searchState.active + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSearchActive(searchState.active - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const link = $$('.search-result', searchResults)[searchState.active];
        if (link) window.location.href = link.getAttribute('href');
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeSearch();
      }
    });
  }

  if (searchLayer) {
    searchLayer.addEventListener('click', (event) => {
      if (event.target === searchLayer) closeSearch();
    });
    searchLayer.addEventListener('mousemove', (event) => {
      const link = event.target.closest('.search-result');
      if (link) setSearchActive(Number(link.dataset.index));
    });
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-search-open]');
    if (trigger) {
      event.preventDefault();
      openSearch('');
      return;
    }
    const tag = event.target.closest('[data-search-tag]');
    if (tag) {
      event.preventDefault();
      openSearch('#' + tag.dataset.searchTag);
    }
  });

  document.addEventListener('keydown', (event) => {
    const isTyping = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (searchLayer && searchLayer.hidden) openSearch('');
      else closeSearch();
      return;
    }
    if (event.key === '/' && !isTyping && searchLayer && searchLayer.hidden) {
      event.preventDefault();
      openSearch('');
      return;
    }
    if (event.key === 'Escape') {
      if (searchLayer && !searchLayer.hidden) closeSearch();
      setNav(false);
    }
  });

  /* ---------- 知识领域筛选 ---------- */

  const domainBar = $('[data-domain-filters]');
  if (domainBar) {
    const stream = $('#knowledge-stream');
    const rows = $$('.row', stream);
    const empty = $('#stream-empty');
    const countEl = $('#result-count');

    const applyDomain = (domain, updateURL = false) => {
      let visible = 0;
      rows.forEach((row) => {
        const rowDomain = row.dataset.domain || '';
        const show = domain === 'all' || rowDomain === domain || rowDomain.startsWith(domain + '/');
        row.hidden = !show;
        if (show) visible += 1;
      });
      if (countEl) countEl.textContent = visible + ' 篇';
      if (empty) empty.hidden = visible !== 0;
      $$('.chip', domainBar).forEach((chip) => {
        chip.classList.toggle('is-active', chip.dataset.domain === domain);
      });

      if (updateURL) {
        const url = new URL(window.location.href);
        if (domain === 'all') url.searchParams.delete('domain');
        else url.searchParams.set('domain', domain);
        history.replaceState(null, '', url);
      }
    };

    const initial = new URLSearchParams(window.location.search).get('domain') || 'all';
    const hasChip = $$('.chip', domainBar).some((chip) => chip.dataset.domain === initial);
    applyDomain(hasChip ? initial : 'all');

    domainBar.addEventListener('click', (event) => {
      const chip = event.target.closest('.chip');
      if (chip) applyDomain(chip.dataset.domain, true);
    });
  }

  /* ---------- 最近页发布密度 ---------- */

  const density = $('#recent-density');
  if (density) {
    const pad = (n) => String(n).padStart(2, '0');
    const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    let dates = [];
    try {
      dates = (JSON.parse(density.dataset.dates || '[]') || [])
        .map((value) => {
          const parts = String(value).split('-').map(Number);
          return new Date(parts[0], parts[1] - 1, parts[2]);
        })
        .filter((date) => !Number.isNaN(date.getTime()));
    } catch (error) { dates = []; }
    dates.sort((a, b) => a - b);

    const ref = dates.length ? dates[dates.length - 1] : new Date();
    const end = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    const dayCounts = new Map();
    dates.forEach((date) => {
      const k = dayKey(date);
      dayCounts.set(k, (dayCounts.get(k) || 0) + 1);
    });

    const bars = $('#density-bars');
    const months = [];
    const firstMonth = new Date(end.getFullYear(), end.getMonth() - 11, 1);
    for (let i = 0; i < 12; i += 1) {
      months.push(new Date(firstMonth.getFullYear(), firstMonth.getMonth() + i, 1));
    }
    const monthCounts = months.map(() => 0);
    dayCounts.forEach((count, key) => {
      const index = months.findIndex((month) => monthKey(month) === key.slice(0, 7));
      if (index >= 0) monthCounts[index] += count;
    });
    const maxMonth = Math.max(1, ...monthCounts);

    if (bars) {
      bars.innerHTML = months.map((month, index) => {
        const count = monthCounts[index];
        const height = count ? Math.max(8, Math.round((count / maxMonth) * 100)) : 0;
        const key = monthKey(month);
        const title = `${month.getFullYear()}年${month.getMonth() + 1}月 · ${count} 篇`;
        return `<a class="density-bar" href="#m-${key}" title="${title}" aria-label="${title}">
          <span class="density-bar-track"><span class="density-bar-fill" style="--h:${height}%"></span></span>
          <span class="density-bar-label">${month.getMonth() + 1}月</span>
        </a>`;
      }).join('');
    }

    const heatmap = $('#heatmap-grid');
    if (heatmap) {
      const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 364);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const totalDays = Math.floor((end - start) / 86400000) + 1;
      const weeks = Math.ceil(totalDays / 7);
      const cells = [];
      for (let i = 0; i < weeks * 7; i += 1) {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        if (date > end) {
          cells.push('<span class="heatmap-cell is-future"></span>');
          continue;
        }
        const count = dayCounts.get(dayKey(date)) || 0;
        const level = count === 0 ? 0 : Math.min(4, count);
        const title = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 · ${count} 篇`;
        cells.push(`<span class="heatmap-cell" data-level="${level}" title="${title}"${count ? ` role="img" aria-label="${title}"` : ''}></span>`);
      }
      heatmap.innerHTML = cells.join('');

      const monthRow = $('#heatmap-months');
      if (monthRow) {
        monthRow.style.gridTemplateColumns = `repeat(${weeks}, 11px)`;
        const labels = [];
        let lastMonth = -1;
        for (let week = 0; week < weeks; week += 1) {
          const weekStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() + week * 7);
          if (weekStart.getMonth() !== lastMonth) {
            labels.push(`<span>${weekStart.getMonth() + 1}月</span>`);
            lastMonth = weekStart.getMonth();
          } else {
            labels.push('<span></span>');
          }
        }
        monthRow.innerHTML = labels.join('');
      }
    }

    const toggle = $('[data-density-toggle]');
    if (toggle) {
      const buttons = $$('button', toggle);
      const panels = $$('[data-density-panel]', density);
      const setView = (name) => {
        buttons.forEach((button) => {
          const active = button.dataset.density === name;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
        });
        panels.forEach((panel) => {
          panel.hidden = panel.dataset.densityPanel !== name;
        });
      };
      toggle.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-density]');
        if (button) setView(button.dataset.density);
      });
      setView('bars');
    }
  }

  /* ---------- 阅读进度 ---------- */

  const progress = $('#progress');
  if (progress) {
    let ticking = false;
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progress.style.transform = `scaleX(${ratio})`;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- 目录高亮 ---------- */

  const toc = $('[data-toc]');
  if (toc) {
    const headings = $$('.post-body h2, .post-body h3');
    const links = $$('a', toc);
    const map = new Map();
    links.forEach((link) => {
      const id = decodeURIComponent((link.getAttribute('href') || '').replace(/^#/, ''));
      const heading = document.getElementById(id);
      if (heading) map.set(heading, link);
    });

    let ticking = false;
    const updateActive = () => {
      let current = null;
      headings.forEach((heading) => {
        if (heading.getBoundingClientRect().top <= 140) current = heading;
      });
      links.forEach((link) => link.classList.remove('is-active'));
      if (current && map.get(current)) map.get(current).classList.add('is-active');
      ticking = false;
    };

    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateActive);
      }
    }, { passive: true });
    updateActive();
  }
})();
