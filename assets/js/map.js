(() => {
  'use strict';

  const stage = document.getElementById('map-stage');
  if (!stage) return;

  const shell = document.getElementById('map-shell');
  const svg = document.getElementById('map-svg');
  const viewport = svg.querySelector('.map-viewport');
  const linksLayer = svg.querySelector('.map-links');
  const nodesLayer = svg.querySelector('.map-nodes');
  const panel = document.getElementById('map-panel');
  const loading = document.getElementById('map-loading');
  const errorBox = document.getElementById('map-error');
  const searchInput = document.getElementById('map-search');
  const clearBtn = document.getElementById('map-clear');
  const hint = document.getElementById('map-hint');
  const modeButtons = Array.from(document.querySelectorAll('[data-map-mode]'));
  const treeToggle = document.querySelector('[data-tree-toggle]');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const compactQuery = window.matchMedia('(max-width: 720px)');
  const isCompactLayout = () => compactQuery.matches;

  const state = {
    mode: 'tree',
    posts: [],
    domains: new Map(),
    domainList: [],
    treeRoot: null,
    domainNodes: new Map(),
    postNodes: new Map(),
    nodeIndex: new Map(),
    treePositions: new Map(),
    treeEls: new Map(),
    treeTextEls: [],
    graph: null,
    graphEls: new Map(),
    graphTextEls: [],
    view: { x: 0, y: 0, k: 1 },
    viewAnim: 0,
    treeAnim: 0,
    selectedId: null,
    selectedPostUrl: null,
    query: '',
    searchBackup: null,
    userMoved: false,
    drag: null
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const truncate = (value = '', length = 22) => value.length > length ? value.slice(0, length) + '…' : value;

  const svgEl = (tag, attrs = {}) => {
    const node = document.createElementNS(SVGNS, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };

  const clearNode = (node) => {
    while (node.firstChild) node.removeChild(node.firstChild);
  };

  const hash = (value) => {
    let h = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
  };

  const treePath = (a, b) => {
    const mx = (a.x + b.x) / 2;
    return `M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`;
  };

  const clusterKey = (post) => {
    if (post.section === 'knowledge') return (post.domain || '未分类').split('/')[0];
    return post.sectionTitle || post.section;
  };

  const defaultHint = () => '';

  /* ---------- 数据 ---------- */

  const buildTree = () => {
    const root = {
      id: 'root', type: 'root', name: '知识', path: '',
      children: [], parent: null, expanded: true, count: 0
    };
    const domainNodes = new Map();
    const postNodes = new Map();
    const nodeIndex = new Map();
    const knowledge = state.posts.filter((post) => post.section === 'knowledge');

    knowledge.forEach((post) => {
      const parts = (post.domain || '未分类').split('/').filter(Boolean);
      let parent = root;

      parts.forEach((part, index) => {
        const path = parts.slice(0, index + 1).join('/');
        let node = domainNodes.get(path);
        if (!node) {
          node = {
            id: 'd:' + path, type: 'domain', name: part, path,
            children: [], parent, expanded: false, count: 0
          };
          domainNodes.set(path, node);
          parent.children.push(node);
        }
        parent = node;
      });

      const leaf = {
        id: 'p:' + post.url, type: 'post', name: post.title,
        post, children: [], parent, expanded: false, count: 1
      };
      parent.children.push(leaf);
      postNodes.set(post.url, leaf);
    });

    const defaultDepth = window.matchMedia('(max-width: 720px)').matches
      ? 0
      : (knowledge.length > 70 ? 1 : 2);

    const setDepth = (node, depth) => {
      node.depth = depth;
      if (node.type === 'root') node.expanded = true;
      else if (node.type === 'domain') node.expanded = depth <= defaultDepth;
      node.children.forEach((child) => setDepth(child, depth + 1));
    };

    const count = (node) => {
      node.count = node.type === 'post' ? 1 : node.children.reduce((sum, child) => sum + count(child), 0);
      return node.count;
    };

    setDepth(root, 0);
    count(root);

    const order = new Map(state.domainList.map((domain, index) => [domain.path, index]));
    const sortChildren = (node) => {
      if (node.type === 'post') return;
      node.children.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'domain' ? -1 : 1;
        if (a.type === 'domain') {
          return (order.get(a.path) ?? 999) - (order.get(b.path) ?? 999);
        }
        return 0;
      });
      node.children.forEach(sortChildren);
    };
    sortChildren(root);

    state.treeRoot = root;
    state.domainNodes = domainNodes;
    state.postNodes = postNodes;
    state.nodeIndex = new Map();
    state.nodeIndex.set(root.id, root);
    domainNodes.forEach((node) => state.nodeIndex.set(node.id, node));
    postNodes.forEach((node) => state.nodeIndex.set(node.id, node));
  };

  const syncTreeToggle = () => {
    if (!treeToggle) return;
    const domains = [...state.domainNodes.values()].filter((node) => node.children.length);
    const allExpanded = domains.length > 0 && domains.every((node) => node.expanded);
    treeToggle.textContent = allExpanded ? '全收拢' : '全展开';
    treeToggle.setAttribute('aria-label', allExpanded ? '收拢全部领域' : '展开全部领域');
    treeToggle.setAttribute('aria-pressed', String(allExpanded));
  };

  const buildGraph = () => {    const nodes = state.posts.map((post) => ({
      id: post.url,
      post,
      degree: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 3
    }));
    const byUrl = new Map(nodes.map((node) => [node.id, node]));
    const clusters = Array.from(new Set(nodes.map((node) => clusterKey(node.post))));
    const centers = new Map();

    clusters.forEach((key, index) => {
      const angle = (index / Math.max(1, clusters.length)) * Math.PI * 2 - Math.PI / 2;
      const radius = 225;
      centers.set(key, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius * 0.78
      });
    });

    nodes.forEach((node) => {
      const center = centers.get(clusterKey(node.post)) || { x: 0, y: 0 };
      node.x = center.x + (hash(node.id + 'x') - 0.5) * 120;
      node.y = center.y + (hash(node.id + 'y') - 0.5) * 120;
    });

    const tagMap = new Map();
    nodes.forEach((node) => {
      (node.post.tags || []).forEach((tag) => {
        if (!tagMap.has(tag)) tagMap.set(tag, []);
        tagMap.get(tag).push(node);
      });
    });

    const edgeMap = new Map();
    tagMap.forEach((list, tag) => {
      if (list.length < 2 || list.length > 14) return;
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const first = list[i];
          const second = list[j];
          const key = [first.id, second.id].sort().join('|');
          if (!edgeMap.has(key)) edgeMap.set(key, { a: first, b: second, weight: 0, tags: [] });
          const edge = edgeMap.get(key);
          edge.weight += 1;
          edge.tags.push(tag);
        }
      }
    });

    const edges = Array.from(edgeMap.values()).sort((a, b) => b.weight - a.weight);
    const degree = new Map();
    const kept = [];

    edges.forEach((edge) => {
      const da = degree.get(edge.a.id) || 0;
      const db = degree.get(edge.b.id) || 0;
      if (da >= 4 || db >= 4) return;
      kept.push(edge);
      degree.set(edge.a.id, da + 1);
      degree.set(edge.b.id, db + 1);
    });

    const adjacency = new Map(nodes.map((node) => [node.id, new Set()]));
    kept.forEach((edge) => {
      adjacency.get(edge.a.id).add(edge.b.id);
      adjacency.get(edge.b.id).add(edge.a.id);
    });

    nodes.forEach((node) => {
      node.degree = degree.get(node.id) || 0;
      node.r = 2.8 + Math.min(3.2, node.degree * 0.45);
    });

    if (nodes.length) simulate(nodes, kept);

    state.graph = { nodes, edges: kept, byUrl, adjacency };
  };

  const simulate = (nodes, edges) => {
    const cell = 80;

    for (let step = 0; step < 360; step += 1) {
      const grid = new Map();
      nodes.forEach((node) => {
        const gx = Math.floor(node.x / cell);
        const gy = Math.floor(node.y / cell);
        const key = gx + ',' + gy;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(node);
      });

      nodes.forEach((node) => {
        const gx = Math.floor(node.x / cell);
        const gy = Math.floor(node.y / cell);
        for (let ox = -1; ox <= 1; ox += 1) {
          for (let oy = -1; oy <= 1; oy += 1) {
            const bucket = grid.get((gx + ox) + ',' + (gy + oy));
            if (!bucket) continue;
            bucket.forEach((other) => {
              if (other === node) return;
              let dx = node.x - other.x;
              let dy = node.y - other.y;
              let dist2 = dx * dx + dy * dy;
              if (dist2 > cell * cell * 2.2) return;
              if (dist2 < 1) {
                dx = hash(node.id + other.id) - 0.5;
                dy = hash(other.id + node.id) - 0.5;
                dist2 = 1;
              }
              const dist = Math.sqrt(dist2);
              const force = 1400 / (dist2 + 90);
              node.vx += (dx / dist) * force;
              node.vy += (dy / dist) * force;
            });
          }
        }
      });

      edges.forEach((edge) => {
        const dx = edge.b.x - edge.a.x;
        const dy = edge.b.y - edge.a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = (dist - 108) * 0.01 * Math.min(2, edge.weight);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        edge.a.vx += fx;
        edge.a.vy += fy;
        edge.b.vx -= fx;
        edge.b.vy -= fy;
      });

      if (nodes.length <= 260) {
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i];
            const b = nodes[j];
            if (clusterKey(a.post) !== clusterKey(b.post)) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const force = (dist - 92) * 0.0006;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.vx += fx;
            a.vy += fy;
            b.vx -= fx;
            b.vy -= fy;
          }
        }
      }

      nodes.forEach((node) => {
        node.vx -= node.x * 0.0012;
        node.vy -= node.y * 0.0012;
        node.vx *= 0.86;
        node.vy *= 0.86;
        node.x += node.vx;
        node.y += node.vy;
      });
    }
  };

  /* ---------- 视图 ---------- */

  const applyView = () => {
    viewport.setAttribute('transform', `translate(${state.view.x} ${state.view.y}) scale(${state.view.k})`);
    updateTreeTextScale();
    updateGraphTextScale();
    labelTreeNodes();
  };

  const updateTreeTextScale = () => {
    const scale = state.view.k || 1;
    state.treeTextEls.forEach(({ text, count, node }) => {
      const base = node.type === 'root' ? 18.5 : (node.type === 'domain' ? 15.5 : 13.5);
      const minScreen = 9;
      const maxScreen = base * 2;
      const screen = clamp(base * scale, minScreen, maxScreen);
      text.style.fontSize = (screen / scale) + 'px';
      text.style.strokeWidth = (3 / scale) + 'px';
      text.setAttribute('x', ((node.type === 'root' ? 14 : 12) / scale));
      text.setAttribute('y', 4 / scale);
      if (count) {
        const countScreen = clamp(10.5 * scale, 9, 18);
        count.style.fontSize = (countScreen / scale) + 'px';
      }
    });
  };

  const updateGraphTextScale = () => {
    const scale = state.view.k || 1;
    state.graphTextEls.forEach(({ text, node }) => {
      const screen = clamp(12 * scale, 9, 26);
      text.style.fontSize = (screen / scale) + 'px';
      text.style.strokeWidth = (3 / scale) + 'px';
      text.setAttribute('x', (node.r + 5) / scale);
      text.setAttribute('y', 3.5 / scale);
    });
  };

  const labelTreeNodes = () => {
    state.treeTextEls.forEach(({ text }) => {
      text.style.visibility = 'visible';
    });
  };

  const animateViewTo = (target, duration = 460) => {
    cancelAnimationFrame(state.viewAnim);
    const from = { ...state.view };
    if (prefersReduced || duration <= 0) {
      state.view = { ...target };
      applyView();
      return;
    }
    const start = performance.now();
    const frame = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      state.view.x = from.x + (target.x - from.x) * ease;
      state.view.y = from.y + (target.y - from.y) * ease;
      state.view.k = from.k + (target.k - from.k) * ease;
      applyView();
      if (t < 1) state.viewAnim = requestAnimationFrame(frame);
    };
    state.viewAnim = requestAnimationFrame(frame);
  };

  const boundsOf = (nodes, labelWidth = true) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    nodes.forEach((node) => {
      const nameLength = (node.name || '').length;
      const width = labelWidth
        ? (node.type === 'post' ? Math.min(nameLength, 22) * 12 : nameLength * 14 + 30)
        : 10;
      minX = Math.min(minX, node.x - 12);
      maxX = Math.max(maxX, node.x + Math.max(120, width));
      minY = Math.min(minY, node.y - 15);
      maxY = Math.max(maxY, node.y + 15);
    });
    return { minX, maxX, minY, maxY };
  };

  const fitNodes = (nodes, { animate = true, maxZoom = 1.35, top = 130 } = {}) => {
    if (!nodes.length) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const narrow = window.innerWidth < 720;
    const topPad = narrow ? 180 : top;
    const { minX, maxX, minY, maxY } = boundsOf(nodes);
    const padding = { left: 44, right: 58, top: topPad, bottom: 70 };
    const availW = Math.max(200, width - padding.left - padding.right);
    const availH = Math.max(200, height - padding.top - padding.bottom);
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const k = clamp(Math.min(availW / spanX, availH / spanY), 0.67, maxZoom);
    const target = {
      k,
      x: padding.left + (availW - spanX * k) / 2 - minX * k,
      y: height / 2 - ((minY + maxY) / 2) * k
    };
    animateViewTo(target, animate ? 520 : 0);
  };

  const centerNode = (node, zoom = Math.max(1, state.view.k)) => {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const target = {
      k: zoom,
      x: width * 0.44 - node.x * zoom,
      y: height * 0.46 - node.y * zoom
    };
    animateViewTo(target, 420);
  };

  /* ---------- 树 ---------- */

  const layoutTree = () => {
    const ROW = 30;
    const root = state.treeRoot;

    const measure = (node) => {
      if (!node.expanded || !node.children.length) {
        node._rows = 1;
        return 1;
      }
      const rows = node.children.reduce((sum, child) => sum + measure(child), 0);
      node._rows = rows;
      return rows;
    };

    measure(root);

    const nodes = [];
    const links = [];

    const place = (node, depth, top) => {
      node.x = 34 + depth * 215;
      if (node.expanded && node.children.length) {
        let cursor = top;
        node.children.forEach((child) => {
          place(child, depth + 1, cursor);
          cursor += child._rows * ROW;
        });
        node.y = (node.children[0].y + node.children[node.children.length - 1].y) / 2;
      } else {
        node.y = top + ROW / 2;
      }
      nodes.push(node);
      if (node.parent) links.push({ source: node.parent, target: node });
    };

    place(root, 0, 0);
    return { nodes, links };
  };

  const renderTree = ({ fit = false, animate = true } = {}) => {
    cancelAnimationFrame(state.treeAnim);
    const layout = layoutTree();
    const previous = state.treePositions;
    clearNode(linksLayer);
    clearNode(nodesLayer);
    state.treeTextEls = [];
    state.graphTextEls = [];

    const newPositions = new Map();
    layout.nodes.forEach((node) => newPositions.set(node.id, { x: node.x, y: node.y }));

    const linkEls = layout.links.map((link) => {
      const path = svgEl('path');
      linksLayer.appendChild(path);
      return { path, source: link.source, target: link.target };
    });

    const nodeItems = layout.nodes.map((node) => {
      const group = svgEl('g', {
        class: `map-node tree-node is-${node.type}`,
        'data-id': node.id
      });
      const circle = svgEl('circle', {
        class: 'node-dot',
        r: node.type === 'root' ? 5.5 : (node.type === 'domain' ? 4 : 2.6)
      });
      group.appendChild(circle);

      const text = svgEl('text', { x: node.type === 'root' ? 14 : 12, y: 4 });
      text.textContent = node.type === 'post' ? truncate(node.name, 22) : node.name;
      let countEl = null;
      if (node.type !== 'post' && node.count) {
        countEl = svgEl('tspan', { class: 'node-count', dx: 4 });
        countEl.textContent = String(node.count);
        text.appendChild(countEl);
      }
      group.appendChild(text);
      state.treeTextEls.push({ text, count: countEl, node });

      const title = svgEl('title');
      title.textContent = node.type === 'post'
        ? `${node.name} · ${node.post.dateLabel}`
        : `${node.name} · ${node.count} 篇`;
      group.appendChild(title);

      const hadPrevious = previous.has(node.id);
      group.style.opacity = hadPrevious || !animate ? '1' : '0';
      if (state.selectedId === node.id) group.classList.add('is-selected');

      group.addEventListener('click', (event) => {
        event.stopPropagation();
        state.userMoved = true;
        if (node.type === 'domain') {
          selectTreeNode(node);
          node.expanded = !node.expanded;
          renderTree({ fit: false });
          if (isCompactLayout()) {
            // 手机上只用点击展开脉络，不弹卡片，避免遮住节点
            hidePanel();
            requestAnimationFrame(() => {
              if (node.expanded) fitSubtree(node, { path: false });
              else fitNodes(layoutTree().nodes, { animate: true });
            });
          } else {
            showDomainPanel(node);
          }
        } else if (node.type === 'root') {
          selectTreeNode(node);
          if (isCompactLayout()) hidePanel();
          else showRootPanel();
        } else {
          // 手机上没有双击，点标题直接进入文章
          if (isCompactLayout()) {
            window.location.href = node.post.url;
            return;
          }
          selectTreeNode(node);
          showPostPanel(node.post);
        }
      });

      group.addEventListener('dblclick', (event) => {
        event.stopPropagation();
        if (node.type === 'post') window.location.href = node.post.url;
      });

      nodesLayer.appendChild(group);
      const from = previous.get(node.id) || { x: node.x, y: node.y };
      return { node, group, from, to: { x: node.x, y: node.y } };
    });

    state.treePositions = newPositions;
    state.treeEls = new Map(nodeItems.map((item) => [item.node.id, item.group]));

    const duration = prefersReduced || !animate ? 0 : 460;
    const start = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3);

    const frame = (now) => {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      const eased = ease(t);
      const current = new Map();

      nodeItems.forEach((item) => {
        const x = item.from.x + (item.to.x - item.from.x) * eased;
        const y = item.from.y + (item.to.y - item.from.y) * eased;
        item.group.setAttribute('transform', `translate(${x} ${y})`);
        item.group.style.opacity = String(duration ? Math.min(1, eased * 1.6) : 1);
        current.set(item.node.id, { x, y });
      });

      linkEls.forEach(({ path, source, target }) => {
        const a = current.get(source.id);
        const b = current.get(target.id);
        if (a && b) path.setAttribute('d', treePath(a, b));
      });

      if (t < 1) state.treeAnim = requestAnimationFrame(frame);
    };

    state.treeAnim = requestAnimationFrame(frame);
    updateTreeTextScale();
    labelTreeNodes();

    if (state.query) applyTreeSearch();
    if (fit) fitNodes(layout.nodes, { animate });
    syncTreeToggle();
  };

  const selectTreeNode = (node) => {
    state.selectedId = node.id;
    state.selectedPostUrl = node.type === 'post' ? node.post.url : null;
    state.treeEls.forEach((group, id) => {
      group.classList.toggle('is-selected', id === node.id);
    });
  };

  const subtreeMatch = (node, matches) => {
    if (node.type === 'post') return matches.has(node.post.url);
    return node.children.some((child) => subtreeMatch(child, matches));
  };

  const expandPostAncestors = (postUrl) => {
    const node = state.postNodes.get(postUrl);
    if (!node) return null;
    let parent = node.parent;
    while (parent) {
      parent.expanded = true;
      parent = parent.parent;
    }
    return node;
  };

  // 只展开目标所在的那一条分支：祖先逐个展开，同级的其它领域收拢
  const expandBranch = (node) => {
    const path = [];
    let current = node;
    while (current) {
      path.unshift(current);
      current = current.parent;
    }
    path.forEach((item, index) => {
      if (item.type === 'post') return;
      if (item.type === 'domain') item.expanded = true;
      const next = path[index + 1];
      if (!next) return;
      item.children.forEach((child) => {
        if (child !== next && child.type === 'domain') child.expanded = false;
      });
    });
  };

  const subtreeNodes = (node, path = true) => {
    const visible = [];
    if (path) {
      let current = node.parent;
      while (current) {
        visible.push(current);
        current = current.parent;
      }
    }
    const walk = (item) => {
      visible.push(item);
      if (item.expanded) item.children.forEach(walk);
    };
    walk(node);
    return visible;
  };

  // 把目标分支带进视野：右侧面板展开时避开面板，必要时才缩小
  const fitSubtree = (node, { avoidPanel = false, path = true } = {}) => {
    const narrow = window.innerWidth < 720;
    // 窄屏宽度有限，不带祖先链，避免目标被挤出屏幕
    const nodes = subtreeNodes(node, path && !narrow);
    if (!nodes.length) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    let occludedRight = 0;
    let occludedBottom = 0;
    if (avoidPanel && !panel.hidden) {
      const stageRect = stage.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      if (narrow) occludedBottom = Math.max(0, stageRect.bottom - panelRect.top);
      else occludedRight = Math.max(0, stageRect.right - panelRect.left);
    }
    const { minX, maxX, minY, maxY } = boundsOf(nodes);
    const padding = {
      left: 44,
      right: 58 + occludedRight,
      top: narrow ? 180 : 130,
      bottom: 70 + occludedBottom
    };
    const availW = Math.max(160, width - padding.left - padding.right);
    const availH = Math.max(160, height - padding.top - padding.bottom);
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const fitK = Math.min(availW / spanX, availH / spanY);
    const preferred = clamp(state.view.k, 0.67, 1.6);
    const k = clamp(Math.min(fitK, Math.max(preferred, 0.95)), 0.67, 1.6);
    const target = {
      k,
      x: padding.left + (availW - spanX * k) / 2 - minX * k,
      y: padding.top + (availH - spanY * k) / 2 - minY * k
    };
    animateViewTo(target, 520);
  };

  /* ---------- 星图 ---------- */

  const renderGraph = () => {
    clearNode(linksLayer);
    clearNode(nodesLayer);
    state.graphEls = new Map();
    state.treeTextEls = [];
    state.graphTextEls = [];

    const { nodes, edges } = state.graph;
    const linkEls = [];

    edges.forEach((edge) => {
      const line = svgEl('line', {
        class: 'graph-link',
        x1: edge.a.x, y1: edge.a.y, x2: edge.b.x, y2: edge.b.y,
        'stroke-width': Math.min(2, 0.8 + edge.weight * 0.25)
      });
      linksLayer.appendChild(line);
      linkEls.push({ line, a: edge.a, b: edge.b });
    });

    state.graph.linkEls = linkEls;

    nodes.forEach((node) => {
      const group = svgEl('g', {
        class: `map-node graph-node is-${node.post.section}`,
        'data-url': node.id,
        transform: `translate(${node.x} ${node.y})`
      });

      group.appendChild(svgEl('circle', { class: 'node-dot', r: node.r }));

      const text = svgEl('text', { x: node.r + 5, y: 3.5 });
      text.textContent = truncate(node.post.title, 18);
      group.appendChild(text);
      state.graphTextEls.push({ text, node });

      const title = svgEl('title');
      title.textContent = `${node.post.title} · ${node.post.dateLabel}`;
      group.appendChild(title);

      if (state.selectedPostUrl === node.id) group.classList.add('is-selected');

      group.addEventListener('mouseenter', () => setGraphFocus(node));
      group.addEventListener('mouseleave', clearGraphFocus);
      group.addEventListener('click', (event) => {
        event.stopPropagation();
        // 手机上点标题直接进入文章，不弹卡片
        if (isCompactLayout()) {
          window.location.href = node.post.url;
          return;
        }
        selectGraphNode(node);
        showPostPanel(node.post);
      });
      group.addEventListener('dblclick', (event) => {
        event.stopPropagation();
        window.location.href = node.post.url;
      });

      nodesLayer.appendChild(group);
      state.graphEls.set(node.id, group);
    });

    fitGraph();
    updateGraphTextScale();
    if (state.query) applyGraphSearch();
  };

  const labelGraphNodes = (view) => {
    if (!state.graph) return;
    const boxes = [];
    const dots = [];
    const limit = 10;
    const candidates = state.graph.nodes.slice().sort((a, b) => b.degree - a.degree);

    state.graph.nodes.forEach((node) => {
      const group = state.graphEls.get(node.id);
      if (group) group.classList.remove('is-labeled');
      const sx = view.x + node.x * view.k;
      const sy = view.y + node.y * view.k;
      const radius = Math.max(2.5, node.r * view.k);
      dots.push({
        id: node.id,
        left: sx - radius - 2,
        right: sx + radius + 2,
        top: sy - radius - 2,
        bottom: sy + radius + 2
      });
    });

    candidates.forEach((node) => {
      if (boxes.length >= limit) return;
      const group = state.graphEls.get(node.id);
      if (!group || group.classList.contains('is-dim')) return;

      const sx = view.x + node.x * view.k;
      const sy = view.y + node.y * view.k;
      if (sx < 10 || sx > stage.clientWidth - 30) return;
      if (sy < 120 || sy > stage.clientHeight - 24) return;

      const width = Math.min(node.post.title.length, 18) * clamp(12 * view.k, 9, 26) * 1.06;
      const height = clamp(12 * view.k, 9, 26) * 1.5;
      const box = {
        left: sx + node.r * view.k + 5,
        right: sx + node.r * view.k + 5 + width,
        top: sy - height / 2,
        bottom: sy + height / 2
      };
      if (box.right > stage.clientWidth - 12) return;

      const hitsDot = dots.some((dot) =>
        dot.id !== node.id &&
        !(box.right < dot.left || box.left > dot.right || box.bottom < dot.top || box.top > dot.bottom)
      );
      if (hitsDot) return;

      const overlaps = boxes.some((other) =>
        !(box.right < other.left - 4 ||
          box.left > other.right + 4 ||
          box.bottom < other.top - 2 ||
          box.top > other.bottom + 2)
      );

      if (!overlaps) {
        boxes.push(box);
        group.classList.add('is-labeled');
      }
    });
  };

  const fitGraph = (animate = true) => {
    if (!state.graph || !state.graph.nodes.length) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const nodes = state.graph.nodes;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    nodes.forEach((node) => {
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y);
      maxY = Math.max(maxY, node.y);
    });
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const topPad = window.innerWidth < 720 ? 200 : 140;
    const sidePad = window.innerWidth < 720 ? 40 : 230;
    const availW = Math.max(200, width - sidePad);
    const availH = Math.max(200, height - topPad - 90);
    const k = clamp(Math.min(availW / spanX, availH / spanY), 0.3, 1.55);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const target = {
      k,
      x: width / 2 - centerX * k,
      y: height / 2 - centerY * k
    };
    animateViewTo(target, animate ? 560 : 0);
    requestAnimationFrame(() => labelGraphNodes(target));
  };

  const selectGraphNode = (node) => {
    state.selectedPostUrl = node.id;
    state.selectedId = null;
    state.graphEls.forEach((group, id) => {
      group.classList.toggle('is-selected', id === node.id);
    });
  };

  const setGraphFocus = (node) => {
    if (!state.graph) return;
    svg.classList.add('has-focus');
    const neighbors = state.graph.adjacency.get(node.id) || new Set();
    state.graph.nodes.forEach((item) => {
      const group = state.graphEls.get(item.id);
      if (!group) return;
      group.classList.toggle('is-hover', item.id === node.id);
      group.classList.toggle('is-neighbor', neighbors.has(item.id));
    });
    state.graph.linkEls.forEach(({ line, a, b }) => {
      line.classList.toggle('is-hot', a.id === node.id || b.id === node.id);
    });
  };

  const clearGraphFocus = () => {
    svg.classList.remove('has-focus');
    state.graphEls.forEach((group) => {
      group.classList.remove('is-hover', 'is-neighbor');
    });
    if (state.graph && state.graph.linkEls) {
      state.graph.linkEls.forEach(({ line }) => line.classList.remove('is-hot'));
    }
  };

  /* ---------- 面板 ---------- */

  const hidePanel = () => {
    panel.hidden = true;
    panel.innerHTML = '';
    state.selectedId = null;
    state.selectedPostUrl = null;
    state.treeEls.forEach((group) => group.classList.remove('is-selected'));
    state.graphEls.forEach((group) => group.classList.remove('is-selected'));
  };

  const panelShell = (kind, title, meta, summary, body, actions = '') => {
    panel.hidden = false;
    panel.innerHTML = `
      <button class="panel-close" type="button" aria-label="关闭">×</button>
      <div class="panel-kind">${escapeHTML(kind)}</div>
      <h2 class="panel-title">${escapeHTML(title)}</h2>
      <div class="panel-meta">${escapeHTML(meta)}</div>
      ${summary ? `<p class="panel-summary">${escapeHTML(summary)}</p>` : ''}
      ${body || ''}
      ${actions ? `<div class="panel-actions">${actions}</div>` : ''}
    `;
  };

  const showPostPanel = (post) => {
    const tags = (post.tags || []).map((tag) =>
      `<button class="panel-tag" type="button" data-search-tag="${escapeHTML(tag)}">#${escapeHTML(tag)}</button>`
    ).join('');

    panelShell(
      post.sectionTitle + (post.domain && post.section === 'knowledge' ? ' · ' + post.domain : ''),
      post.title,
      `${post.dateLabel} · 约 ${post.reading} 分钟`,
      post.summary,
      tags ? `<div class="panel-tags">${tags}</div>` : '',
      `<a class="panel-open" href="${post.url}">打开笔记</a>`
    );
  };

  const showDomainPanel = (node) => {
    const meta = state.domains.get(node.path) || {};
    const children = node.children.map((child) => {
      if (child.type === 'domain') {
        return `<button class="panel-list-item" type="button" data-node-id="${child.id}">
          <span>${escapeHTML(child.name)}</span><em>${child.count}</em>
        </button>`;
      }
      return `<button class="panel-list-item" type="button" data-node-id="${child.id}">
        <span>${escapeHTML(child.post.title)}</span><em>${escapeHTML(child.post.dateLabel || child.post.date)}</em>
      </button>`;
    }).join('');

    panelShell(
      '领域',
      node.name,
      `${node.count} 篇笔记` + (node.children.some((child) => child.type === 'domain')
        ? ` · ${node.children.filter((child) => child.type === 'domain').length} 个子领域`
        : ''),
      meta.description || '',
      children ? `<div class="panel-list">${children}</div>` : '',
      meta.url ? `<a class="panel-open" href="${meta.url}">打开领域页</a>` : ''
    );
  };

  const showRootPanel = () => {
    const knowledge = state.posts.filter((post) => post.section === 'knowledge').length;
    const essays = state.posts.filter((post) => post.section === 'essays').length;
    const children = state.treeRoot.children.map((child) =>
      `<button class="panel-list-item" type="button" data-node-id="${child.id}">
        <span>${escapeHTML(child.name)}</span><em>${child.count}</em>
      </button>`
    ).join('');

    panelShell(
      '知识库',
      '知识地图',
      `知识 ${knowledge} 篇 · 随笔 ${essays} 篇 · ${state.treeRoot.children.length} 个领域`,
      '点击任意领域展开，或切换到星图查看标签关系。',
      children ? `<div class="panel-list">${children}</div>` : ''
    );
  };

  panel.addEventListener('click', (event) => {
    if (event.target.closest('.panel-close')) {
      hidePanel();
      return;
    }
    const item = event.target.closest('[data-node-id]');
    if (!item || state.mode !== 'tree') return;
    const node = state.nodeIndex.get(item.dataset.nodeId);
    if (!node) return;

    // 先展开目标分支（含必要的祖先），确保条目真正出现在脉络里
    expandBranch(node);
    renderTree({ fit: false });
    selectTreeNode(node);

    if (node.type === 'post') showPostPanel(node.post);
    else showDomainPanel(node);

    // 面板此时已有内容，按面板占位把这一支摆到可见区域
    fitSubtree(node, { avoidPanel: true });
  });

  /* ---------- 搜索 ---------- */

  const matchesQuery = (post, tokens, mustTag) => {
    const title = (post.title || '').toLowerCase();
    const tags = (post.tags || []).map((tag) => tag.toLowerCase());
    const domain = (post.domain || '').toLowerCase();
    const summary = (post.summary || '').toLowerCase();
    const text = (post.text || '').toLowerCase();

    if (mustTag && !tags.includes(mustTag)) return false;
    return tokens.every((token) =>
      title.includes(token) ||
      tags.some((tag) => tag.includes(token)) ||
      domain.includes(token) ||
      summary.includes(token) ||
      text.includes(token)
    );
  };

  const collectMatches = () => {
    const query = state.query.trim();
    if (!query) return null;
    const tokens = query.replace(/#/g, ' ').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const mustTag = query.startsWith('#') && tokens.length ? tokens[0] : null;
    return new Set(
      state.posts.filter((post) => matchesQuery(post, tokens, mustTag)).map((post) => post.url)
    );
  };

  const applyTreeSearch = () => {
    const matches = collectMatches();
    if (!matches) {
      state.treeEls.forEach((group) => group.classList.remove('is-match', 'is-dim'));
      hint.textContent = defaultHint();
      return;
    }
    state.treeEls.forEach((group, id) => {
      const node = state.nodeIndex.get(id);
      if (!node) return;
      if (node.type === 'post') {
        const match = matches.has(node.post.url);
        group.classList.toggle('is-match', match);
        group.classList.toggle('is-dim', !match);
      } else if (node.type === 'domain') {
        const hit = subtreeMatch(node, matches);
        group.classList.toggle('is-dim', !hit);
        group.classList.toggle('is-match', hit && matches.size > 0);
      }
    });
    hint.textContent = matches.size ? `找到 ${matches.size} 篇 · Enter 定位第一篇` : '没有匹配的节点';
  };

  const applyGraphSearch = () => {
    const matches = collectMatches();
    if (!matches) {
      state.graphEls.forEach((group) => group.classList.remove('is-match', 'is-dim'));
      state.graph.linkEls.forEach(({ line }) => line.classList.remove('is-dim'));
      hint.textContent = defaultHint();
      return;
    }
    state.graph.nodes.forEach((node) => {
      const group = state.graphEls.get(node.id);
      if (!group) return;
      const match = matches.has(node.id);
      group.classList.toggle('is-match', match);
      group.classList.toggle('is-dim', !match);
    });
    state.graph.linkEls.forEach(({ line, a, b }) => {
      line.classList.toggle('is-dim', !matches.has(a.id) && !matches.has(b.id));
    });
    hint.textContent = matches.size ? `找到 ${matches.size} 篇 · Enter 定位第一篇` : '没有匹配的节点';
  };

  const applySearch = () => {
    if (state.mode === 'tree') {
      applyTreeSearch();
    } else {
      applyGraphSearch();
    }
  };

  const restoreTreeExpansion = () => {
    if (!state.searchBackup) return;
    state.searchBackup.forEach((expanded, id) => {
      const node = state.nodeIndex.get(id);
      if (node && node.type === 'domain') node.expanded = expanded;
    });
    state.searchBackup = null;
  };

  const focusFirstMatch = () => {
    const matches = collectMatches();
    if (!matches || !matches.size) return;
    const postUrl = Array.from(matches)[0];

    if (state.mode === 'tree') {
      const node = expandPostAncestors(postUrl);
      if (!node) return;
      renderTree({ fit: false });
      selectTreeNode(node);
      showPostPanel(node.post);
      centerNode(node, 1.15);
    } else {
      const node = state.graph.byUrl.get(postUrl);
      if (!node) return;
      selectGraphNode(node);
      showPostPanel(node.post);
      centerNode(node, Math.max(1.2, state.view.k));
    }
  };

  /* ---------- 模式与深链 ---------- */

  const setMode = (mode, { initial = false } = {}) => {
    state.mode = mode;
    shell.dataset.mode = mode;
    modeButtons.forEach((button) => {
      const active = button.dataset.mapMode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    hint.textContent = defaultHint();

    hidePanel();
    clearGraphFocus();

    if (mode === 'tree') {
      renderTree({ fit: true });
      if (state.query) applyTreeSearch();
    } else {
      renderGraph();
      if (state.query) applyGraphSearch();
    }

    if (!initial) {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', mode);
      history.replaceState(null, '', url);
    }
  };

  const focusDomain = (path) => {
    const node = state.domainNodes.get(path);
    if (!node) return false;
    expandBranch(node);
    renderTree({ fit: false });
    selectTreeNode(node);
    showDomainPanel(node);
    fitSubtree(node, { avoidPanel: true });
    return true;
  };

  const focusPost = (url, mode) => {
    const decode = (value) => {
      try { return decodeURIComponent(value || ''); } catch (error) { return value || ''; }
    };
    const target = state.posts.find((post) => decode(post.url) === decode(url));
    if (!target) return false;
    const postUrl = target.url;

    if (mode === 'tree') {
      const node = state.postNodes.get(postUrl);
      if (!node) return false;
      expandPostAncestors(postUrl);
      renderTree({ fit: false });
      selectTreeNode(node);
      showPostPanel(node.post);
      centerNode(node, 1.1);
      return true;
    }
    const node = state.graph && state.graph.byUrl.get(postUrl);
    if (!node) return false;
    selectGraphNode(node);
    showPostPanel(node.post);
    centerNode(node, 1.2);
    return true;
  };

  /* ---------- 交互 ---------- */

  svg.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (event.target.closest('.map-node')) return;
    state.drag = {
      startX: event.clientX,
      startY: event.clientY,
      originX: state.view.x,
      originY: state.view.y,
      moved: false
    };
    state.userMoved = true;
    svg.classList.add('is-dragging');
    try { svg.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
  });

  svg.addEventListener('pointermove', (event) => {
    if (!state.drag) return;
    const dx = event.clientX - state.drag.startX;
    const dy = event.clientY - state.drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) state.drag.moved = true;
    state.view.x = state.drag.originX + dx;
    state.view.y = state.drag.originY + dy;
    applyView();
  });

  const endDrag = (event) => {
    if (!state.drag) return;
    const wasMoved = state.drag.moved;
    state.drag = null;
    svg.classList.remove('is-dragging');
    try { svg.releasePointerCapture(event.pointerId); } catch (error) { /* ignore */ }
    if (!wasMoved && !event.target.closest('.map-node')) hidePanel();
  };

  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    state.userMoved = true;
    const rect = svg.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const factor = Math.exp(-event.deltaY * 0.0015);
    const nextK = clamp(state.view.k * factor, 0.67, 3.2);
    state.view.x = mx - (mx - state.view.x) * (nextK / state.view.k);
    state.view.y = my - (my - state.view.y) * (nextK / state.view.k);
    state.view.k = nextK;
    applyView();
  }, { passive: false });

  const zoomBy = (factor) => {
    cancelAnimationFrame(state.viewAnim);
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const mx = width / 2;
    const my = height / 2;
    const nextK = clamp(state.view.k * factor, 0.67, 3.2);
    animateViewTo({
      k: nextK,
      x: mx - (mx - state.view.x) * (nextK / state.view.k),
      y: my - (my - state.view.y) * (nextK / state.view.k)
    }, 200);
  };

  document.querySelectorAll('[data-zoom]').forEach((button) => {
    button.addEventListener('click', () => {
      state.userMoved = true;
      const action = button.dataset.zoom;
      if (action === 'in') zoomBy(1.25);
      else if (action === 'out') zoomBy(0.8);
      else if (action === 'reset') {
        if (state.mode === 'tree') fitNodes(layoutTree().nodes, { animate: true });
        else fitGraph();
      }
    });
  });

  let searchTimer = 0;
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      if (clearBtn) clearBtn.hidden = !searchInput.value;
      clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        state.query = searchInput.value.trim();
        const isSearch = Boolean(state.query);
        if (isSearch && !state.searchBackup) {
          state.searchBackup = new Map();
          state.domainNodes.forEach((node) => state.searchBackup.set(node.id, node.expanded));
        }
        if (!isSearch) restoreTreeExpansion();

        if (state.mode === 'tree') {
          if (isSearch) {
            const matches = collectMatches();
            if (matches) {
              matches.forEach((url) => {
                let parent = state.postNodes.get(url);
                parent = parent ? parent.parent : null;
                while (parent) {
                  parent.expanded = true;
                  parent = parent.parent;
                }
              });
            }
            renderTree({ fit: false });
            applyTreeSearch();
          } else {
            renderTree({ fit: false });
            applyTreeSearch();
          }
        } else {
          applyGraphSearch();
        }
      }, 170);
    });

    searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        focusFirstMatch();
      }
    });
  }

  if (clearBtn && searchInput) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.hidden = true;
      state.query = '';
      restoreTreeExpansion();
      if (state.mode === 'tree') {
        renderTree({ fit: false });
        applyTreeSearch();
      } else {
        applyGraphSearch();
      }
      searchInput.focus();
    });
  }

  if (treeToggle) {
    treeToggle.addEventListener('click', () => {
      const domains = [...state.domainNodes.values()].filter((node) => node.children.length);
      const allExpanded = domains.length > 0 && domains.every((node) => node.expanded);
      domains.forEach((node) => { node.expanded = !allExpanded; });
      renderTree({ fit: true, animate: true });
      syncTreeToggle();
    });
  }

  modeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.mapMode === state.mode) return;
      setMode(button.dataset.mapMode);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hidePanel();
    }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (state.userMoved) return;
      if (state.mode === 'tree') fitNodes(layoutTree().nodes, { animate: false });
      else fitGraph(false);
    }, 220);
  });

  /* ---------- 启动 ---------- */

  fetch(stage.dataset.index, { cache: 'no-cache' })
    .then((response) => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then((data) => {
      state.posts = data.posts || [];
      state.domainList = data.domains || [];
      state.domainList.forEach((domain) => state.domains.set(domain.path, domain));

      buildTree();
      buildGraph();

      const params = new URLSearchParams(window.location.search);
      const initialMode = params.get('mode') === 'graph' ? 'graph' : 'tree';
      setMode(initialMode, { initial: true });

      if (loading) loading.hidden = true;
      applyView();

      const focus = params.get('focus');
      const note = params.get('note');
      if (note) {
        focusPost(note, initialMode);
      } else if (focus && initialMode === 'tree') {
        focusDomain(focus);
      }
    })
    .catch((error) => {
      if (loading) loading.hidden = true;
      if (errorBox) {
        errorBox.hidden = false;
        errorBox.innerHTML = '索引读取失败。<br>请通过本地服务器打开站点（运行 <code>hugo server</code>），或确认 <code>index.json</code> 已生成。';
      }
      console.error(error);
    });
})();
