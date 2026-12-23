/**
 * EVANEABEL — Beauty Cosmetic
 * Módulo de Estado, Persistencia (localStorage), Bitácora de Inventario,
 * Bandeja de Selección/Despacho y Exportación/Importación (CSV & JSON) en Soles (S/).
 */
(function (global) {
  'use strict';

  var KEYS = {
    PRODUCTS: 'evaneabel_inventory_v1',
    LOGS: 'evaneabel_logs_v1',
    TRAY: 'evaneabel_tray_v1',
    PREFS: 'evaneabel_prefs_v1',
    SEED_VER: 'evaneabel_seed_ver_v1'
  };

  var CURRENT_SEED_VERSION = '2026.6';

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeSave(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch (err) {
      var isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22);
      return {
        ok: false,
        error: isQuota
          ? 'Espacio local lleno. Reduce el peso de las imágenes subidas o exporta un respaldo JSON.'
          : 'No se pudo guardar en el almacenamiento local.'
      };
    }
  }

  function getStockStatus(product) {
    var stock = Number(product.stock) || 0;
    var minStock = Math.max(0, Number(product.minStock) || 0);
    if (stock <= 0) return 'agotado';
    if (stock <= minStock) return 'bajo';
    return 'disponible';
  }

  function getStockLabel(status) {
    if (status === 'agotado') return 'Agotado';
    if (status === 'bajo') return 'Stock Bajo';
    return 'Disponible';
  }

  function normalizeProduct(raw, index) {
    var stock = Math.max(0, Math.round(Number(raw.stock) || 0));
    var minStock = Math.max(1, Math.round(Number(raw.minStock) || 1));
    var maxStock = Math.max(stock, minStock * 2, Math.round(Number(raw.maxStock) || 12));
    var price = Math.max(0, Number(raw.price) || 0);
    var cost = Math.max(0, Number(raw.cost) || 0);
    var scope = raw.scope === 'inventory' ? 'inventory' : 'catalog';
    var itemType = raw.itemType === 'regalo' ? 'regalo' : 'producto';

    return {
      id: raw.id || ('evb-' + Date.now() + '-' + (index || 0)),
      sku: String(raw.sku || '').trim() || ('EVB-GEN-' + String(Math.floor(100 + Math.random() * 900))),
      scope: scope,
      itemType: itemType,
      name: String(raw.name || 'Fórmula sin título').trim(),
      subtitle: String(raw.subtitle || '').trim(),
      category: String(raw.category || (scope === 'inventory' ? 'Sérums' : 'Protección')).trim(),
      collection: String(raw.collection || 'Atelier Botánico').trim(),
      volume: String(raw.volume || '30 ml').trim(),
      price: Number(price.toFixed(2)),
      cost: Number(cost.toFixed(2)),
      stock: stock,
      minStock: minStock,
      maxStock: maxStock,
      batch: String(raw.batch || 'L26-01A').trim(),
      expiry: String(raw.expiry || '2028-12').trim(),
      location: String(raw.location || 'Bóveda A-01').trim(),
      badge: String(raw.badge || '').trim(),
      featured: Boolean(raw.featured),
      image: String(raw.image || (itemType === 'regalo' ? 'assets/images/inv-gift-roller.jpg' : (scope === 'inventory' ? 'assets/images/inv-demakeup.jpg' : 'assets/images/cat-velvet-face-cream.jpg'))).trim(),
      shades: Array.isArray(raw.shades) ? raw.shades.filter(function (s) { return s && s.name; }) : [],
      description: String(raw.description || '').trim(),
      ingredients: Array.isArray(raw.ingredients)
        ? raw.ingredients.map(function (i) { return String(i).trim(); }).filter(Boolean)
        : [],
      ritual: String(raw.ritual || '').trim(),
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }

  function initStorage() {
    var seed = global.EVANEABEL_SEED;
    if (!seed) {
      throw new Error('EVANEABEL_SEED no está cargado.');
    }
    var storedVersion = global.localStorage.getItem(KEYS.SEED_VER);
    var existingProducts = safeParse(global.localStorage.getItem(KEYS.PRODUCTS), null);

    if (!Array.isArray(existingProducts) || existingProducts.length === 0 || storedVersion !== CURRENT_SEED_VERSION) {
      var initialProducts = seed.products.map(normalizeProduct);
      safeSave(KEYS.PRODUCTS, initialProducts);
      safeSave(KEYS.LOGS, clone(seed.initialLogs || []));
      safeSave(KEYS.TRAY, []);
      global.localStorage.setItem(KEYS.SEED_VER, CURRENT_SEED_VERSION);
    }
  }

  var Store = {
    init: function () {
      initStorage();
      return this;
    },

    getPrefs: function () {
      var defaults = {
        theme: 'atelier',
        appMode: 'catalog',
        viewMode: 'editorial',
        snow: false,
        currency: 'PEN'
      };
      var saved = safeParse(global.localStorage.getItem(KEYS.PREFS), {});
      return Object.assign({}, defaults, saved, { currency: 'PEN' });
    },

    savePrefs: function (partial) {
      var next = Object.assign({}, this.getPrefs(), partial);
      safeSave(KEYS.PREFS, next);
      return next;
    },

    getProducts: function (scopeFilter) {
      var list = safeParse(global.localStorage.getItem(KEYS.PRODUCTS), []);
      var normalized = Array.isArray(list) ? list.map(normalizeProduct) : [];
      if (scopeFilter === 'catalog' || scopeFilter === 'inventory') {
        return normalized.filter(function (p) { return p.scope === scopeFilter; });
      }
      return normalized;
    },

    getProductById: function (id) {
      return this.getProducts().find(function (p) { return p.id === id; }) || null;
    },

    getLogs: function () {
      var logs = safeParse(global.localStorage.getItem(KEYS.LOGS), []);
      return Array.isArray(logs) ? logs : [];
    },

    addLog: function (entry) {
      var logs = this.getLogs();
      var item = {
        id: 'log-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        timestamp: new Date().toISOString(),
        type: entry.type || 'ajuste',
        sku: entry.sku || '',
        productName: entry.productName || '',
        delta: Number(entry.delta) || 0,
        resultingStock: Number(entry.resultingStock) || 0,
        note: entry.note || ''
      };
      logs.unshift(item);
      if (logs.length > 250) logs = logs.slice(0, 250);
      safeSave(KEYS.LOGS, logs);
      return item;
    },

    clearLogs: function () {
      safeSave(KEYS.LOGS, []);
    },

    saveProduct: function (productInput, reasonNote) {
      var products = this.getProducts();
      var idx = products.findIndex(function (p) { return p.id === productInput.id; });
      var clean = normalizeProduct(productInput, products.length);
      clean.updatedAt = new Date().toISOString();

      if (idx >= 0) {
        var prev = products[idx];
        var delta = clean.stock - prev.stock;
        products[idx] = clean;
        var res = safeSave(KEYS.PRODUCTS, products);
        if (!res.ok) return res;
        this.addLog({
          type: delta > 0 ? 'entrada' : (delta < 0 ? 'salida' : 'edicion'),
          sku: clean.sku,
          productName: clean.name,
          delta: delta,
          resultingStock: clean.stock,
          note: reasonNote || (delta === 0 ? 'Actualización de ficha' : 'Ajuste en edición de producto')
        });
        return { ok: true, product: clean, isNew: false };
      } else {
        products.unshift(clean);
        var resNew = safeSave(KEYS.PRODUCTS, products);
        if (!resNew.ok) return resNew;
        this.addLog({
          type: 'creacion',
          sku: clean.sku,
          productName: clean.name,
          delta: clean.stock,
          resultingStock: clean.stock,
          note: reasonNote || ('Alta inicial en ' + (clean.scope === 'inventory' ? 'Inventario' : 'Catálogo'))
        });
        return { ok: true, product: clean, isNew: true };
      }
    },

    adjustStock: function (id, delta, note) {
      var products = this.getProducts();
      var idx = products.findIndex(function (p) { return p.id === id; });
      if (idx < 0) return { ok: false, error: 'Producto no encontrado.' };

      var prod = products[idx];
      var prevStock = prod.stock;
      var nextStock = Math.max(0, prevStock + Number(delta));
      var realDelta = nextStock - prevStock;

      if (realDelta === 0) {
        return { ok: true, product: prod, changed: false };
      }

      prod.stock = nextStock;
      if (nextStock > prod.maxStock) prod.maxStock = nextStock;
      prod.updatedAt = new Date().toISOString();
      products[idx] = prod;

      var res = safeSave(KEYS.PRODUCTS, products);
      if (!res.ok) return res;

      this.addLog({
        type: realDelta > 0 ? 'entrada' : 'salida',
        sku: prod.sku,
        productName: prod.name,
        delta: realDelta,
        resultingStock: nextStock,
        note: note || (realDelta > 0 ? 'Reposición rápida' : 'Salida directa de bóveda')
      });

      this.reconcileTrayWithStock();
      return { ok: true, product: prod, changed: true, delta: realDelta };
    },

    deleteProduct: function (id) {
      var products = this.getProducts();
      var target = products.find(function (p) { return p.id === id; });
      if (!target) return { ok: false, error: 'Producto no encontrado.' };

      var next = products.filter(function (p) { return p.id !== id; });
      var res = safeSave(KEYS.PRODUCTS, next);
      if (!res.ok) return res;

      this.addLog({
        type: 'eliminacion',
        sku: target.sku,
        productName: target.name,
        delta: -target.stock,
        resultingStock: 0,
        note: 'Referencia retirada'
      });

      var tray = this.getTray().filter(function (item) { return item.productId !== id; });
      safeSave(KEYS.TRAY, tray);

      return { ok: true, deleted: target };
    },

    /* ---------------- BANDEJA DE SELECCIÓN / PEDIDO ---------------- */
    getTray: function () {
      var tray = safeParse(global.localStorage.getItem(KEYS.TRAY), []);
      return Array.isArray(tray) ? tray : [];
    },

    reconcileTrayWithStock: function () {
      var products = this.getProducts();
      var byId = {};
      products.forEach(function (p) { byId[p.id] = p; });

      var tray = this.getTray()
        .map(function (item) {
          var p = byId[item.productId];
          if (!p || p.stock <= 0) return null;
          var qty = Math.min(Math.max(1, Number(item.qty) || 1), p.stock);
          return {
            productId: item.productId,
            shade: item.shade || '',
            qty: qty
          };
        })
        .filter(Boolean);

      safeSave(KEYS.TRAY, tray);
      return tray;
    },

    addToTray: function (productId, shade, qtyToAdd) {
      var prod = this.getProductById(productId);
      if (!prod) return { ok: false, error: 'Referencia no encontrada.' };
      if (prod.stock <= 0) return { ok: false, error: 'Esta referencia está temporalmente agotada.' };

      var qty = Math.max(1, Number(qtyToAdd) || 1);
      var shadeName = shade || (prod.shades[0] ? prod.shades[0].name : '');
      var tray = this.getTray();

      var totalForProd = tray.reduce(function (acc, it) {
        return it.productId === productId ? acc + it.qty : acc;
      }, 0);

      if (totalForProd >= prod.stock) {
        return { ok: false, error: 'Alcanzaste el límite de stock disponible (' + prod.stock + ' uds).' };
      }

      var allowedAdd = Math.min(qty, prod.stock - totalForProd);
      var existing = tray.find(function (it) {
        return it.productId === productId && (it.shade || '') === shadeName;
      });

      if (existing) {
        existing.qty += allowedAdd;
      } else {
        tray.push({
          productId: productId,
          shade: shadeName,
          qty: allowedAdd
        });
      }

      safeSave(KEYS.TRAY, tray);
      return { ok: true, tray: tray, product: prod, added: allowedAdd };
    },

    updateTrayItemQty: function (productId, shade, delta) {
      var prod = this.getProductById(productId);
      if (!prod) return { ok: false };

      var tray = this.getTray();
      var idx = tray.findIndex(function (it) {
        return it.productId === productId && (it.shade || '') === (shade || '');
      });
      if (idx < 0) return { ok: false };

      var nextQty = tray[idx].qty + Number(delta);
      if (nextQty <= 0) {
        tray.splice(idx, 1);
        safeSave(KEYS.TRAY, tray);
        return { ok: true, tray: tray };
      }

      var otherQty = tray.reduce(function (acc, it, i) {
        return (it.productId === productId && i !== idx) ? acc + it.qty : acc;
      }, 0);

      if (otherQty + nextQty > prod.stock) {
        return { ok: false, error: 'Stock máximo disponible: ' + prod.stock + ' unidades.' };
      }

      tray[idx].qty = nextQty;
      safeSave(KEYS.TRAY, tray);
      return { ok: true, tray: tray };
    },

    removeFromTray: function (productId, shade) {
      var tray = this.getTray().filter(function (it) {
        return !(it.productId === productId && (it.shade || '') === (shade || ''));
      });
      safeSave(KEYS.TRAY, tray);
      return tray;
    },

    clearTray: function () {
      safeSave(KEYS.TRAY, []);
      return [];
    },

    confirmTrayDispatch: function (clientNote) {
      var tray = this.getTray();
      if (!tray.length) return { ok: false, error: 'La bandeja está vacía.' };

      var products = this.getProducts();
      var byId = {};
      products.forEach(function (p) { byId[p.id] = p; });

      var requestedByProd = {};
      for (var i = 0; i < tray.length; i++) {
        var it = tray[i];
        var p = byId[it.productId];
        if (!p) return { ok: false, error: 'Un producto de la bandeja ya no existe.' };
        requestedByProd[it.productId] = (requestedByProd[it.productId] || 0) + it.qty;
        if (requestedByProd[it.productId] > p.stock) {
          return {
            ok: false,
            error: 'Stock insuficiente para ' + p.name + ' (disponible: ' + p.stock + ').'
          };
        }
      }

      var dispatchedUnits = 0;
      var totalAmount = 0;

      Object.keys(requestedByProd).forEach(function (pid) {
        var qtyOut = requestedByProd[pid];
        var prod = byId[pid];
        prod.stock = Math.max(0, prod.stock - qtyOut);
        prod.updatedAt = new Date().toISOString();
        dispatchedUnits += qtyOut;
        totalAmount += qtyOut * prod.price;

        Store.addLog({
          type: 'salida',
          sku: prod.sku,
          productName: prod.name,
          delta: -qtyOut,
          resultingStock: prod.stock,
          note: clientNote
            ? ('Despacho Bandeja — ' + clientNote)
            : (prod.itemType === 'regalo' ? 'Entrega de regalo VIP desde Bandeja' : 'Despacho desde Bandeja de Pedido')
        });
      });

      var res = safeSave(KEYS.PRODUCTS, products);
      if (!res.ok) return res;

      this.clearTray();
      return {
        ok: true,
        dispatchedUnits: dispatchedUnits,
        totalAmount: totalAmount
      };
    },

    /* ---------------- MÉTRICAS Y KPIs ---------------- */
    getMetrics: function (scopeFilter) {
      var products = this.getProducts(scopeFilter);
      var totalSkus = products.length;
      var totalUnits = 0;
      var retailValue = 0;
      var costValue = 0;
      var saleRetailValue = 0;
      var saleCostValue = 0;
      var availableCount = 0;
      var lowStockCount = 0;
      var outOfStockCount = 0;
      var productCount = 0;
      var giftCount = 0;

      products.forEach(function (p) {
        totalUnits += p.stock;
        retailValue += p.stock * p.price;
        costValue += p.stock * p.cost;

        if (p.itemType === 'regalo') {
          giftCount++;
        } else {
          productCount++;
          saleRetailValue += p.stock * p.price;
          saleCostValue += p.stock * p.cost;
        }

        var st = getStockStatus(p);
        if (st === 'disponible') availableCount++;
        else if (st === 'bajo') lowStockCount++;
        else outOfStockCount++;
      });

      var potentialProfit = saleRetailValue - saleCostValue;
      var avgMargin = saleRetailValue > 0 ? (potentialProfit / saleRetailValue) * 100 : 0;
      var healthPct = totalSkus > 0 ? Math.round((availableCount / totalSkus) * 100) : 100;

      return {
        totalSkus: totalSkus,
        totalUnits: totalUnits,
        retailValue: retailValue,
        costValue: costValue,
        potentialProfit: potentialProfit,
        avgMargin: avgMargin,
        availableCount: availableCount,
        lowStockCount: lowStockCount,
        outOfStockCount: outOfStockCount,
        alertCount: lowStockCount + outOfStockCount,
        healthPct: healthPct,
        productCount: productCount,
        giftCount: giftCount
      };
    },

    /* ---------------- UTILIDADES, CSV, JSON & RESET ---------------- */
    getStockStatus: getStockStatus,
    getStockLabel: getStockLabel,

    generateSku: function (category, itemType) {
      if (itemType === 'regalo' || category === 'Regalos') {
        var existingReg = this.getProducts().map(function (p) { return p.sku; });
        var rNum = this.getProducts().length + 1;
        var rCand = 'EVB-REG-' + String(rNum).padStart(3, '0');
        while (existingReg.indexOf(rCand) !== -1) {
          rNum++;
          rCand = 'EVB-REG-' + String(rNum).padStart(3, '0');
        }
        return rCand;
      }

      var prefixes = {
        'Protección': 'PRO',
        'Acné': 'ACN',
        'Anti Edad': 'AED',
        'Anti Edad Ojos': 'OJO',
        'Limpiadores': 'LIM',
        'Hidratantes': 'HID',
        'Velvet Colors': 'VEL',
        'Capilares': 'CAP',
        'Despigmentantes': 'DES',
        'Bebé': 'BEB',
        'Diamond': 'DIA',
        'Cuidado Facial': 'FAC',
        'Labios & Color': 'COL',
        'Brumas & Tónicos': 'BRU',
        'Limpieza & Ritual': 'RIT',
        'Sérums': 'SER',
        'Cremas Faciales': 'CRM',
        'Limpieza & Solar': 'SOL',
        'Ojos': 'OJO',
        'Accesorios': 'ACC',
        'Ojos & Accesorios': 'ACC',
        'Regalos': 'REG'
      };
      var prefix = prefixes[category] || 'EVB';
      var existing = this.getProducts().map(function (p) { return p.sku; });
      var num = this.getProducts().length + 1;
      var candidate = 'EVB-' + prefix + '-' + String(num).padStart(3, '0');
      while (existing.indexOf(candidate) !== -1) {
        num++;
        candidate = 'EVB-' + prefix + '-' + String(num).padStart(3, '0');
      }
      return candidate;
    },

    exportCSV: function (scopeFilter) {
      var products = this.getProducts(scopeFilter);
      var headers = [
        'SKU', 'Ambito', 'Tipo', 'Producto', 'Subtitulo', 'Categoria', 'Coleccion', 'Volumen',
        'Estado', 'Stock Actual', 'Stock Minimo', 'PVP (S/)', 'Costo (S/)',
        'Valor Stock PVP (S/)', 'Lote', 'Vencimiento', 'Ubicacion', 'Etiqueta', 'Ingredientes'
      ];

      function esc(val) {
        var str = String(val === null || val === undefined ? '' : val);
        if (/[",\n\r;]/.test(str)) {
          return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
      }

      var rows = [headers.map(esc).join(',')];
      products.forEach(function (p) {
        var st = getStockLabel(getStockStatus(p));
        var row = [
          p.sku,
          p.scope === 'inventory' ? 'Solo Inventario' : 'Catalogo Publico',
          p.itemType === 'regalo' ? 'Regalo' : 'Producto',
          p.name,
          p.subtitle,
          p.category,
          p.collection,
          p.volume,
          st,
          p.stock,
          p.minStock,
          p.price.toFixed(2),
          p.cost.toFixed(2),
          (p.stock * p.price).toFixed(2),
          p.batch,
          p.expiry,
          p.location,
          p.badge,
          p.ingredients.join(' | ')
        ];
        rows.push(row.map(esc).join(','));
      });

      return '\uFEFF' + rows.join('\r\n');
    },

    exportJSON: function () {
      return JSON.stringify({
        brand: 'Evaneabel Beauty Cosmetic',
        currency: 'PEN (S/)',
        exportedAt: new Date().toISOString(),
        seedVersion: CURRENT_SEED_VERSION,
        products: this.getProducts(),
        logs: this.getLogs()
      }, null, 2);
    },

    importJSON: function (jsonText) {
      var parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (e) {
        return { ok: false, error: 'El archivo JSON no tiene un formato válido.' };
      }

      var incomingProducts = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.products) ? parsed.products : null);
      if (!incomingProducts || incomingProducts.length === 0) {
        return { ok: false, error: 'El respaldo no contiene productos válidos.' };
      }

      var normalized = incomingProducts.map(normalizeProduct);
      var res = safeSave(KEYS.PRODUCTS, normalized);
      if (!res.ok) return res;

      if (parsed && Array.isArray(parsed.logs)) {
        safeSave(KEYS.LOGS, parsed.logs.slice(0, 250));
      }

      this.reconcileTrayWithStock();
      this.addLog({
        type: 'entrada',
        sku: 'RESPALDO',
        productName: normalized.length + ' referencias importadas',
        delta: 0,
        resultingStock: normalized.reduce(function (a, b) { return a + b.stock; }, 0),
        note: 'Restauración de inventario desde archivo JSON'
      });

      return { ok: true, count: normalized.length };
    },

    resetToSeed: function () {
      var seed = global.EVANEABEL_SEED;
      var initialProducts = seed.products.map(normalizeProduct);
      safeSave(KEYS.PRODUCTS, initialProducts);
      safeSave(KEYS.LOGS, clone(seed.initialLogs || []));
      safeSave(KEYS.TRAY, []);
      global.localStorage.setItem(KEYS.SEED_VER, CURRENT_SEED_VERSION);
      return initialProducts;
    },

    compressImageFile: function (file, maxDimension, quality) {
      var maxDim = maxDimension || 800;
      var q = quality || 0.84;
      return new Promise(function (resolve, reject) {
        if (!file || !file.type || file.type.indexOf('image/') !== 0) {
          reject(new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).'));
          return;
        }
        var reader = new FileReader();
        reader.onerror = function () { reject(new Error('Error leyendo la imagen.')); };
        reader.onload = function (ev) {
          var img = new Image();
          img.onerror = function () { reject(new Error('No se pudo procesar la imagen.')); };
          img.onload = function () {
            var w = img.width;
            var h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w >= h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            var canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FDF9F0';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', q));
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });
    }
  };

  global.EvaneabelStore = Store;
})(window);
