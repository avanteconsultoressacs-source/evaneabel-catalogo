/**
 * EVANEABEL — Beauty Cosmetic
 * Controlador Principal de UI, Animaciones y Flujos de Inventario (S/)
 */
(function (global) {
  'use strict';

  var Store = global.EvaneabelStore;
  var Seed = global.EVANEABEL_SEED;

  var WHATSAPP_NUMBER = ''; // Ej: '51999888777' (se deja vacío hasta confirmar número real)

  var state = {
    theme: 'atelier',
    appMode: 'catalog',
    viewMode: 'editorial',
    snow: false,
    category: 'all',
    itemType: 'all',
    status: 'all',
    avail: 'all',
    search: '',
    sort: 'featured',
    selectedShades: {},
    activeDetailId: null
  };

  var animatedValues = {
    skus: 0,
    units: 0,
    retailValue: 0,
    alerts: 0
  };

  var revealObserver = null;

  /* ---------------- UTILIDADES ---------------- */
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    var num = Number(amount) || 0;
    try {
      var formatted = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: num % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2
      }).format(num);
      return 'S/ ' + formatted;
    } catch (e) {
      return 'S/ ' + num.toFixed(2);
    }
  }

  function formatDisplayPrice(product) {
    if (product.itemType === 'regalo' && product.price <= 0) {
      return 'Cortesía';
    }
    return formatMoney(product.price);
  }

  function formatDateTime(iso) {
    try {
      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(iso));
    } catch (e) {
      return iso;
    }
  }

  function showToast(message, isError) {
    var stack = $('toast-stack');
    if (!stack) return;
    var el = document.createElement('div');
    el.className = 'toast' + (isError ? ' is-error' : '');
    el.innerHTML = '<span>' + escapeHtml(message) + '</span>' +
      '<button type="button" aria-label="Cerrar aviso" style="opacity:.75;font-size:.85rem;">✕</button>';
    el.querySelector('button').addEventListener('click', function () {
      el.remove();
    });
    stack.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) {
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        el.style.transition = 'all 0.25s ease';
        setTimeout(function () { el.remove(); }, 260);
      }
    }, 3400);
  }

  function animateNumber(el, fromVal, toVal, formatter) {
    if (!el) return;
    var reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || fromVal === toVal) {
      el.textContent = formatter ? formatter(toVal) : String(Math.round(toVal));
      return;
    }
    var duration = 520;
    var start = null;
    function step(ts) {
      if (!start) start = ts;
      var progress = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      var current = fromVal + (toVal - fromVal) * eased;
      el.textContent = formatter ? formatter(current) : String(Math.round(current));
      if (progress < 1) {
        global.requestAnimationFrame(step);
      } else {
        el.textContent = formatter ? formatter(toVal) : String(Math.round(toVal));
      }
    }
    global.requestAnimationFrame(step);
  }

  /* ---------------- REVEAL OBSERVER ---------------- */
  function setupRevealObserver() {
    var items = document.querySelectorAll('.reveal:not(.is-visible)');
    if (!('IntersectionObserver' in global)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    }
    items.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---------------- TEMA, MODO & VISTA ---------------- */
  function applyTheme(theme, persist) {
    state.theme = theme === 'nocturne' ? 'nocturne' : 'atelier';
    document.documentElement.setAttribute('data-theme', state.theme);
    var moon = $('icon-moon');
    var sun = $('icon-sun');
    if (moon && sun) {
      moon.style.display = state.theme === 'atelier' ? 'block' : 'none';
      sun.style.display = state.theme === 'nocturne' ? 'block' : 'none';
    }
    if (global.EvaneabelSnow) global.EvaneabelSnow.setTheme(state.theme);
    if (persist) Store.savePrefs({ theme: state.theme });
  }

  function applySnow(enabled, persist) {
    state.snow = Boolean(enabled);
    var btn = $('btn-toggle-snow');
    if (btn) {
      btn.classList.toggle('is-active', state.snow);
      btn.setAttribute('aria-pressed', state.snow ? 'true' : 'false');
      var label = state.snow ? 'Desactivar efecto nieve' : 'Activar efecto nieve';
      btn.setAttribute('title', label);
      btn.setAttribute('aria-label', label);
    }
    if (global.EvaneabelSnow) {
      global.EvaneabelSnow.setTheme(state.theme);
      global.EvaneabelSnow.setActive(state.snow);
    }
    if (persist) Store.savePrefs({ snow: state.snow });
  }

  function getImmediateInventoryImages() {
    var map = {};
    Store.getProducts('inventory').forEach(function (invItem) {
      if (invItem.image && Number(invItem.stock) > 0) {
        map[invItem.image] = true;
      }
    });
    return map;
  }

  function isCatalogImmediate(product, immMap) {
    return Boolean(immMap && product && immMap[product.image]);
  }

  function applyAppMode(mode, persist) {
    state.appMode = mode === 'inventory' ? 'inventory' : 'catalog';
    state.category = 'all';
    state.itemType = 'all';
    state.status = 'all';
    state.avail = 'all';

    document.body.setAttribute('data-app-mode', state.appMode);
    var sw = $('mode-switch');
    if (sw) sw.setAttribute('data-active', state.appMode);

    document.querySelectorAll('[data-set-mode]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-set-mode') === state.appMode);
    });

    if (persist) Store.savePrefs({ appMode: state.appMode });
    renderKPIs();
    renderCatalog();
    if (state.activeDetailId) openDetailDrawer(state.activeDetailId);
  }

  function applyViewMode(view, persist) {
    state.viewMode = view === 'vault' ? 'vault' : 'editorial';
    var edBtn = $('view-editorial-btn');
    var vBtn = $('view-vault-btn');
    if (edBtn) edBtn.classList.toggle('is-active', state.viewMode === 'editorial');
    if (vBtn) vBtn.classList.toggle('is-active', state.viewMode === 'vault');
    if (persist) Store.savePrefs({ viewMode: state.viewMode });
    renderCatalog();
  }

  /* ---------------- RENDER: KPIs & HERO ---------------- */
  function renderKPIs() {
    var scope = state.appMode;
    var m = Store.getMetrics(scope);

    animateNumber($('kpi-skus'), animatedValues.skus, m.totalSkus);
    animateNumber($('kpi-units'), animatedValues.units, m.totalUnits);
    animateNumber($('kpi-value'), animatedValues.retailValue, m.retailValue, function (v) {
      return formatMoney(Math.round(v));
    });
    animateNumber($('kpi-alerts'), animatedValues.alerts, m.alertCount);

    animatedValues = {
      skus: m.totalSkus,
      units: m.totalUnits,
      retailValue: m.retailValue,
      alerts: m.alertCount
    };

    var skusBadge = $('kpi-skus-badge');
    var skusSub = $('kpi-skus-sub');
    if (skusBadge) {
      skusBadge.textContent = scope === 'inventory'
        ? (m.productCount + ' Prod · ' + m.giftCount + ' Regalos')
        : (Seed.catalogCategories.length + ' Líneas');
    }
    if (skusSub) {
      skusSub.textContent = scope === 'inventory'
        ? 'Inventario real y obsequios VIP en bóveda'
        : 'Fórmulas registradas en catálogo público';
    }

    var healthBadge = $('kpi-health-badge');
    var healthBar = $('kpi-health-bar');
    if (healthBadge) {
      healthBadge.textContent = m.healthPct + '% Óptimo';
      healthBadge.className = 'kpi-badge tabular ' + (m.healthPct >= 75 ? 'is-ok' : 'is-alert');
    }
    if (healthBar) {
      healthBar.style.width = m.healthPct + '%';
    }

    var marginBadge = $('kpi-margin-badge');
    var valueSub = $('kpi-value-sub');
    if (marginBadge) {
      marginBadge.textContent = 'Margen ' + Math.round(m.avgMargin) + '%';
    }
    if (valueSub) {
      valueSub.textContent = scope === 'inventory'
        ? ('Inversión: ' + formatMoney(m.costValue) + ' · Utilidad est.: ' + formatMoney(m.potentialProfit))
        : 'Valoración total PVP en colección';
    }

    var alertPill = $('kpi-alert-pill');
    var alertsSub = $('kpi-alerts-sub');
    if (alertPill) {
      alertPill.textContent = m.alertCount > 0 ? (m.outOfStockCount + ' agot · ' + m.lowStockCount + ' bajo') : 'Todo cubierto';
      alertPill.className = 'kpi-badge ' + (m.alertCount > 0 ? 'is-alert' : 'is-ok');
    }
    if (alertsSub) {
      alertsSub.textContent = m.alertCount > 0
        ? 'Clic para filtrar referencias prioritarias'
        : 'Todas las referencias superan el mínimo';
    }

    // Hero live counters (commercial on Catalog, live vault on Inventory)
    var immMap = getImmediateInventoryImages();
    var catalogProds = Store.getProducts('catalog');
    var immCount = catalogProds.filter(function (p) { return isCatalogImmediate(p, immMap); }).length;

    if ($('cat-kpi-count')) $('cat-kpi-count').textContent = catalogProds.length;
    if ($('cat-kpi-immediate')) $('cat-kpi-immediate').textContent = immCount;

    var floatingKicker = $('hero-floating-kicker');
    var floatingTitle = $('hero-vault-status');
    var floatingSub = $('hero-vault-sub');

    if (scope === 'catalog') {
      if ($('hero-stat-skus')) $('hero-stat-skus').textContent = m.totalSkus;
      if ($('hero-stat-skus-label')) $('hero-stat-skus-label').textContent = 'Fórmulas Oficiales';
      if ($('hero-stat-units')) $('hero-stat-units').textContent = Seed.catalogCategories.length;
      if ($('hero-stat-units-label')) $('hero-stat-units-label').textContent = 'Líneas Frezyderm';
      if ($('hero-stat-health')) $('hero-stat-health').textContent = immCount;
      if ($('hero-stat-health-label')) $('hero-stat-health-label').textContent = 'Entrega Inmediata';
      if (floatingKicker) floatingKicker.textContent = 'Catálogo Oficial 2026';
      if (floatingTitle) floatingTitle.textContent = 'Frezyderm · ' + Seed.catalogCategories.length + ' Líneas';
      if (floatingSub) floatingSub.textContent = m.totalSkus + ' fórmulas · PVP inc. IGV (S/)';
    } else {
      if ($('hero-stat-skus')) $('hero-stat-skus').textContent = m.totalSkus;
      if ($('hero-stat-skus-label')) $('hero-stat-skus-label').textContent = 'Referencias Activas';
      if ($('hero-stat-units')) $('hero-stat-units').textContent = m.totalUnits;
      if ($('hero-stat-units-label')) $('hero-stat-units-label').textContent = 'Piezas en Bóveda';
      if ($('hero-stat-health')) $('hero-stat-health').textContent = m.healthPct + '%';
      if ($('hero-stat-health-label')) $('hero-stat-health-label').textContent = 'Salud de Stock';
      if (floatingKicker) floatingKicker.textContent = 'Bóveda en Vivo';
      if (floatingTitle) floatingTitle.textContent = m.productCount + ' productos · ' + m.giftCount + ' regalos';
      if (floatingSub) floatingSub.textContent = m.totalUnits + ' piezas listas · ' + formatMoney(m.retailValue);
    }

    renderTrayBadge();
  }

  function renderTrayBadge() {
    var tray = Store.getTray();
    var totalItems = tray.reduce(function (acc, it) { return acc + it.qty; }, 0);
    var badge = $('tray-count');
    if (badge) badge.textContent = totalItems;
  }

  /* ---------------- RENDER: CATEGORY PILLS ---------------- */
  function getActiveCategories() {
    var base = state.appMode === 'inventory' ? Seed.inventoryCategories : Seed.catalogCategories;
    var products = Store.getProducts(state.appMode);
    var list = base.slice();
    products.forEach(function (p) {
      if (p.category && list.indexOf(p.category) === -1) list.push(p.category);
    });
    return list;
  }

  function renderCategoryPills() {
    var products = Store.getProducts(state.appMode);
    var categories = getActiveCategories();
    var counts = { all: products.length };
    categories.forEach(function (cat) { counts[cat] = 0; });
    products.forEach(function (p) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });

    var container = $('category-pills');
    if (!container) return;

    var pills = [{ key: 'all', label: 'Todas' }].concat(
      categories.map(function (c) { return { key: c, label: c }; })
    );

    container.innerHTML = pills.map(function (item) {
      var active = state.category === item.key ? ' is-active' : '';
      return '<button type="button" class="pill-btn' + active + '" data-cat="' + escapeHtml(item.key) + '">' +
        '<span>' + escapeHtml(item.label) + '</span>' +
        '<span class="pill-count tabular">(' + (counts[item.key] || 0) + ')</span>' +
        '</button>';
    }).join('');
  }

  /* ---------------- FILTER & SORT ---------------- */
  function getFilteredProducts() {
    var products = Store.getProducts(state.appMode);
    var immMap = state.appMode === 'catalog' ? getImmediateInventoryImages() : null;
    var q = state.search.trim().toLowerCase();

    var filtered = products.filter(function (p) {
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (state.appMode === 'inventory' && state.itemType !== 'all' && p.itemType !== state.itemType) return false;

      if (state.appMode === 'catalog') {
        var isImm = isCatalogImmediate(p, immMap);
        if (state.avail === 'inmediata' && !isImm) return false;
        if (state.avail === 'pedido' && isImm) return false;
      } else {
        var st = Store.getStockStatus(p);
        if (state.status === 'disponible' && st !== 'disponible') return false;
        if (state.status === 'bajo' && st !== 'bajo') return false;
        if (state.status === 'agotado' && st !== 'agotado') return false;
        if (state.status === 'alertas' && st === 'disponible') return false;
      }

      if (q) {
        var haystack = [
          p.name, p.subtitle, p.sku, p.category, p.collection,
          p.batch, p.location, p.itemType, p.description, p.ingredients.join(' ')
        ].join(' ').toLowerCase();
        if (haystack.indexOf(q) === -1) return false;
      }

      return true;
    });

    filtered.sort(function (a, b) {
      switch (state.sort) {
        case 'name-asc':
          return a.name.localeCompare(b.name, 'es');
        case 'price-desc':
          return b.price - a.price;
        case 'price-asc':
          return a.price - b.price;
        case 'stock-asc':
          return a.stock - b.stock;
        case 'stock-desc':
          return b.stock - a.stock;
        case 'featured':
        default:
          if (a.featured !== b.featured) return a.featured ? -1 : 1;
          return a.sku.localeCompare(b.sku);
      }
    });

    return { filtered: filtered, total: products.length };
  }

  /* ---------------- RENDER: CATALOG (EDITORIAL OR VAULT) ---------------- */
  function renderCatalog() {
    renderCategoryPills();
    var container = $('catalog-container');
    var metaEl = $('results-meta');
    if (!container) return;

    var res = getFilteredProducts();
    var list = res.filtered;

    if (metaEl) {
      var unitNoun = state.appMode === 'inventory' ? 'referencias en bóveda' : 'fórmulas';
      metaEl.textContent = 'Mostrando ' + list.length + ' de ' + res.total + ' ' + unitNoun;
    }

    document.querySelectorAll('[data-status]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-status') === state.status);
    });

    document.querySelectorAll('[data-avail]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-avail') === state.avail);
    });

    document.querySelectorAll('[data-item-type]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-item-type') === state.itemType);
    });

    if (list.length === 0) {
      container.innerHTML =
        '<div class="empty-state reveal is-visible">' +
          '<div style="font-size:2rem;color:var(--accent-bronze);">✦</div>' +
          '<h3 class="empty-state-title">Sin referencias que coincidan</h3>' +
          '<p class="empty-state-desc">Ningún ítem coincide con los filtros o búsqueda actual. Restablece los filtros para volver a ver todo el listado.</p>' +
          '<button type="button" id="btn-reset-filters" class="btn btn-secondary btn-sm">Mostrar todo</button>' +
        '</div>';
      var resetBtn = $('btn-reset-filters');
      if (resetBtn) {
        resetBtn.addEventListener('click', clearAllFilters);
      }
      return;
    }

    if (state.viewMode === 'vault') {
      renderVaultTable(container, list);
    } else {
      renderEditorialGrid(container, list);
    }

    setupRevealObserver();
  }

  function renderEditorialGrid(container, list) {
    var isInv = state.appMode === 'inventory';
    var immMap = isInv ? null : getImmediateInventoryImages();
    var html = '<div class="editorial-grid">' + list.map(function (p, index) {
      var st = Store.getStockStatus(p);
      var isImm = !isInv && isCatalogImmediate(p, immMap);
      var badgeCls = isInv ? ('is-' + st) : (isImm ? 'is-disponible' : 'is-pedido');
      var stLabel = isInv
        ? (st === 'agotado'
            ? 'Agotado'
            : (st === 'bajo' ? ('Bajo · ' + p.stock) : (p.stock + ' uds')))
        : (isImm ? 'Entrega inmediata' : 'Bajo pedido');

      var selectedShade = state.selectedShades[p.id] || (p.shades[0] ? p.shades[0].name : '');
      var marginPct = p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
      var isGift = p.itemType === 'regalo';

      var badgeText = isGift ? 'Regalo' : p.badge;
      var badgeHtml = badgeText
        ? '<span class="editorial-tag' + (isGift ? ' is-gift' : '') + '">' + escapeHtml(badgeText) + '</span>'
        : '<span></span>';

      var shadesHtml = '';
      if (p.shades && p.shades.length) {
        shadesHtml = '<div class="card-shades">' +
          p.shades.map(function (sh) {
            var active = sh.name === selectedShade ? ' is-selected' : '';
            return '<button type="button" class="swatch-btn' + active + '" style="background:' + escapeHtml(sh.hex) + ';" ' +
              'data-action="select-shade" data-id="' + escapeHtml(p.id) + '" data-shade="' + escapeHtml(sh.name) + '" ' +
              'title="' + escapeHtml(sh.name) + '" aria-label="Tono ' + escapeHtml(sh.name) + '"></button>';
          }).join('') +
          '<span class="swatch-name">' + escapeHtml(selectedShade) + '</span>' +
        '</div>';
      }

      var hoverActionsHtml = isInv
        ? (
          '<div class="stock-stepper">' +
            '<button type="button" class="stepper-btn" data-action="stock-step" data-id="' + escapeHtml(p.id) + '" data-delta="-1" ' + (p.stock <= 0 ? 'disabled' : '') + ' aria-label="Restar 1">−</button>' +
            '<span class="stepper-val tabular">' + p.stock + '</span>' +
            '<button type="button" class="stepper-btn" data-action="stock-step" data-id="' + escapeHtml(p.id) + '" data-delta="1" aria-label="Sumar 1">+</button>' +
          '</div>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="edit-product" data-id="' + escapeHtml(p.id) + '">Editar</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="open-detail" data-id="' + escapeHtml(p.id) + '">Ficha</button>' +
          '</div>'
        )
        : (
          '<button type="button" class="btn btn-ghost btn-sm" data-action="open-detail" data-id="' + escapeHtml(p.id) + '">Ver Ficha</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="add-tray" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + '>' +
            (p.stock <= 0 ? 'Agotado' : '+ Bandeja') +
          '</button>'
        );

      var costLine = isInv
        ? '<span class="card-cost-note tabular">' +
            (isGift && p.price <= 0
              ? ('Costo cortesía: ' + formatMoney(p.cost))
              : ('Costo ' + formatMoney(p.cost) + ' · Margen ' + marginPct + '%')) +
          '</span>'
        : '';

      var footerRightHtml = isInv
        ? '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="add-tray" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + ' title="Agregar a Bandeja de despacho">+ Bandeja</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="edit-product" data-id="' + escapeHtml(p.id) + '">Editar</button>' +
          '</div>'
        : '<button type="button" class="btn btn-ghost btn-sm" data-action="add-tray" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + '>' +
            (p.stock <= 0 ? 'Sin stock' : '+ Añadir') +
          '</button>';

      return '<article class="product-card reveal" style="transition-delay:' + Math.min(index * 45, 270) + 'ms;">' +
        '<div class="card-media" data-action="open-detail" data-id="' + escapeHtml(p.id) + '">' +
          '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" loading="lazy" />' +
          '<div class="card-sheen" aria-hidden="true"></div>' +
          '<div class="card-top-badges">' +
            badgeHtml +
            '<span class="stock-badge ' + badgeCls + ' tabular"><span class="stock-dot"></span>' + escapeHtml(stLabel) + '</span>' +
          '</div>' +
          '<div class="card-hover-bar" onclick="event.stopPropagation()">' + hoverActionsHtml + '</div>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="card-meta-line">' +
            '<span>' + escapeHtml(p.sku) + '</span>' +
            '<span>' + escapeHtml(p.volume) + '</span>' +
          '</div>' +
          '<h3 class="card-title" data-action="open-detail" data-id="' + escapeHtml(p.id) + '">' + escapeHtml(p.name) + '</h3>' +
          '<p class="card-subtitle">' + escapeHtml(p.subtitle) + '</p>' +
          shadesHtml +
          '<div class="card-footer">' +
            '<div>' +
              '<span class="card-price tabular">' + formatDisplayPrice(p) + '</span>' +
              costLine +
            '</div>' +
            footerRightHtml +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('') + '</div>';

    container.innerHTML = html;
  }

  function renderVaultTable(container, list) {
    var isInv = state.appMode === 'inventory';
    var immMap = isInv ? null : getImmediateInventoryImages();
    var rows = list.map(function (p) {
      var st = Store.getStockStatus(p);
      var isImm = !isInv && isCatalogImmediate(p, immMap);
      var stLabel = isInv ? Store.getStockLabel(st) : (isImm ? 'Entrega inmediata' : 'Bajo pedido');
      var stBadgeCls = isInv ? ('is-' + st) : (isImm ? 'is-disponible' : 'is-pedido');
      var pct = Math.min(100, Math.round((p.stock / Math.max(p.maxStock, p.minStock * 2, 1)) * 100));
      var marginPct = p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
      var isGift = p.itemType === 'regalo';

      return '<tr>' +
        '<td>' +
          '<div class="vault-prod-cell">' +
            '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" class="vault-thumb" loading="lazy" data-action="open-detail" data-id="' + escapeHtml(p.id) + '" />' +
            '<div>' +
              '<div class="vault-name" data-action="open-detail" data-id="' + escapeHtml(p.id) + '">' +
                escapeHtml(p.name) +
                (isGift ? ' <span class="editorial-tag is-gift" style="margin-left:6px;padding:2px 8px;font-size:0.6rem;">Regalo</span>' : '') +
              '</div>' +
              '<div class="vault-sub">' + escapeHtml(p.collection) + ' · ' + escapeHtml(p.volume) + '</div>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td data-label="SKU &amp; Categoría">' +
          '<strong class="tabular" style="font-size:0.8rem;">' + escapeHtml(p.sku) + '</strong>' +
          '<div class="vault-sub">' + escapeHtml(p.category) + '</div>' +
        '</td>' +
        '<td data-label="Lote &amp; Bóveda">' +
          '<span class="tabular">' + escapeHtml(p.batch) + ' · ' + escapeHtml(p.expiry) + '</span>' +
          '<div class="vault-sub">' + escapeHtml(p.location) + '</div>' +
        '</td>' +
        '<td data-label="PVP &amp; Margen">' +
          '<strong class="tabular">' + formatDisplayPrice(p) + '</strong>' +
          (isInv
            ? ('<div class="vault-sub tabular">' +
                (isGift && p.price <= 0
                  ? ('Costo ' + formatMoney(p.cost))
                  : ('Costo ' + formatMoney(p.cost) + ' (' + marginPct + '%)')) +
               '</div>')
            : '') +
        '</td>' +
        '<td data-label="Existencias">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            (isInv
              ? '<div class="stock-stepper">' +
                  '<button type="button" class="stepper-btn" data-action="stock-step" data-id="' + escapeHtml(p.id) + '" data-delta="-1" ' + (p.stock <= 0 ? 'disabled' : '') + '>−</button>' +
                  '<span class="stepper-val tabular">' + p.stock + '</span>' +
                  '<button type="button" class="stepper-btn" data-action="stock-step" data-id="' + escapeHtml(p.id) + '" data-delta="1">+</button>' +
                '</div>'
              : '<span class="stock-badge ' + stBadgeCls + '"><span class="stock-dot"></span>' + escapeHtml(stLabel) + '</span>'
            ) +
          '</div>' +
          (isInv
            ? '<div class="vault-stock-meter" title="Mínimo alerta: ' + p.minStock + ' uds">' +
                '<div class="vault-stock-fill is-' + st + '" style="width:' + pct + '%;"></div>' +
              '</div>'
            : '') +
        '</td>' +
        '<td data-label="Estado">' +
          '<span class="stock-badge is-' + st + '"><span class="stock-dot"></span>' + escapeHtml(stLabel) + '</span>' +
        '</td>' +
        '<td data-label="Acciones">' +
          '<div class="vault-actions">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="open-detail" data-id="' + escapeHtml(p.id) + '">Ficha</button>' +
            (isInv
              ? '<button type="button" class="btn btn-ghost btn-sm" data-action="add-tray" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + '>+ Bandeja</button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-action="edit-product" data-id="' + escapeHtml(p.id) + '">Editar</button>'
              : '<button type="button" class="btn btn-primary btn-sm" data-action="add-tray" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + '>+ Bandeja</button>'
            ) +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<div class="vault-table-wrap reveal is-visible">' +
        '<table class="vault-table">' +
          '<thead>' +
            '<tr>' +
              '<th>Referencia</th>' +
              '<th>SKU &amp; Línea</th>' +
              '<th>Lote / Bóveda</th>' +
              '<th>Valoración</th>' +
              '<th>Existencias</th>' +
              '<th>Estado</th>' +
              '<th>Acciones</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>';
  }

  /* ---------------- DRAWER HELPERS ---------------- */
  function closeAllOverlays() {
    $('backdrop').classList.remove('is-open');
    ['detail-drawer', 'tray-drawer', 'logs-drawer'].forEach(function (id) {
      $(id).classList.remove('is-open');
    });
    $('product-modal').classList.remove('is-open');
    document.body.classList.remove('modal-open');
    state.activeDetailId = null;
  }

  function openDrawer(drawerId) {
    closeAllOverlays();
    $('backdrop').classList.add('is-open');
    $(drawerId).classList.add('is-open');
    document.body.classList.add('modal-open');
  }

  /* ---------------- DRAWER: FICHA DE ATELIER ---------------- */
  function openDetailDrawer(productId) {
    var p = Store.getProductById(productId);
    if (!p) return;
    state.activeDetailId = p.id;

    var isInv = state.appMode === 'inventory';
    var st = Store.getStockStatus(p);
    var stLabel = Store.getStockLabel(st);
    var isImm = !isInv && isCatalogImmediate(p, getImmediateInventoryImages());
    var heroBadgeCls = isInv ? ('is-' + st) : (isImm ? 'is-disponible' : 'is-pedido');
    var heroBadgeText = isInv ? (stLabel + ' · ' + p.stock + ' uds') : (isImm ? 'Entrega inmediata' : 'Bajo pedido');
    var selectedShade = state.selectedShades[p.id] || (p.shades[0] ? p.shades[0].name : '');
    var marginPct = p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;
    var isGift = p.itemType === 'regalo';
    var badgeText = isGift ? 'Regalo' : p.badge;

    var shadesHtml = '';
    if (p.shades && p.shades.length) {
      shadesHtml = '<div class="detail-block">' +
        '<div class="detail-block-title">Tono seleccionado: <strong style="color:var(--ink-primary);">' + escapeHtml(selectedShade) + '</strong></div>' +
        '<div class="card-shades">' +
          p.shades.map(function (sh) {
            var active = sh.name === selectedShade ? ' is-selected' : '';
            return '<button type="button" class="swatch-btn' + active + '" style="width:24px;height:24px;background:' + escapeHtml(sh.hex) + ';" ' +
              'data-action="select-shade-detail" data-id="' + escapeHtml(p.id) + '" data-shade="' + escapeHtml(sh.name) + '" title="' + escapeHtml(sh.name) + '"></button>';
          }).join('') +
        '</div>' +
      '</div>';
    }

    var ingredientsHtml = p.ingredients.length
      ? '<div class="detail-block">' +
          '<div class="detail-block-title">Activos &amp; Composición</div>' +
          '<div class="tag-list">' + p.ingredients.map(function (ing) {
            return '<span class="botanical-tag">' + escapeHtml(ing) + '</span>';
          }).join('') + '</div>' +
        '</div>'
      : '';

    var ledgerHtml = isInv
      ? ('<div class="ledger-box">' +
          '<div class="detail-block-title" style="margin-bottom:12px;">Trazabilidad &amp; Bóveda</div>' +
          '<div class="ledger-grid">' +
            '<div><span class="ledger-item-label">Stock Disponible</span><span class="ledger-item-val tabular">' + p.stock + ' unidades (mín. ' + p.minStock + ')</span></div>' +
            '<div><span class="ledger-item-label">Ubicación</span><span class="ledger-item-val">' + escapeHtml(p.location) + '</span></div>' +
            '<div><span class="ledger-item-label">Lote / Caducidad</span><span class="ledger-item-val tabular">' + escapeHtml(p.batch) + ' · ' + escapeHtml(p.expiry) + '</span></div>' +
            '<div><span class="ledger-item-label">' + (isGift && p.price <= 0 ? 'Costo Interno' : 'Costo / Margen') + '</span><span class="ledger-item-val tabular">' +
              (isGift && p.price <= 0 ? formatMoney(p.cost) : (formatMoney(p.cost) + ' (' + marginPct + '%)')) +
            '</span></div>' +
          '</div>' +
          '<div class="detail-block-title" style="margin-bottom:6px;">Ajuste Rápido de Inventario</div>' +
          '<div class="quick-adjust-row">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="detail-stock" data-id="' + escapeHtml(p.id) + '" data-delta="-5" ' + (p.stock <= 0 ? 'disabled' : '') + '>−5</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="detail-stock" data-id="' + escapeHtml(p.id) + '" data-delta="-1" ' + (p.stock <= 0 ? 'disabled' : '') + '>−1</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="detail-stock" data-id="' + escapeHtml(p.id) + '" data-delta="1">+1</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-action="detail-stock" data-id="' + escapeHtml(p.id) + '" data-delta="5">+5</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="detail-stock" data-id="' + escapeHtml(p.id) + '" data-delta="10">+10 Reponer</button>' +
          '</div>' +
        '</div>')
      : '';

    var bodyHtml =
      '<div class="detail-hero">' +
        '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" />' +
        '<div class="card-top-badges">' +
          (badgeText ? '<span class="editorial-tag' + (isGift ? ' is-gift' : '') + '">' + escapeHtml(badgeText) + '</span>' : '<span></span>') +
          '<span class="stock-badge ' + heroBadgeCls + '"><span class="stock-dot"></span>' + escapeHtml(heroBadgeText) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="detail-sku">' + escapeHtml(p.sku) + ' · ' + escapeHtml(p.category) + ' · ' + escapeHtml(p.volume) + '</div>' +
      '<h3 class="detail-name">' + escapeHtml(p.name) + '</h3>' +
      '<p style="color:var(--ink-secondary);margin:0;">' + escapeHtml(p.subtitle) + '</p>' +
      '<div class="detail-price-row">' +
        '<div class="detail-price tabular">' + (isGift && p.price <= 0 ? 'Cortesía VIP' : formatMoney(p.price)) + '</div>' +
        '<span style="font-size:0.8rem;color:var(--ink-muted);">' + escapeHtml(p.collection) + '</span>' +
      '</div>' +
      shadesHtml +
      '<div class="detail-block">' +
        '<div class="detail-block-title">Descripción &amp; Beneficios</div>' +
        '<p style="margin:0;font-size:0.9rem;color:var(--ink-secondary);line-height:1.68;">' + escapeHtml(p.description || 'Sin descripción adicional.') + '</p>' +
      '</div>' +
      ingredientsHtml +
      (p.ritual
        ? '<div class="detail-block">' +
            '<div class="detail-block-title">Ritual de Uso</div>' +
            '<p style="margin:0;font-size:0.88rem;color:var(--ink-secondary);line-height:1.65;">' + escapeHtml(p.ritual) + '</p>' +
          '</div>'
        : '') +
      ledgerHtml;

    var footerHtml = isInv
      ? ('<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;">' +
          '<button type="button" class="btn btn-secondary" data-action="edit-from-detail" data-id="' + escapeHtml(p.id) + '">Editar Ficha</button>' +
          '<button type="button" class="btn btn-primary" data-action="add-tray-detail" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + '>' +
            (p.stock <= 0 ? 'Temporalmente Agotado' : ('Añadir a Bandeja · ' + formatDisplayPrice(p))) +
          '</button>' +
        '</div>')
      : ('<button type="button" class="btn btn-primary" style="width:100%;" data-action="add-tray-detail" data-id="' + escapeHtml(p.id) + '" ' + (p.stock <= 0 ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + '>' +
          (p.stock <= 0 ? 'Temporalmente Agotado' : ('Añadir a Bandeja · ' + formatDisplayPrice(p))) +
        '</button>');

    $('detail-drawer-body').innerHTML = bodyHtml;
    $('detail-drawer-footer').innerHTML = footerHtml;
    openDrawer('detail-drawer');
    state.activeDetailId = p.id;
  }

  /* ---------------- DRAWER: BANDEJA DE PEDIDO ---------------- */
  function openTrayDrawer() {
    var tray = Store.getTray();
    var body = $('tray-drawer-body');
    var footer = $('tray-drawer-footer');

    if (tray.length === 0) {
      body.innerHTML =
        '<div style="text-align:center;padding:60px 18px;">' +
          '<div style="font-size:2rem;color:var(--accent-bronze);">✦</div>' +
          '<h3 style="font-family:var(--font-display);font-size:1.75rem;margin:10px 0 6px;">Tu bandeja está vacía</h3>' +
          '<p style="color:var(--ink-secondary);font-size:0.9rem;max-width:34ch;margin:0 auto;">Selecciona productos o regalos VIP para armar una cotización editorial o registrar un despacho de salida.</p>' +
        '</div>';
      footer.innerHTML = '<button type="button" class="btn btn-secondary" style="width:100%;" data-close-drawers>Seguir explorando</button>';
      openDrawer('tray-drawer');
      return;
    }

    var totalQty = 0;
    var subtotal = 0;

    var itemsHtml = tray.map(function (it) {
      var p = Store.getProductById(it.productId);
      if (!p) return '';
      totalQty += it.qty;
      var lineTotal = p.price * it.qty;
      subtotal += lineTotal;
      var isGift = p.itemType === 'regalo' && p.price <= 0;

      return '<div class="tray-item">' +
        '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" class="tray-thumb" />' +
        '<div class="tray-item-info">' +
          '<div class="tray-item-title">' + escapeHtml(p.name) + (isGift ? ' <span class="editorial-tag is-gift" style="padding:2px 7px;font-size:.58rem;">Regalo</span>' : '') + '</div>' +
          '<div class="tray-item-meta">' + escapeHtml(p.sku) + (it.shade ? ' · Tono: ' + escapeHtml(it.shade) : '') + ' · ' + (isGift ? 'Cortesía VIP' : (formatMoney(p.price) + ' c/u')) + '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
            '<div class="stock-stepper">' +
              '<button type="button" class="stepper-btn" data-action="tray-step" data-id="' + escapeHtml(p.id) + '" data-shade="' + escapeHtml(it.shade || '') + '" data-delta="-1">−</button>' +
              '<span class="stepper-val tabular">' + it.qty + '</span>' +
              '<button type="button" class="stepper-btn" data-action="tray-step" data-id="' + escapeHtml(p.id) + '" data-shade="' + escapeHtml(it.shade || '') + '" data-delta="1">+</button>' +
            '</div>' +
            '<strong class="tabular">' + (isGift ? 'Cortesía' : formatMoney(lineTotal)) + '</strong>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="icon-btn" style="width:30px;height:30px;flex-shrink:0;" data-action="tray-remove" data-id="' + escapeHtml(p.id) + '" data-shade="' + escapeHtml(it.shade || '') + '" aria-label="Quitar">✕</button>' +
      '</div>';
    }).join('');

    var isInv = state.appMode === 'inventory';
    body.innerHTML = itemsHtml +
      '<div style="margin-top:16px;">' +
        '<label for="tray-client-note" class="field-label">' + (isInv ? 'Nota / Cliente (Opcional para despacho)' : 'Nombre / Distrito (Opcional para tu consulta)') + '</label>' +
        '<input id="tray-client-note" type="text" class="field-input" placeholder="' + (isInv ? 'Ej. Clienta Sofía M. — Boutique Lima' : 'Ej. Tu nombre y distrito (opcional)') + '" />' +
      '</div>';

    footer.innerHTML = isInv
      ? ('<div class="tray-summary-row">' +
          '<span style="font-size:0.85rem;color:var(--ink-secondary);">Total selección (' + totalQty + ' piezas)</span>' +
          '<span class="tray-total tabular">' + formatMoney(subtotal) + '</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
          '<button type="button" id="btn-copy-wa" class="btn btn-secondary btn-sm">Copiar WhatsApp</button>' +
          '<button type="button" id="btn-print-tray" class="btn btn-ghost btn-sm">Imprimir / PDF</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" id="btn-clear-tray" class="btn btn-ghost btn-sm">Vaciar</button>' +
          '<button type="button" id="btn-confirm-dispatch" class="btn btn-primary" style="flex:1;">Confirmar Salida de Stock</button>' +
        '</div>')
      : ('<div class="tray-summary-row">' +
          '<span style="font-size:0.85rem;color:var(--ink-secondary);">Total estimado (' + totalQty + ' piezas)</span>' +
          '<span class="tray-total tabular">' + formatMoney(subtotal) + '</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">' +
          '<button type="button" id="btn-copy-wa" class="btn btn-secondary btn-sm">Copiar texto</button>' +
          '<button type="button" id="btn-print-tray" class="btn btn-ghost btn-sm">Imprimir / PDF</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" id="btn-clear-tray" class="btn btn-ghost btn-sm">Vaciar</button>' +
          '<button type="button" id="btn-send-wa" class="btn btn-primary" style="flex:1;">Enviar por WhatsApp</button>' +
        '</div>');

    openDrawer('tray-drawer');
  }

  function buildWhatsAppText() {
    var tray = Store.getTray();
    if (!tray.length) return '';
    var lines = ['✨ *Evaneabel Beauty Cosmetic — Pedido / Consulta*', ''];
    var total = 0;
    tray.forEach(function (it, idx) {
      var p = Store.getProductById(it.productId);
      if (!p) return;
      var sub = p.price * it.qty;
      total += sub;
      if (p.itemType === 'regalo' && p.price <= 0) {
        lines.push((idx + 1) + '. 🎁 *' + p.name + '* — ' + it.qty + ' × Cortesía VIP');
      } else {
        lines.push((idx + 1) + '. *' + p.name + '*' + (it.shade ? ' (' + it.shade + ')' : '') + ' — ' + it.qty + ' × ' + formatMoney(p.price) + ' = ' + formatMoney(sub));
      }
    });
    var noteEl = $('tray-client-note');
    var note = noteEl ? noteEl.value.trim() : '';
    lines.push('');
    lines.push('*Total estimado:* ' + formatMoney(total));
    if (note) {
      lines.push('*Cliente / Nota:* ' + note);
    }
    return lines.join('\n');
  }

  function copyTrayForWhatsApp() {
    var text = buildWhatsAppText();
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('Resumen en Soles copiado listo para WhatsApp.');
      }).catch(function () {
        showToast('No se pudo copiar automáticamente al portapapeles.', true);
      });
    } else {
      showToast('Copiado no soportado por este navegador.', true);
    }
  }

  function openWhatsAppQuote() {
    var text = buildWhatsAppText();
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    var base = WHATSAPP_NUMBER ? ('https://wa.me/' + WHATSAPP_NUMBER.replace(/\D/g, '')) : 'https://wa.me/';
    var url = base + '?text=' + encodeURIComponent(text);
    global.open(url, '_blank', 'noopener,noreferrer');
    showToast(WHATSAPP_NUMBER ? 'Abriendo chat de WhatsApp con tu selección.' : 'Abriendo WhatsApp con tu resumen listo (añade tu número cuando desees).');
  }

  /* ---------------- DRAWER: BITÁCORA ---------------- */
  function openLogsDrawer() {
    var logs = Store.getLogs();
    var body = $('logs-drawer-body');
    if (!logs.length) {
      body.innerHTML = '<p style="text-align:center;color:var(--ink-muted);padding:48px 16px;">No hay movimientos registrados todavía.</p>';
    } else {
      body.innerHTML = logs.map(function (log) {
        var deltaClass = log.delta > 0 ? 'is-pos' : (log.delta < 0 ? 'is-neg' : 'is-neutral');
        var deltaText = log.delta > 0 ? ('+' + log.delta) : (log.delta < 0 ? String(log.delta) : 'Edición');
        return '<div class="log-item">' +
          '<div>' +
            '<div style="font-weight:600;font-size:0.88rem;">' + escapeHtml(log.productName) + '</div>' +
            '<div style="font-size:0.76rem;color:var(--ink-secondary);margin:2px 0;">' + escapeHtml(log.note) + '</div>' +
            '<div style="font-size:0.72rem;color:var(--ink-muted);" class="tabular">' + escapeHtml(log.sku) + ' · ' + formatDateTime(log.timestamp) + ' · Stock final: ' + log.resultingStock + '</div>' +
          '</div>' +
          '<span class="log-delta tabular ' + deltaClass + '">' + escapeHtml(deltaText) + '</span>' +
        '</div>';
      }).join('');
    }
    openDrawer('logs-drawer');
  }

  /* ---------------- MODAL: CREAR / EDITAR PRODUCTO ---------------- */
  function populateModalCategories(scope, selectedCat) {
    var select = $('f-category');
    if (!select) return;
    var list = (scope === 'inventory' ? Seed.inventoryCategories : Seed.catalogCategories).slice();
    if (selectedCat && list.indexOf(selectedCat) === -1) list.push(selectedCat);
    select.innerHTML = list.map(function (c) {
      return '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + '</option>';
    }).join('');
    if (selectedCat) select.value = selectedCat;
  }

  function renderPresetGallery(currentImage) {
    var container = $('f-preset-gallery');
    if (!container) return;
    container.innerHTML = Seed.studioGallery.map(function (item) {
      var active = item.path === currentImage ? ' is-active' : '';
      return '<button type="button" class="preset-thumb-btn' + active + '" data-preset-img="' + escapeHtml(item.path) + '" title="' + escapeHtml(item.label) + '">' +
        '<img src="' + escapeHtml(item.path) + '" alt="' + escapeHtml(item.label) + '" />' +
      '</button>';
    }).join('');
  }

  function openProductModal(productId) {
    closeAllOverlays();
    var modal = $('product-modal');
    var form = $('product-form');
    form.reset();

    var p = productId ? Store.getProductById(productId) : null;
    $('modal-title').textContent = p ? ('Editar: ' + p.name) : 'Nueva Referencia en Bóveda';
    $('btn-delete-product').style.display = p ? 'inline-flex' : 'none';

    if (p) {
      $('f-id').value = p.id;
      $('f-scope').value = p.scope;
      $('f-itemType').value = p.itemType;
      populateModalCategories(p.scope, p.category);
      $('f-name').value = p.name;
      $('f-sku').value = p.sku;
      $('f-subtitle').value = p.subtitle;
      $('f-collection').value = p.collection;
      $('f-volume').value = p.volume;
      $('f-badge').value = p.badge || '';
      $('f-price').value = p.price;
      $('f-cost').value = p.cost;
      $('f-stock').value = p.stock;
      $('f-minStock').value = p.minStock;
      $('f-batch').value = p.batch;
      $('f-expiry').value = p.expiry;
      $('f-location').value = p.location;
      $('f-shades').value = p.shades.map(function (s) { return s.name + ':' + s.hex; }).join(', ');
      $('f-ingredients').value = p.ingredients.join(', ');
      $('f-description').value = p.description;
      $('f-ritual').value = p.ritual;
      $('f-image').value = p.image;
      $('f-img-preview').src = p.image;
      renderPresetGallery(p.image);
    } else {
      var defaultScope = state.appMode === 'inventory' ? 'inventory' : 'catalog';
      var defaultCat = defaultScope === 'inventory' ? 'Sérums' : (Seed.catalogCategories[0] || 'Protección');
      var defaultImg = defaultScope === 'inventory' ? 'assets/images/inv-demakeup.jpg' : 'assets/images/cat-velvet-face-cream.jpg';
      $('f-id').value = '';
      $('f-scope').value = defaultScope;
      $('f-itemType').value = 'producto';
      populateModalCategories(defaultScope, defaultCat);
      $('f-sku').value = Store.generateSku(defaultCat, 'producto');
      $('f-collection').value = 'Frezyderm Derma';
      $('f-volume').value = '30 ml';
      $('f-price').value = '149';
      $('f-cost').value = '88';
      $('f-stock').value = '5';
      $('f-minStock').value = '1';
      $('f-batch').value = 'L26-06A';
      $('f-expiry').value = '2028-12';
      $('f-location').value = defaultScope === 'inventory' ? 'Bóveda F-10' : 'Atelier A-05';
      $('f-image').value = defaultImg;
      $('f-img-preview').src = defaultImg;
      renderPresetGallery(defaultImg);
    }

    $('backdrop').classList.add('is-open');
    modal.classList.add('is-open');
    document.body.classList.add('modal-open');
  }

  function parseShadesInput(text) {
    return String(text || '').split(',').map(function (part) {
      var trimmed = part.trim();
      if (!trimmed) return null;
      var pieces = trimmed.split(':');
      var name = pieces[0].trim();
      var hex = pieces[1] ? pieces[1].trim() : '#DEC2AC';
      if (!/^#[0-9a-fA-F]{3,8}$/.test(hex)) hex = '#DEC2AC';
      return { name: name, hex: hex };
    }).filter(Boolean);
  }

  /* ---------------- FILTROS & EXPORTACIONES ---------------- */
  function clearAllFilters() {
    state.category = 'all';
    state.itemType = 'all';
    state.status = 'all';
    state.avail = 'all';
    state.search = '';
    var input = $('search-input');
    if (input) input.value = '';
    var clearBtn = $('btn-clear-search');
    if (clearBtn) clearBtn.classList.remove('is-visible');
    renderCatalog();
  }

  function triggerDownload(content, filename, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------------- EVENT BINDINGS ---------------- */
  function bindEvents() {
    global.addEventListener('scroll', function () {
      var header = $('site-header');
      if (header) header.classList.toggle('is-scrolled', global.scrollY > 12);
    }, { passive: true });

    document.querySelectorAll('[data-set-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-set-mode');
        applyAppMode(mode, true);
        showToast(mode === 'inventory' ? 'Inventario Bóveda en Soles (S/) activado.' : 'Catálogo Editorial público activado.');
      });
    });

    if ($('btn-hero-inventory')) {
      $('btn-hero-inventory').addEventListener('click', function () {
        applyAppMode('inventory', true);
        var target = $('boveda-kpi');
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      });
    }

    document.querySelectorAll('[data-set-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyViewMode(btn.getAttribute('data-set-view'), true);
      });
    });

    if ($('btn-toggle-theme')) {
      $('btn-toggle-theme').addEventListener('click', function () {
        applyTheme(state.theme === 'atelier' ? 'nocturne' : 'atelier', true);
      });
    }

    if ($('btn-toggle-snow')) {
      $('btn-toggle-snow').addEventListener('click', function () {
        applySnow(!state.snow, true);
        showToast(state.snow ? 'Efecto nieve invernal activado.' : 'Efecto nieve desactivado.');
      });
    }

    if ($('category-pills')) {
      $('category-pills').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cat]');
        if (!btn) return;
        state.category = btn.getAttribute('data-cat');
        renderCatalog();
      });
    }

    if ($('type-pills')) {
      $('type-pills').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-item-type]');
        if (!btn) return;
        state.itemType = btn.getAttribute('data-item-type');
        renderCatalog();
      });
    }

    if ($('catalog-avail-pills')) {
      $('catalog-avail-pills').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-avail]');
        if (!btn) return;
        state.avail = btn.getAttribute('data-avail');
        renderCatalog();
      });
    }

    if ($('cat-kpi-immediate-btn')) {
      $('cat-kpi-immediate-btn').addEventListener('click', function () {
        state.avail = state.avail === 'inmediata' ? 'all' : 'inmediata';
        renderCatalog();
        var catSec = $('catalogo');
        if (catSec) catSec.scrollIntoView({ behavior: 'smooth' });
      });
    }

    if ($('cat-kpi-tray-btn')) {
      $('cat-kpi-tray-btn').addEventListener('click', openTrayDrawer);
    }

    if ($('status-pills')) {
      $('status-pills').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-status]');
        if (!btn) return;
        state.status = btn.getAttribute('data-status');
        renderCatalog();
      });
    }

    if ($('kpi-alerts-btn')) {
      $('kpi-alerts-btn').addEventListener('click', function () {
        state.status = state.status === 'alertas' ? 'all' : 'alertas';
        renderCatalog();
        var catSec = $('catalogo');
        if (catSec) catSec.scrollIntoView({ behavior: 'smooth' });
      });
    }

    var searchTimer = null;
    var searchInput = $('search-input');
    var clearSearchBtn = $('btn-clear-search');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var val = searchInput.value;
        if (clearSearchBtn) clearSearchBtn.classList.toggle('is-visible', val.length > 0);
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.search = val;
          renderCatalog();
        }, 120);
      });
    }
    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', function () {
        searchInput.value = '';
        clearSearchBtn.classList.remove('is-visible');
        state.search = '';
        renderCatalog();
        searchInput.focus();
      });
    }
    if ($('btn-focus-search')) {
      $('btn-focus-search').addEventListener('click', function () {
        if (searchInput) {
          searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(function () { searchInput.focus(); }, 250);
        }
      });
    }

    if ($('sort-select')) {
      $('sort-select').addEventListener('change', function (e) {
        state.sort = e.target.value;
        renderCatalog();
      });
    }

    var catalogEl = $('catalog-container');
    if (catalogEl) {
      catalogEl.addEventListener('click', function (e) {
        var target = e.target.closest('[data-action]');
        if (!target) return;
        var action = target.getAttribute('data-action');
        var id = target.getAttribute('data-id');

        if (action === 'open-detail') {
          openDetailDrawer(id);
        } else if (action === 'select-shade') {
          state.selectedShades[id] = target.getAttribute('data-shade');
          renderCatalog();
        } else if (action === 'stock-step') {
          var delta = Number(target.getAttribute('data-delta'));
          var res = Store.adjustStock(id, delta);
          if (res.ok && res.changed) {
            renderKPIs();
            renderCatalog();
            showToast(res.product.name + ': stock actualizado a ' + res.product.stock + ' uds.');
          }
        } else if (action === 'add-tray') {
          var shade = state.selectedShades[id] || '';
          var addRes = Store.addToTray(id, shade, 1);
          if (addRes.ok) {
            renderTrayBadge();
            showToast('Añadido a Bandeja: ' + addRes.product.name);
          } else {
            showToast(addRes.error, true);
          }
        } else if (action === 'edit-product') {
          openProductModal(id);
        }
      });

      if (global.matchMedia && global.matchMedia('(pointer: fine)').matches) {
        catalogEl.addEventListener('mousemove', function (e) {
          var media = e.target.closest('.card-media');
          if (!media) return;
          var rect = media.getBoundingClientRect();
          media.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
          media.style.setProperty('--my', (e.clientY - rect.top) + 'px');
        });
      }
    }

    $('detail-drawer').addEventListener('click', function (e) {
      var target = e.target.closest('[data-action]');
      if (!target) return;
      var action = target.getAttribute('data-action');
      var id = target.getAttribute('data-id');

      if (action === 'select-shade-detail') {
        state.selectedShades[id] = target.getAttribute('data-shade');
        openDetailDrawer(id);
        renderCatalog();
      } else if (action === 'detail-stock') {
        var delta = Number(target.getAttribute('data-delta'));
        var res = Store.adjustStock(id, delta, delta > 0 ? 'Reposición desde Ficha' : 'Ajuste desde Ficha');
        if (res.ok && res.changed) {
          renderKPIs();
          renderCatalog();
          openDetailDrawer(id);
          showToast('Stock ajustado: ' + res.product.stock + ' unidades.');
        }
      } else if (action === 'add-tray-detail') {
        var shade = state.selectedShades[id] || '';
        var addRes = Store.addToTray(id, shade, 1);
        if (addRes.ok) {
          renderTrayBadge();
          showToast('Añadido a Bandeja: ' + addRes.product.name);
        } else {
          showToast(addRes.error, true);
        }
      } else if (action === 'edit-from-detail') {
        openProductModal(id);
      }
    });

    $('btn-open-tray').addEventListener('click', openTrayDrawer);
    $('tray-drawer').addEventListener('click', function (e) {
      var target = e.target.closest('[data-action]');
      if (target) {
        var action = target.getAttribute('data-action');
        var id = target.getAttribute('data-id');
        var shade = target.getAttribute('data-shade');
        if (action === 'tray-step') {
          var delta = Number(target.getAttribute('data-delta'));
          var res = Store.updateTrayItemQty(id, shade, delta);
          if (!res.ok && res.error) showToast(res.error, true);
          renderTrayBadge();
          openTrayDrawer();
        } else if (action === 'tray-remove') {
          Store.removeFromTray(id, shade);
          renderTrayBadge();
          openTrayDrawer();
        }
        return;
      }

      if (e.target.closest('#btn-copy-wa')) {
        copyTrayForWhatsApp();
      } else if (e.target.closest('#btn-send-wa')) {
        openWhatsAppQuote();
      } else if (e.target.closest('#btn-print-tray')) {
        if ($('print-date')) $('print-date').textContent = new Date().toLocaleDateString('es-ES', { dateStyle: 'long' });
        global.print();
      } else if (e.target.closest('#btn-clear-tray')) {
        Store.clearTray();
        renderTrayBadge();
        openTrayDrawer();
        showToast('Bandeja vaciada.');
      } else if (e.target.closest('#btn-confirm-dispatch')) {
        var noteEl = $('tray-client-note');
        var note = noteEl ? noteEl.value.trim() : '';
        var dispatchRes = Store.confirmTrayDispatch(note);
        if (dispatchRes.ok) {
          renderKPIs();
          renderCatalog();
          closeAllOverlays();
          showToast('Salida confirmada: ' + dispatchRes.dispatchedUnits + ' piezas descontadas.');
        } else {
          showToast(dispatchRes.error, true);
        }
      }
    });

    $('btn-open-logs').addEventListener('click', openLogsDrawer);
    if ($('btn-open-logs-bar')) $('btn-open-logs-bar').addEventListener('click', openLogsDrawer);
    if ($('btn-clear-logs')) {
      $('btn-clear-logs').addEventListener('click', function () {
        if (global.confirm('¿Limpiar el historial de movimientos de la bitácora?')) {
          Store.clearLogs();
          openLogsDrawer();
          showToast('Historial de bitácora limpiado.');
        }
      });
    }

    if ($('btn-new-product')) {
      $('btn-new-product').addEventListener('click', function () { openProductModal(null); });
    }
    if ($('btn-export-csv')) {
      $('btn-export-csv').addEventListener('click', function () {
        var today = new Date().toISOString().slice(0, 10);
        var scopeLabel = state.appMode === 'inventory' ? 'inventario' : 'catalogo';
        triggerDownload(Store.exportCSV(state.appMode), 'evaneabel-' + scopeLabel + '-soles-' + today + '.csv', 'text/csv;charset=utf-8;');
        showToast('Archivo CSV en Soles (S/) exportado para Excel.');
      });
    }
    if ($('btn-export-json')) {
      $('btn-export-json').addEventListener('click', function () {
        var today = new Date().toISOString().slice(0, 10);
        triggerDownload(Store.exportJSON(), 'evaneabel-respaldo-' + today + '.json', 'application/json');
        showToast('Respaldo JSON descargado.');
      });
    }
    if ($('input-import-json')) {
      $('input-import-json').addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          var res = Store.importJSON(ev.target.result);
          if (res.ok) {
            renderKPIs();
            renderCatalog();
            showToast('Se importaron ' + res.count + ' referencias correctamente.');
          } else {
            showToast(res.error, true);
          }
          e.target.value = '';
        };
        reader.readAsText(file);
      });
    }
    if ($('btn-reset-demo')) {
      $('btn-reset-demo').addEventListener('click', function () {
        if (global.confirm('¿Restaurar los datos iniciales de Evaneabel (Catálogo e Inventario real en Soles)?')) {
          Store.resetToSeed();
          renderKPIs();
          renderCatalog();
          showToast('Datos iniciales restaurados en Soles (S/).');
        }
      });
    }

    $('btn-close-modal').addEventListener('click', closeAllOverlays);
    $('btn-cancel-modal').addEventListener('click', closeAllOverlays);
    $('backdrop').addEventListener('click', closeAllOverlays);
    document.querySelectorAll('[data-close-drawers]').forEach(function (btn) {
      btn.addEventListener('click', closeAllOverlays);
    });

    $('f-scope').addEventListener('change', function () {
      var sc = $('f-scope').value;
      populateModalCategories(sc, null);
      if (!$('f-id').value) {
        $('f-sku').value = Store.generateSku($('f-category').value, $('f-itemType').value);
      }
    });

    $('f-itemType').addEventListener('change', function () {
      var tp = $('f-itemType').value;
      if (tp === 'regalo') {
        if ($('f-scope').value === 'inventory') {
          populateModalCategories('inventory', 'Regalos');
        }
        if (!$('f-id').value) {
          $('f-price').value = '0';
          $('f-badge').value = 'Regalo';
          $('f-image').value = 'assets/images/inv-gift-roller.jpg';
          $('f-img-preview').src = 'assets/images/inv-gift-roller.jpg';
          renderPresetGallery('assets/images/inv-gift-roller.jpg');
        }
      }
      if (!$('f-id').value) {
        $('f-sku').value = Store.generateSku($('f-category').value, tp);
      }
    });

    $('f-category').addEventListener('change', function () {
      if (!$('f-id').value) {
        $('f-sku').value = Store.generateSku($('f-category').value, $('f-itemType').value);
      }
    });

    $('f-preset-gallery').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-preset-img]');
      if (!btn) return;
      var path = btn.getAttribute('data-preset-img');
      $('f-image').value = path;
      $('f-img-preview').src = path;
      renderPresetGallery(path);
    });

    $('f-img-file').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      Store.compressImageFile(file, 800, 0.84).then(function (dataUrl) {
        $('f-image').value = dataUrl;
        $('f-img-preview').src = dataUrl;
        renderPresetGallery('');
        showToast('Imagen optimizada y cargada.');
      }).catch(function (err) {
        showToast(err.message || 'No se pudo cargar la imagen.', true);
      });
    });

    $('product-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var id = $('f-id').value.trim();
      var existing = id ? Store.getProductById(id) : null;

      var payload = {
        id: id || ('evb-' + Date.now()),
        scope: $('f-scope').value,
        itemType: $('f-itemType').value,
        sku: $('f-sku').value.trim(),
        name: $('f-name').value.trim(),
        subtitle: $('f-subtitle').value.trim(),
        category: $('f-category').value,
        collection: $('f-collection').value.trim() || 'Atelier Lumière',
        volume: $('f-volume').value.trim() || '30 ml',
        badge: $('f-badge').value,
        price: Number($('f-price').value) || 0,
        cost: Number($('f-cost').value) || 0,
        stock: Math.max(0, Math.round(Number($('f-stock').value) || 0)),
        minStock: Math.max(1, Math.round(Number($('f-minStock').value) || 1)),
        maxStock: existing ? existing.maxStock : Math.max(10, Number($('f-stock').value) || 10),
        batch: $('f-batch').value.trim() || 'L26-06A',
        expiry: $('f-expiry').value.trim() || '2028-12',
        location: $('f-location').value.trim() || 'Bóveda A-01',
        featured: existing ? existing.featured : true,
        image: $('f-image').value || 'assets/images/inv-demakeup.jpg',
        shades: parseShadesInput($('f-shades').value),
        ingredients: $('f-ingredients').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
        description: $('f-description').value.trim(),
        ritual: $('f-ritual').value.trim()
      };

      var saveRes = Store.saveProduct(payload);
      if (!saveRes.ok) {
        showToast(saveRes.error, true);
        return;
      }

      closeAllOverlays();
      renderKPIs();
      renderCatalog();
      showToast(saveRes.isNew ? ('Referencia creada: ' + saveRes.product.name) : ('Referencia actualizada: ' + saveRes.product.name));
    });

    $('btn-delete-product').addEventListener('click', function () {
      var id = $('f-id').value;
      if (!id) return;
      var prod = Store.getProductById(id);
      if (!prod) return;
      if (global.confirm('¿Eliminar permanentemente "' + prod.name + '" (' + prod.sku + ') del inventario?')) {
        var res = Store.deleteProduct(id);
        if (res.ok) {
          closeAllOverlays();
          renderKPIs();
          renderCatalog();
          showToast('Referencia eliminada.');
        }
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeAllOverlays();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (searchInput) {
          searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(function () { searchInput.focus(); searchInput.select(); }, 180);
        }
        return;
      }
      var activeTag = document.activeElement ? document.activeElement.tagName : '';
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
        if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          var nextMode = state.appMode === 'catalog' ? 'inventory' : 'catalog';
          applyAppMode(nextMode, true);
          showToast(nextMode === 'inventory' ? 'Inventario Bóveda en Soles (S/) activado.' : 'Catálogo Editorial público activado.');
        }
      }
    });
  }

  /* ---------------- BOOTSTRAP ---------------- */
  function init() {
    Store.init();
    var prefs = Store.getPrefs();

    applyTheme(prefs.theme, false);
    applySnow(Boolean(prefs.snow), false);
    state.appMode = prefs.appMode === 'inventory' ? 'inventory' : 'catalog';
    state.viewMode = prefs.viewMode === 'vault' ? 'vault' : 'editorial';

    document.body.setAttribute('data-app-mode', state.appMode);
    var sw = $('mode-switch');
    if (sw) sw.setAttribute('data-active', state.appMode);
    document.querySelectorAll('[data-set-mode]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-set-mode') === state.appMode);
    });
    if ($('view-editorial-btn')) $('view-editorial-btn').classList.toggle('is-active', state.viewMode === 'editorial');
    if ($('view-vault-btn')) $('view-vault-btn').classList.toggle('is-active', state.viewMode === 'vault');

    if ($('print-date')) {
      $('print-date').textContent = new Date().toLocaleDateString('es-ES', { dateStyle: 'long' });
    }

    renderKPIs();
    renderCatalog();
    bindEvents();
    setupRevealObserver();

    var preloader = $('preloader');
    if (preloader) {
      var reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(function () {
        preloader.classList.add('is-done');
      }, reduced ? 80 : 880);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
