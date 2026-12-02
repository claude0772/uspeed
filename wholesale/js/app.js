/* USpeed Wholesale storefront. Reads window.USPEED_DATA from js/data.js. No backend. */
(function () {
  'use strict';

  var DATA = window.USPEED_DATA;
  if (!DATA) { return; }
  var ITEMS = DATA.items, LOTS = DATA.lots, META = DATA.meta;
  var EMAIL = META.email;
  var PAGE = 24;
  var STORE_KEY = 'uspeed-quote-v1';

  var $ = function (id) { return document.getElementById(id); };
  var nf = new Intl.NumberFormat('en-US');
  var n = function (x) { return nf.format(Math.round(x)); };
  var money = function (x) { return '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var money0 = function (x) { return '$' + n(x); };
  var moneyShort = function (x) {
    if (x >= 1e6) { return '$' + (x / 1e6).toFixed(2) + 'M'; }
    if (x >= 1e3) { return '$' + Math.round(x / 1e3) + 'K'; }
    return money0(x);
  };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var total = function (i) { return i.now + i.soon; };
  var unitsFor = function (i, mode) { return mode === 'now' ? i.now : mode === 'soon' ? i.soon : total(i); };
  var bySku = {};
  ITEMS.forEach(function (i) { bySku[i.sku] = i; });
  var byLot = {};
  LOTS.forEach(function (l) { byLot[l.no] = l; });

  var BOX_SVG = '<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">' +
    '<path d="M6 15 24 6l18 9v19L24 43 6 34z"/><path d="M6 15l18 9 18-9M24 24v19M15 10.5l18 9"/></svg>';

  /* ---------- derived data ---------- */
  var catStats = DATA.categories.map(function (c) {
    var lines = ITEMS.filter(function (i) { return i.cat === c; });
    var photo = lines.filter(function (i) { return i.photo; }).sort(function (a, b) { return total(b) - total(a); })[0];
    return {
      name: c, skus: lines.length,
      now: lines.reduce(function (s, i) { return s + i.now; }, 0),
      soon: lines.reduce(function (s, i) { return s + i.soon; }, 0),
      value: lines.reduce(function (s, i) { return s + (i.retail ? total(i) * i.retail : 0); }, 0),
      photo: photo ? photo.photo : ''
    };
  });
  catStats.forEach(function (c) { c.units = c.now + c.soon; });
  var catsByUnits = catStats.slice().sort(function (a, b) { return b.units - a.units; });

  var groups = {};
  ITEMS.forEach(function (i) { (groups[i.name] = groups[i.name] || []).push(i); });
  var PRODUCTS = Object.keys(groups).map(function (name, id) {
    var lines = groups[name];
    return {
      id: id, name: name, cat: lines[0].cat, lines: lines,
      retail: lines.every(function (i) { return i.retail; }) ? lines[0].retail : null,
      hasPhoto: lines.some(function (i) { return i.photo; }),
      text: (name + ' ' + lines[0].cat + ' ' + lines.map(function (i) { return i.sku + ' ' + i.style; }).join(' ')).toLowerCase()
    };
  });
  var byName = {};
  PRODUCTS.forEach(function (p) { byName[p.name] = p; });
  catStats.forEach(function (c) { c.products = PRODUCTS.filter(function (p) { return p.cat === c.name; }).length; });
  var heroLots = Object.keys(groups).map(function (name, pid) {
    var lines = groups[name];
    var withPhoto = lines.filter(function (i) { return i.photo; }).sort(function (a, b) { return total(b) - total(a); });
    var priced = lines.every(function (i) { return i.retail; });
    return {
      pid: pid, name: name, cat: lines[0].cat, lines: lines, photo: withPhoto.length ? withPhoto[0].photo : '',
      now: lines.reduce(function (s, i) { return s + i.now; }, 0),
      soon: lines.reduce(function (s, i) { return s + i.soon; }, 0),
      retail: priced ? lines[0].retail : null,
      value: priced ? lines.reduce(function (s, i) { return s + total(i) * i.retail; }, 0) : null
    };
  }).filter(function (g) { return g.photo; });
  heroLots.forEach(function (g) { g.units = g.now + g.soon; });
  heroLots.sort(function (a, b) { return b.units - a.units; });
  heroLots = heroLots.slice(0, 8);

  /* ---------- state ---------- */
  var state = { cat: '', avail: 'all', photo: false, q: '', sort: 'featured', shown: PAGE };
  var quote = { items: {}, lots: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && saved.items && saved.lots) {
      Object.keys(saved.items).forEach(function (sku) {
        if (bySku[sku]) { quote.items[sku] = Math.max(1, Math.min(total(bySku[sku]), parseInt(saved.items[sku], 10) || total(bySku[sku]))); }
      });
      Object.keys(saved.lots).forEach(function (no) { if (byLot[no]) { quote.lots[no] = true; } });
    }
  } catch (e) { /* storage unavailable: the list just lives for this visit */ }
  function saveQuote() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(quote)); } catch (e) { /* ignore */ }
  }

  /* ---------- static bindings ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('[data-bind="offerDate"]'), function (el) { el.textContent = META.offerDate; });

  /* ---------- category navigation ---------- */
  function catButton(c, label) {
    return '<button type="button" data-cat="' + esc(c ? c.name : '') + '"><span>' + esc(label || c.name) + '</span><span>' +
      (c ? n(c.units) + ' units' : n(ITEMS.reduce(function (s, i) { return s + total(i); }, 0)) + ' units') + '</span></button>';
  }
  $('catMenuPanel').innerHTML = '<div class="catmenu-inner">' + catButton(null, 'All products') +
    catsByUnits.map(function (c) { return catButton(c); }).join('') + '</div>';
  $('catQuick').innerHTML = catsByUnits.slice(0, 7).map(function (c) {
    return '<button type="button" data-cat="' + esc(c.name) + '" aria-pressed="false">' + esc(c.name) + '</button>';
  }).join('');
  $('catFilter').innerHTML =
    '<label class="opt"><input type="radio" name="cat" value="" checked> All products<span class="opt-count">' + PRODUCTS.length + '</span></label>' +
    catsByUnits.map(function (c) {
      return '<label class="opt"><input type="radio" name="cat" value="' + esc(c.name) + '"> ' + esc(c.name) +
        '<span class="opt-count">' + c.products + '</span></label>';
    }).join('');

  function setCategory(cat, scroll) {
    state.cat = cat; state.shown = PAGE;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="cat"]'), function (r) { r.checked = r.value === cat; });
    Array.prototype.forEach.call($('catQuick').children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.cat === cat)); });
    $('catMenu').open = false;
    renderGrid();
    if (scroll) { $('catalog').scrollIntoView(); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]');
    if (b) { setCategory(b.dataset.cat, true); return; }
    if ($('catMenu').open && !e.target.closest('#catMenu')) { $('catMenu').open = false; }
  });

  /* ---------- hero lookbook: pick a lot, then a color; the photo slides out and the next slides in ---------- */
  var heroAt = 0, heroVar = 0, heroTimer = null, heroPaused = false, heroHover = false;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  heroLots.forEach(function (g) { g.vars = g.lines.filter(function (i) { return i.photo; }); });
  $('heroIndex').innerHTML = heroLots.map(function (g, k) {
    return '<li><button type="button" data-slide="' + k + '" title="' + esc(g.name) + '"><img src="' + esc(g.vars[0].photo) + '" alt=""><span class="hi-name">' + esc(g.name) +
      '</span><span class="hi-units">' + n(g.units) + ' units</span></button></li>';
  }).join('');
  /* the stage shows the enlarged copy in img/lg/; if one is missing, the original photo is used */
  function bigPhoto(src) { return src.replace(/^img\//, 'img/lg/'); }
  function two(k) { return (k < 10 ? '0' : '') + k; }
  function lbShowImage(line, g, dir) {
    var box = $('lbImgs');
    var old = box.querySelectorAll('.lb-img');
    var img = document.createElement('img');
    img.className = 'lb-img' + (dir ? ' is-in-' + (dir > 0 ? 'right' : 'left') : '');
    img.onerror = function () { img.onerror = null; img.src = line.photo; };
    img.src = bigPhoto(line.photo);
    img.alt = g.name + (line.style ? ', ' + line.style : '') + ', warehouse photo';
    box.appendChild(img);
    Array.prototype.forEach.call(old, function (o) {
      if (!dir || reduceMotion) { box.removeChild(o); return; }
      o.classList.remove('is-in-right', 'is-in-left');
      o.classList.add(dir > 0 ? 'is-out-left' : 'is-out-right');
      setTimeout(function () { if (o.parentNode === box) { box.removeChild(o); } }, 520);
    });
    if (dir) {
      void img.offsetWidth;   /* start from the off-stage position, then slide to the centre */
      img.classList.remove('is-in-right', 'is-in-left');
    }
  }
  function lbText(announce) {
    var g = heroLots[heroAt], line = g.vars[heroVar], multi = g.lines.length > 1;
    var figs = '<div class="hero-fig"><b>' + n(g.units) + '</b><span>units available</span></div>' +
      (g.value ? '<div class="hero-fig"><b>' + money0(g.value) + '</b><span>market retail value</span></div>' : '');
    var shown = multi
      ? '<p class="hero-shown">Shown: <b>' + esc(line.style || line.sku) + '</b>, ' + n(total(line)) + ' units, item # ' + esc(line.sku) + '</p>' : '';
    var detail = n(g.now) + ' in the warehouse now, ' + n(g.soon) + ' arriving within 2 weeks. ' +
      (g.retail ? 'Market retail is about ' + money(g.retail) + ' a unit.' : 'Market price on request.');
    var text = $('heroText');
    text.setAttribute('aria-live', announce ? 'polite' : 'off');
    text.innerHTML = '<p class="hero-no" data-no-i18n>' + two(heroAt + 1) + ' / ' + two(heroLots.length) + '</p>' +
      '<p class="hero-cat">' + esc(g.cat) + (multi ? ', ' + g.lines.length + ' colors or styles' : (line.style ? ', ' + esc(line.style) : '')) + '</p>' +
      '<h3 class="hero-name">' + esc(g.name) + '</h3>' +
      '<div class="hero-figs">' + figs + '</div>' + shown +
      '<p class="hero-detail">' + detail + '</p>' +
      '<div class="hero-cta"><button type="button" class="btn btn-solid" id="heroBuy">Buy the whole lot</button>' +
      '<a class="btn btn-line" href="#categories">Browse by category</a></div>';
    $('lbView').dataset.open = g.pid;
    $('lbView').setAttribute('aria-label', 'Larger photo and details: ' + g.name);
    $('lbCount').textContent = g.vars.length > 1 ? (heroVar + 1) + ' of ' + g.vars.length : '';
  }
  function lbThumbs() {
    var g = heroLots[heroAt];
    $('lbThumbs').innerHTML = g.vars.length > 1
      ? g.vars.map(function (i, k) {
        return '<button type="button" class="thumb" data-lb-var="' + k + '" aria-pressed="' + (k === heroVar) + '" title="' + esc(i.style || i.sku) +
          '"><img src="' + esc(i.photo) + '" alt="' + esc(i.style || i.sku) + '"></button>';
      }).join('')
      : '<span class="lb-one">' + esc(g.vars[0].style || 'One style') + '</span>';
  }
  function lbMarkIndex() {
    Array.prototype.forEach.call($('heroIndex').querySelectorAll('button'), function (b, k) {
      if (k === heroAt) { b.setAttribute('aria-current', 'true'); } else { b.removeAttribute('aria-current'); }
    });
  }
  function heroGo(k, announce, dir) {
    var next = (k + heroLots.length) % heroLots.length;
    if (dir === undefined) { dir = next === heroAt ? 0 : (next > heroAt ? 1 : -1); }
    heroAt = next; heroVar = 0;
    lbShowImage(heroLots[heroAt].vars[0], heroLots[heroAt], dir);
    lbThumbs(); lbText(announce); lbMarkIndex();
  }
  function heroVariant(v, announce) {
    var g = heroLots[heroAt];
    if (v === heroVar || !g.vars[v]) { return; }
    var dir = v > heroVar ? 1 : -1;
    heroVar = v;
    lbShowImage(g.vars[v], g, dir);
    Array.prototype.forEach.call($('lbThumbs').querySelectorAll('[data-lb-var]'), function (b, k) { b.setAttribute('aria-pressed', String(k === v)); });
    lbText(announce);
  }
  function heroTick() {
    if (heroPaused || heroHover || document.hidden || $('detail').open) { return; }
    var g = heroLots[heroAt];
    if (heroVar < Math.min(g.vars.length, 5) - 1) { heroVariant(heroVar + 1, false); } else { heroGo(heroAt + 1, false, 1); }
  }
  function setHeroPaused(p) {
    heroPaused = p;
    $('heroPause').textContent = p ? 'Play' : 'Pause';
    $('heroPause').setAttribute('aria-pressed', String(p));
  }
  if (heroLots.length) {
    heroGo(0, false, 0);
    setHeroPaused(reduceMotion);
    heroTimer = setInterval(heroTick, 3800);
    $('heroPrev').addEventListener('click', function () { heroGo(heroAt - 1, true, -1); });
    $('heroNext').addEventListener('click', function () { heroGo(heroAt + 1, true, 1); });
    $('heroPause').addEventListener('click', function () { setHeroPaused(!heroPaused); });
    $('heroIndex').addEventListener('click', function (e) {
      var b = e.target.closest('[data-slide]');
      if (!b) { return; }
      heroGo(parseInt(b.dataset.slide, 10), true);
      if ($('heroSlide').getBoundingClientRect().top < 0) { $('hero').scrollIntoView(); }   /* phone: the list sits below the photo */
    });
    var hero = $('hero');
    hero.addEventListener('mouseenter', function () { heroHover = true; });
    hero.addEventListener('mouseleave', function () { heroHover = false; });
    hero.addEventListener('focusin', function () { heroHover = true; });
    hero.addEventListener('focusout', function () { heroHover = false; });
    $('heroSlide').addEventListener('click', function (e) {
      var v = e.target.closest('[data-lb-var]');
      if (v) { heroVariant(parseInt(v.dataset.lbVar, 10), true); return; }
      if (e.target.closest('#lbView')) {
        var g = heroLots[heroAt];
        picked[g.pid] = g.vars[heroVar].sku;
        renderGrid();
        openDetail(g.pid);
        return;
      }
      if (e.target.id !== 'heroBuy') { return; }
      heroLots[heroAt].lines.forEach(function (i) { quote.items[i.sku] = total(i); });
      quoteChanged();
      openDrawer('Added ' + heroLots[heroAt].lines.length + (heroLots[heroAt].lines.length === 1 ? ' line' : ' lines') + ' at full quantity.');
    });
  }

  /* ---------- warehouse at a glance ---------- */
  var nowUnits = ITEMS.reduce(function (s, i) { return s + i.now; }, 0);
  var soonUnits = ITEMS.reduce(function (s, i) { return s + i.soon; }, 0);
  var lotSkus = LOTS.reduce(function (s, l) { return s + l.skus; }, 0);
  var kpi = function (num, label, note) {
    return '<div class="kpi"><dt>' + label + '</dt><dd class="kpi-num">' + num + '</dd><dd class="kpi-note">' + note + '</dd></div>';
  };
  $('kpis').innerHTML =
    kpi(n(META.totals.skus), 'SKUs', ITEMS.length + ' sold by the item, ' + lotSkus + ' in ' + LOTS.length + ' mixed lots') +
    kpi(n(META.totals.units), 'Units', 'By-item stock and mixed lots together') +
    kpi(moneyShort(META.totals.retailValue), 'Retail value', 'Estimate: units times comparable online retail prices') +
    kpi(n(nowUnits), 'Ready to ship', 'By-item units in the warehouse now. ' + n(soonUnits) + ' more within 2 weeks');

  var pricedLines = ITEMS.filter(function (i) { return i.retail; });
  var pricedUnits = pricedLines.reduce(function (s, i) { return s + total(i); }, 0);
  var pricedValue = pricedLines.reduce(function (s, i) { return s + total(i) * i.retail; }, 0);
  var byValue = catStats.filter(function (c) { return c.value > 0; }).sort(function (a, b) { return b.value - a.value; });
  var donutRows = byValue.slice(0, 6).map(function (c) { return { name: c.name, value: c.value }; });
  var restValue = byValue.slice(6).reduce(function (s, c) { return s + c.value; }, 0);
  if (restValue > 0) { donutRows.push({ name: 'Other categories', value: restValue }); }
  var DONUT_COLORS = ['#0b3d7a', '#3d6aa6', '#7b9dc8', '#b5c8e0', '#1b1e22', '#7d858e', '#c3c8ce'];
  $('donutNote').textContent = 'Units times market retail price for the ' + pricedLines.length + ' by-item lines that have a market price (' +
    n(pricedUnits) + ' units).';
  $('donutCenter').innerHTML = '<b>' + moneyShort(pricedValue) + '</b><span>priced lines</span>';
  $('donutLegend').innerHTML = donutRows.map(function (r, k) {
    return '<li><i style="background:' + DONUT_COLORS[k] + '"></i><span>' + esc(r.name) + '</span><span class="dl-val">' +
      money0(r.value) + '</span><span class="dl-pct">' + Math.round(r.value / pricedValue * 100) + '%</span></li>';
  }).join('');
  $('barTable').innerHTML = '<thead><tr><th scope="col">Category</th><th scope="col" class="n">In stock now</th>' +
    '<th scope="col" class="n">Within 2 weeks</th><th scope="col" class="n">Total</th></tr></thead><tbody>' +
    catsByUnits.map(function (c) {
      return '<tr><th scope="row">' + esc(c.name) + '</th><td class="n">' + n(c.now) + '</td><td class="n">' + n(c.soon) +
        '</td><td class="n">' + n(c.units) + '</td></tr>';
    }).join('') + '</tbody>';

  var charts = [];
  var T = function (x) { return window.USPEED_I18N ? window.USPEED_I18N.t(x) : x; };
  function drawCharts() {
    var panels = document.querySelectorAll('.chart-panel');
    charts.forEach(function (c) { c.destroy(); });
    charts = [];
    if (typeof window.Chart === 'undefined') {
      /* chart library did not load: show the same numbers as a table and list */
      Array.prototype.forEach.call(panels, function (p) { p.classList.add('no-chart'); });
      document.querySelector('.chart-table').open = true;
      return;
    }
    var Chart = window.Chart;
    Chart.defaults.font.family = '"Archivo", "Helvetica Neue", Arial, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#1b1e22';
    charts.push(new Chart($('barChart'), {
      type: 'bar',
      data: {
        labels: catsByUnits.map(function (c) { return T(c.name); }),
        datasets: [
          { label: T('In stock now'), data: catsByUnits.map(function (c) { return c.now; }), backgroundColor: '#0b3d7a' },
          { label: T('Within 2 weeks'), data: catsByUnits.map(function (c) { return c.soon; }), backgroundColor: '#9db7d8' }
        ]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: false,
        datasets: { bar: { categoryPercentage: 0.78, barPercentage: 1 } },
        scales: {
          x: { stacked: true, grid: { color: '#e3e6ea' }, border: { display: false }, ticks: { callback: function (v) { return n(v); } } },
          y: { stacked: true, grid: { display: false }, ticks: { autoSkip: false } }
        },
        plugins: {
          legend: { position: 'bottom', align: 'start', labels: { boxWidth: 12, boxHeight: 12 } },
          tooltip: {
            callbacks: {
              label: function (ctx) { return ctx.dataset.label + ': ' + n(ctx.parsed.x) + ' ' + T('units'); },
              footer: function (list) { return T('Total') + ': ' + n(list.reduce(function (s, t) { return s + t.parsed.x; }, 0)) + ' ' + T('units'); }
            }
          }
        }
      }
    }));
    charts.push(new Chart($('donutChart'), {
      type: 'doughnut',
      data: {
        labels: donutRows.map(function (r) { return T(r.name); }),
        datasets: [{ data: donutRows.map(function (r) { return Math.round(r.value); }), backgroundColor: DONUT_COLORS, borderColor: '#ffffff', borderWidth: 2 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, cutout: '64%',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: function (ctx) { return ' ' + money0(ctx.parsed) + ' (' + Math.round(ctx.parsed / pricedValue * 100) + '%)'; } } }
        }
      }
    }));
  }
  drawCharts();
  document.addEventListener('uspeed:lang', drawCharts);

  /* ---------- category tiles ---------- */
  $('tiles').innerHTML = catsByUnits.map(function (c) {
    var pic = c.photo
      ? '<img src="' + esc(c.photo) + '" alt="" loading="lazy" decoding="async" width="180" height="135">'
      : '<span style="color:#8a929b">' + BOX_SVG + '</span>';
    return '<button type="button" class="tile" data-cat="' + esc(c.name) + '"><span class="tile-photo">' + pic + '</span>' +
      '<span class="tile-text"><span class="tile-name">' + esc(c.name) + '</span><span class="tile-count">' + n(c.units) +
      ' units, ' + c.products + (c.products === 1 ? ' product' : ' products') + '</span></span></button>';
  }).join('');

  /* ---------- product grid: the same item in several colors is one card ---------- */
  var picked = {};   /* product id -> item number of the color being shown */
  function pUnits(p, mode) { return p.lines.reduce(function (s, i) { return s + unitsFor(i, mode); }, 0); }
  function pValue(p, mode) { return p.retail ? pUnits(p, mode) * p.retail : -1; }
  function shownLine(p) {
    var sku = picked[p.id];
    if (sku && bySku[sku]) { return bySku[sku]; }
    return p.lines.filter(function (i) { return i.photo; })[0] || p.lines[0];
  }
  function inQuoteCount(p) { return p.lines.filter(function (i) { return quote.items[i.sku]; }).length; }
  function optionsLabel(p) { return p.lines.length + ' colors or styles'; }
  function thumb(i, shown) {
    return '<button type="button" class="thumb" data-pick="' + esc(i.sku) + '" aria-pressed="' + (i === shown) + '" title="' + esc(i.style || i.sku) +
      '"><img src="' + esc(i.photo) + '" alt="' + esc(i.style || i.sku) + '" loading="lazy" decoding="async"></button>';
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    var m = state.avail;
    var list = PRODUCTS.filter(function (p) {
      if (state.cat && p.cat !== state.cat) { return false; }
      if (state.photo && !p.hasPhoto) { return false; }
      if (pUnits(p, m) <= 0) { return false; }
      if (q && p.text.indexOf(q) === -1) { return false; }
      return true;
    });
    if (state.sort === 'units') {
      list.sort(function (a, b) { return pUnits(b, m) - pUnits(a, m); });
    } else if (state.sort === 'value') {
      list.sort(function (a, b) { return pValue(b, m) - pValue(a, m) || pUnits(b, m) - pUnits(a, m); });
    } else {
      list.sort(function (a, b) { return (b.hasPhoto ? 1 : 0) - (a.hasPhoto ? 1 : 0) || pUnits(b, 'all') - pUnits(a, 'all'); });
    }
    return list;
  }
  var UNIT_LABEL = { all: 'units available', now: 'units in stock now', soon: 'units arriving within 2 weeks' };
  function addLabel(p) {
    var k = inQuoteCount(p), all = p.lines.length;
    if (k === all) { return 'Added to quote'; }
    if (k > 0) { return k + ' of ' + all + ' added'; }
    return all > 1 ? 'Add all ' + all + ' to quote' : 'Add to quote';
  }
  function card(p) {
    var line = shownLine(p), multi = p.lines.length > 1;
    var k = inQuoteCount(p);
    var photo = line.photo
      ? '<button type="button" class="card-photo" data-open="' + p.id + '" aria-label="Larger photo and details: ' + esc(p.name) + '">' +
        '<img src="' + esc(line.photo) + '" alt="' + esc(p.name + (line.style ? ', ' + line.style : '')) + '" loading="lazy" decoding="async"></button>'
      : '<button type="button" class="card-photo ph" data-open="' + p.id + '" aria-label="Details: ' + esc(p.name) + '">' + BOX_SVG +
        '<span>Photo on request</span></button>';
    var thumbs = '';
    if (multi) {
      var withPhoto = p.lines.filter(function (i) { return i.photo; });
      if (withPhoto.length > 1) {
        var show = withPhoto.slice(0, 4);
        if (show.indexOf(line) === -1 && line.photo) { show[show.length - 1] = line; }
        var rest = p.lines.length - show.length;
        thumbs = '<div class="card-thumbs">' + show.map(function (i) { return thumb(i, line); }).join('') +
          (rest > 0 ? '<button type="button" class="thumb thumb-more" data-open="' + p.id + '" aria-label="See all ' + p.lines.length +
            ' colors or styles">+' + rest + '</button>' : '') + '</div>';
      }
    }
    var sub = multi
      ? '<p class="card-style">' + optionsLabel(p) + '</p><p class="card-variant">Shown: <b>' + esc(line.style || line.sku) + '</b>, ' +
        n(unitsFor(line, state.avail)) + ' units</p>'
      : (line.style ? '<p class="card-style">' + esc(line.style) + '</p>' : '') +
        '<p class="card-sku">Item # ' + esc(line.sku) + (line.carton ? ', ' + line.carton + ' per carton' : '') + '</p>';
    var price = p.retail
      ? '<p class="card-price"><b>' + money(p.retail) + '</b> <span>market retail</span></p>'
      : '<p class="card-price none">Market price on request</p>';
    var now = pUnits(p, 'now'), soon = pUnits(p, 'soon');
    return '<article class="card">' + photo + thumbs + '<div class="card-body">' +
      '<h3 class="card-name"><button type="button" data-open="' + p.id + '">' + esc(p.name) + '</button></h3>' + sub +
      '<div class="card-stock"><p class="card-units">' + n(pUnits(p, state.avail)) + ' <small>' + UNIT_LABEL[state.avail] + '</small></p>' +
      '<p class="card-split"><span class="in">' + n(now) + ' in stock</span>, <span class="wk">' + n(soon) + ' in 2 weeks</span></p></div>' +
      price +
      '<button type="button" class="btn ' + (k ? 'btn-line' : 'btn-solid') + '" data-add-p="' + p.id + '" aria-pressed="' + (k === p.lines.length) + '">' +
      addLabel(p) + '</button></div></article>';
  }
  function renderGrid() {
    var list = filtered();
    var shown = list.slice(0, state.shown);
    $('catalogTitle').textContent = state.cat || 'All products';
    var chip = state.q.trim()
      ? '<span class="chip">Search: ' + esc(state.q.trim()) + '<button type="button" id="clearSearch" aria-label="Clear search">Clear</button></span>' : '';
    $('resultCount').innerHTML = list.length + (list.length === 1 ? ' product' : ' products') +
      (list.length > shown.length ? ', showing ' + shown.length : '') + chip;
    $('grid').innerHTML = shown.length ? shown.map(card).join('')
      : '<div class="empty"><p>No products match these filters.</p><button type="button" class="btn btn-line" id="emptyClear">Clear all filters</button></div>';
    $('showMore').hidden = list.length <= shown.length;
    if (!$('showMore').hidden) { $('showMore').textContent = 'Show ' + Math.min(PAGE, list.length - shown.length) + ' more products'; }
  }
  function clearFilters() {
    state.q = ''; state.avail = 'all'; state.photo = false; state.sort = 'featured';
    $('q').value = ''; $('hasPhoto').checked = false; $('sort').value = 'featured';
    document.querySelector('input[name="avail"][value="all"]').checked = true;
    setCategory('', false);
  }
  function toggleProduct(p) {
    if (inQuoteCount(p) === p.lines.length) {
      p.lines.forEach(function (i) { delete quote.items[i.sku]; });
    } else {
      p.lines.forEach(function (i) { if (!quote.items[i.sku]) { quote.items[i.sku] = total(i); } });
    }
    quoteChanged();
  }
  $('catFilter').addEventListener('change', function (e) { if (e.target.name === 'cat') { setCategory(e.target.value, false); } });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="avail"]'), function (r) {
    r.addEventListener('change', function () { state.avail = r.value; state.shown = PAGE; renderGrid(); });
  });
  $('hasPhoto').addEventListener('change', function (e) { state.photo = e.target.checked; state.shown = PAGE; renderGrid(); });
  $('sort').addEventListener('change', function (e) { state.sort = e.target.value; state.shown = PAGE; renderGrid(); });
  $('showMore').addEventListener('click', function () { state.shown += PAGE; renderGrid(); });
  $('clearFilters').addEventListener('click', clearFilters);
  $('catalog').addEventListener('click', function (e) {
    if (e.target.id === 'emptyClear') { clearFilters(); return; }
    if (e.target.id === 'clearSearch') { state.q = ''; $('q').value = ''; state.shown = PAGE; renderGrid(); return; }
    var pick = e.target.closest('[data-pick]'), open = e.target.closest('[data-open]'), add = e.target.closest('[data-add-p]');
    if (pick) {
      var line = bySku[pick.dataset.pick];
      picked[byName[line.name].id] = line.sku;
      keepFocus(renderGrid);
    } else if (open) {
      openDetail(parseInt(open.dataset.open, 10));
    } else if (add) {
      toggleProduct(PRODUCTS[parseInt(add.dataset.addP, 10)]);
    }
  });
  var searchTimer = null;
  $('q').addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { state.q = $('q').value; state.shown = PAGE; renderGrid(); }, 140);
  });
  $('searchForm').addEventListener('submit', function (e) {
    e.preventDefault();
    clearTimeout(searchTimer);
    state.q = $('q').value; state.shown = PAGE; renderGrid();
    $('catalog').scrollIntoView();
  });
  if (window.matchMedia && window.matchMedia('(max-width: 920px)').matches) { $('filtersBox').open = false; }

  /* ---------- product detail: larger photo and every color ---------- */
  var detailId = null;
  function renderDetail() {
    if (detailId === null) { return; }
    var p = PRODUCTS[detailId], line = shownLine(p), multi = p.lines.length > 1;
    var k = inQuoteCount(p), units = pUnits(p, 'all');
    $('detailTitle').textContent = p.name;
    var photo = line.photo
      ? '<div class="detail-photo"><img src="' + esc(bigPhoto(line.photo)) + '" data-small="' + esc(line.photo) + '" onerror="this.onerror=null;this.src=this.dataset.small" alt="' + esc(p.name + (line.style ? ', ' + line.style : '')) + ', warehouse photo"></div>'
      : '<div class="detail-photo ph">' + BOX_SVG + '<span>Photo on request</span></div>';
    var withPhoto = p.lines.filter(function (i) { return i.photo; });
    var thumbs = withPhoto.length > 1
      ? '<div class="detail-thumbs">' + withPhoto.map(function (i) { return thumb(i, line); }).join('') + '</div>' : '';
    var figs = '<div><b>' + n(units) + '</b><span>units available</span></div>' +
      (p.retail ? '<div><b>' + money(p.retail) + '</b><span>market retail per unit</span></div>' +
        '<div><b>' + money0(units * p.retail) + '</b><span>market retail value</span></div>' : '');
    var rows = p.lines.map(function (i) {
      var inQ = !!quote.items[i.sku];
      var label = esc(i.style || 'One style');
      return '<tr' + (i === line ? ' class="is-shown"' : '') + '><td>' +
        (multi && i.photo ? '<button type="button" class="v-pick" data-pick="' + esc(i.sku) + '">' + label + '</button>' : label) + '</td>' +
        '<td>' + esc(i.sku) + '</td><td class="n">' + n(i.now) + '</td><td class="n">' + n(i.soon) + '</td>' +
        '<td class="n">' + (i.carton ? i.carton : 'To be confirmed') + '</td>' +
        '<td class="n"><button type="button" class="btn ' + (inQ ? 'btn-line' : 'btn-solid') + '" data-add="' + esc(i.sku) + '" aria-pressed="' + inQ +
        '" aria-label="' + (inQ ? 'Remove ' : 'Add ') + esc(i.style || i.sku) + '">' + (inQ ? 'Added' : 'Add') + '</button></td></tr>';
    }).join('');
    $('detailBody').innerHTML = '<div class="detail-main"><div>' + photo +
      (multi ? '<p class="detail-shown">Shown: ' + esc(line.style || line.sku) + ', item # ' + esc(line.sku) + '</p>' : '') + thumbs + '</div>' +
      '<div><p class="detail-cat">' + esc(p.cat) + (multi ? ', ' + optionsLabel(p) : '') + '</p>' +
      '<div class="detail-figs">' + figs + '</div>' +
      '<p class="detail-note">' + n(pUnits(p, 'now')) + ' in the warehouse now, ' + n(pUnits(p, 'soon')) + ' arriving within 2 weeks.' +
      (p.retail ? '' : ' Market price on request.') + ' FOB Los Angeles, sold as-is.</p>' +
      '<div class="detail-actions"><button type="button" class="btn ' + (k ? 'btn-line' : 'btn-solid') + '" data-add-p="' + p.id + '" aria-pressed="' +
      (k === p.lines.length) + '">' + addLabel(p) + '</button>' +
      '<button type="button" class="btn btn-line" id="detailQuote">Open quote list</button></div></div></div>' +
      '<div class="detail-table"><table><thead><tr><th scope="col">Color or style</th><th scope="col">Item #</th><th scope="col" class="n">In stock</th>' +
      '<th scope="col" class="n">In 2 weeks</th><th scope="col" class="n">Per carton</th><th scope="col" class="n">Quote</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }
  function openDetail(id) {
    detailId = id;
    renderDetail();
    var d = $('detail');
    if (typeof d.showModal === 'function') { if (!d.open) { d.showModal(); } } else { d.setAttribute('open', ''); }
    $('detailBody').scrollTop = 0;
  }
  function closeDetail() {
    var d = $('detail');
    if (typeof d.close === 'function') { if (d.open) { d.close(); } } else { d.removeAttribute('open'); }
  }
  $('detail').addEventListener('close', function () { detailId = null; });
  $('detailClose').addEventListener('click', closeDetail);
  $('detail').addEventListener('click', function (e) {
    if (e.target === $('detail')) { closeDetail(); return; }
    if (e.target.id === 'detailQuote') { closeDetail(); openDrawer(); return; }
    var pick = e.target.closest('[data-pick]'), add = e.target.closest('[data-add]'), addP = e.target.closest('[data-add-p]');
    if (pick) {
      picked[detailId] = pick.dataset.pick;
      keepFocus(function () { renderDetail(); renderGrid(); });
    } else if (add) {
      var sku = add.dataset.add;
      if (quote.items[sku]) { delete quote.items[sku]; } else { quote.items[sku] = total(bySku[sku]); }
      quoteChanged();
    } else if (addP) {
      toggleProduct(PRODUCTS[parseInt(addP.dataset.addP, 10)]);
    }
  });

  /* ---------- mixed lots ---------- */
  function lotCard(l) {
    var inQuote = !!quote.lots[l.no];
    return '<article class="lot"><div class="lot-tag"><span>Lot</span><b>' + l.no + '</b></div>' +
      '<div><h3>' + esc(l.name) + '</h3><p class="lot-meta">' + l.skus + ' SKUs, ' + n(l.units) + ' units</p></div>' +
      '<p class="lot-main">Includes ' + esc(l.main) + '.</p>' +
      '<div class="lot-rest"><details data-lot="' + l.no + '"><summary>See all ' + l.skus + ' items in this lot</summary>' +
      '<div class="table-scroll"></div></details>' +
      '<div class="lot-actions"><span class="lot-price">Sold whole. Lot price on request.</span>' +
      '<button type="button" class="btn ' + (inQuote ? 'btn-line' : 'btn-solid') + '" data-lot-add="' + l.no + '" aria-pressed="' + inQuote + '">' +
      (inQuote ? 'Added to quote' : 'Add lot to quote') + '</button></div></div></article>';
  }
  function renderLots() {
    var open = {};
    Array.prototype.forEach.call(document.querySelectorAll('#lotGrid details[open]'), function (d) { open[d.dataset.lot] = true; });
    $('lotGrid').innerHTML = LOTS.map(lotCard).join('');
    Object.keys(open).forEach(function (no) {
      var d = document.querySelector('#lotGrid details[data-lot="' + no + '"]');
      if (d) { d.open = true; fillLot(d); }
    });
  }
  function fillLot(d) {
    var box = d.querySelector('.table-scroll');
    if (box.firstChild) { return; }
    var l = byLot[d.dataset.lot];
    box.innerHTML = '<table><thead><tr><th scope="col">Item #</th><th scope="col">Description</th><th scope="col">Color or style</th>' +
      '<th scope="col" class="n">Qty</th></tr></thead><tbody>' + l.items.map(function (r) {
        return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td class="n">' + n(r[3]) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  $('lotGrid').addEventListener('toggle', function (e) {
    if (e.target.matches && e.target.matches('details[data-lot]') && e.target.open) { fillLot(e.target); }
  }, true);
  $('lotGrid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-lot-add]');
    if (!b) { return; }
    var no = b.dataset.lotAdd;
    if (quote.lots[no]) { delete quote.lots[no]; } else { quote.lots[no] = true; }
    quoteChanged();
  });

  /* ---------- quote list ---------- */
  function quoteLines() { return Object.keys(quote.items).length + Object.keys(quote.lots).length; }
  function quoteUnits() {
    return Object.keys(quote.items).reduce(function (s, k) { return s + quote.items[k]; }, 0) +
      Object.keys(quote.lots).reduce(function (s, k) { return s + byLot[k].units; }, 0);
  }
  function quoteText() {
    var skus = Object.keys(quote.items), lots = Object.keys(quote.lots);
    var out = ['Quote request for USpeed Wholesale', 'Stock list dated ' + META.offerDate];
    var company = $('buyerCompany').value.trim(), notes = $('buyerNotes').value.trim();
    if (company) { out.push('Company: ' + company); }
    out.push('');
    if (skus.length) {
      out.push('Items (' + skus.length + (skus.length === 1 ? ' line' : ' lines') + ')');
      skus.forEach(function (sku, k) {
        var i = bySku[sku], q = quote.items[sku];
        out.push((k + 1) + '. ' + sku + ' | ' + i.name + (i.style ? ', ' + i.style : '') + ' | Qty ' + n(q) +
          (q === total(i) ? ' (whole line)' : ' of ' + n(total(i))));
      });
      out.push('');
    }
    if (lots.length) {
      out.push('Mixed lots, whole lot');
      lots.forEach(function (no) {
        var l = byLot[no];
        out.push('Lot ' + l.no + ' | ' + l.name + ' | ' + l.skus + ' SKUs, ' + n(l.units) + ' units');
      });
      out.push('');
    }
    out.push('Total: ' + quoteLines() + (quoteLines() === 1 ? ' line, ' : ' lines, ') + n(quoteUnits()) + ' units');
    out.push('Terms understood: FOB Los Angeles, as-is, buyer arranges freight.');
    if (notes) { out.push('Notes: ' + notes); }
    out.push('', 'Please confirm availability and send pricing.');
    return out.join('\n');
  }
  function mailHref(body) {
    var subject = 'Quote request: ' + quoteLines() + (quoteLines() === 1 ? ' line, ' : ' lines, ') + n(quoteUnits()) + ' units';
    return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }
  function renderDrawer() {
    var skus = Object.keys(quote.items), lots = Object.keys(quote.lots);
    var empty = !skus.length && !lots.length;
    var rows = skus.map(function (sku) {
      var i = bySku[sku];
      return '<div class="q-row"><div><p class="q-name">' + esc(i.name) + '</p><p class="q-sub">' + esc((i.style ? i.style + ', ' : '') + 'Item # ' + sku) + '</p>' +
        '<label class="q-qty">Qty <input type="number" inputmode="numeric" min="1" max="' + total(i) + '" step="1" value="' + quote.items[sku] +
        '" data-qty="' + esc(sku) + '"> of ' + n(total(i)) + ' units</label></div>' +
        '<button type="button" class="q-remove" data-remove="' + esc(sku) + '">Remove</button></div>';
    }).concat(lots.map(function (no) {
      var l = byLot[no];
      return '<div class="q-row"><div><p class="q-name">Lot ' + l.no + ': ' + esc(l.name) + '</p><p class="q-sub">' + l.skus + ' SKUs, ' + n(l.units) +
        ' units, sold whole</p></div><button type="button" class="q-remove" data-remove-lot="' + l.no + '">Remove</button></div>';
    }));
    $('drawerBody').innerHTML = empty
      ? '<div class="q-empty"><strong>Your quote list is empty.</strong>Use "Add to quote" on any product or mixed lot, then send the list to ' + esc(EMAIL) + '.</div>'
      : rows.join('');
    var value = skus.reduce(function (s, sku) { return s + (bySku[sku].retail ? quote.items[sku] * bySku[sku].retail : 0); }, 0);
    $('drawerTotals').innerHTML = '<dt>Lines</dt><dd>' + quoteLines() + '</dd><dt>Units</dt><dd>' + n(quoteUnits()) + '</dd>' +
      (value ? '<dt>Market retail value, priced lines</dt><dd>' + money0(value) + '</dd>' : '');
    $('copyQuote').disabled = empty;
    $('mailQuote').setAttribute('aria-disabled', String(empty));
    $('clearQuote').hidden = empty;
    updateMail();
  }
  var MAIL_LIMIT = 1800;
  function updateMail() {
    var text = quoteText();
    var href = mailHref(text);
    $('mailQuote').dataset.long = href.length > MAIL_LIMIT ? '1' : '';
    if (href.length > MAIL_LIMIT) {
      href = mailHref('Quote request for USpeed Wholesale\n' + quoteLines() + ' lines, ' + n(quoteUnits()) +
        ' units.\n\n[Paste the item list here. It was copied to your clipboard.]\n');
    }
    $('mailQuote').href = href;
  }
  function quoteChanged() {
    saveQuote();
    var c = quoteLines();
    $('quoteCount').textContent = c;
    $('quoteCountText').textContent = c + (c === 1 ? ' line' : ' lines') + ' in quote list';
    keepFocus(function () { renderGrid(); renderLots(); renderDrawer(); renderDetail(); });
    if (!$('drawer').hidden && !$('drawer').contains(document.activeElement)) { $('closeQuote').focus(); }
  }
  var FOCUS_KEYS = ['pick', 'addP', 'open', 'add', 'lotAdd', 'remove', 'removeLot', 'qty'];
  var FOCUS_ROOTS = ['detail', 'drawer', 'lotGrid', 'grid'];
  function keepFocus(fn) {
    /* lists are redrawn as HTML; put keyboard focus back on the control that was used */
    var el = document.activeElement, key = null, val = null, root = null;
    if (el && el.dataset) {
      FOCUS_KEYS.forEach(function (k) { if (key === null && el.dataset[k] !== undefined) { key = k; val = el.dataset[k]; } });
      FOCUS_ROOTS.forEach(function (r) { if (root === null && $(r).contains(el)) { root = r; } });
    }
    fn();
    if (key === null || root === null) { return; }
    var attr = 'data-' + key.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); });
    var again = $(root).querySelector('[' + attr + '="' + String(val).replace(/["\\]/g, '\\$&') + '"]');
    if (again) { again.focus({ preventScroll: true }); }
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) { return navigator.clipboard.writeText(text); }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) { resolve(); } else { reject(new Error('copy failed')); }
    });
  }
  function status(msg) { $('drawerStatus').textContent = msg; }
  $('copyQuote').addEventListener('click', function () {
    copyText(quoteText()).then(function () {
      status('Copied. Paste it into an email to ' + EMAIL + '.');
    }, function () {
      status('Could not copy automatically. Use the email button instead.');
    });
  });
  $('mailQuote').addEventListener('click', function (e) {
    if (!quoteLines()) { e.preventDefault(); status('Add at least one item first.'); return; }
    if ($('mailQuote').dataset.long) {
      copyText(quoteText()).then(function () {
        status('Long list: the items were copied. Paste them into the email that opens.');
      }, function () { status('Long list: use "Copy quote request", then paste it into the email.'); });
    } else {
      status('Opening your email app.');
    }
  });
  $('buyerCompany').addEventListener('input', updateMail);
  $('buyerNotes').addEventListener('input', updateMail);
  $('clearQuote').addEventListener('click', function () { quote.items = {}; quote.lots = {}; status(''); quoteChanged(); });
  $('drawerBody').addEventListener('click', function (e) {
    var r = e.target.closest('[data-remove]'), rl = e.target.closest('[data-remove-lot]');
    if (r) { delete quote.items[r.dataset.remove]; quoteChanged(); }
    if (rl) { delete quote.lots[rl.dataset.removeLot]; quoteChanged(); }
  });
  $('drawerBody').addEventListener('change', function (e) {
    var sku = e.target.dataset && e.target.dataset.qty;
    if (!sku) { return; }
    var v = parseInt(e.target.value, 10);
    if (!(v >= 1)) { v = 1; }
    quote.items[sku] = Math.min(total(bySku[sku]), v);
    quoteChanged();
  });

  var lastFocus = null;
  function openDrawer(msg) {
    lastFocus = document.activeElement;
    $('drawer').hidden = false; $('scrim').hidden = false;
    document.body.classList.add('drawer-open');
    status(msg || '');
    $('closeQuote').focus();
  }
  function closeDrawer() {
    $('drawer').hidden = true; $('scrim').hidden = true;
    document.body.classList.remove('drawer-open');
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { lastFocus.focus(); } else { $('openQuote').focus(); }
  }
  $('openQuote').addEventListener('click', function () { openDrawer(); });
  $('closeQuote').addEventListener('click', closeDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!$('drawer').hidden) { closeDrawer(); } else if ($('catMenu').open) { $('catMenu').open = false; }
      return;
    }
    if (e.key === 'Tab' && !$('drawer').hidden) {
      var f = Array.prototype.filter.call($('drawer').querySelectorAll('button, a[href], input, textarea'), function (el) {
        return !el.disabled && !el.hidden && el.offsetParent !== null;
      });
      if (!f.length) { return; }
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  /* ---------- first paint ---------- */
  renderLots();
  quoteChanged();
})();
