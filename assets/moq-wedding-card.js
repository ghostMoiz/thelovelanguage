(function () {
  const rules = window.__moq_rules || [];
  if (rules.length === 0) return;

  // ─── CACHE: product handle → min qty ────────────────────────
  const productMinCache = {};

  function getMinForHandle(handle) {
    return fetch(`/products/${handle}.js`)
      .then((r) => r.json())
      .then((product) => {
        const tags = (product.tags || []).map((t) =>
          t.toLowerCase().replace(/\s+/g, '-')
        );
        const match = rules.find((rule) => tags.includes(rule.handle));
        return match ? match.min : 1;
      })
      .catch(() => 1);
  }

  // ─── INTERCEPT fetch() calls to /cart/change ────────────────
  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input?.url;

    if (url && (url.includes('/cart/change') || url.includes('/cart/update'))) {
      let body;
      try {
        body = JSON.parse(init?.body);
      } catch (e) {
        return originalFetch.apply(this, arguments);
      }

      // Get current cart to find product handle from line key
      return originalFetch('/cart.js')
        .then((r) => r.json())
        .then((cart) => {
          let item = null;

          if (body.id) {
            item = cart.items.find((i) => i.key === body.id || i.variant_id == body.id);
          } else if (body.line) {
            item = cart.items[body.line - 1];
          }

          if (!item) return originalFetch.apply(this, [input, init]);

          const handle = item.handle;

          // Check cache first
          if (productMinCache[handle] !== undefined) {
            const min = productMinCache[handle];
            if (min > 1 && body.quantity !== undefined && body.quantity > 0 && body.quantity < min) {
              body.quantity = min;
              init = { ...init, body: JSON.stringify(body) };
            }
            return originalFetch.apply(this, [input, init]);
          }

          return getMinForHandle(handle).then((min) => {
            productMinCache[handle] = min;
            if (min > 1 && body.quantity !== undefined && body.quantity > 0 && body.quantity < min) {
              body.quantity = min;
              init = { ...init, body: JSON.stringify(body) };
            }
            return originalFetch.apply(this, [input, init]);
          });
        })
        .catch(() => originalFetch.apply(this, [input, init]));
    }

    return originalFetch.apply(this, arguments);
  };

  // ─── ALSO INTERCEPT XMLHttpRequest (fallback) ───────────────
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this._url = url;
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function (body) {
    const url = this._url || '';
    if (url.includes('/cart/change') || url.includes('/cart/update')) {
      try {
        const data = JSON.parse(body);
        const xhr = this;

        originalFetch('/cart.js')
          .then((r) => r.json())
          .then((cart) => {
            let item = null;
            if (data.id) {
              item = cart.items.find((i) => i.key === data.id || i.variant_id == data.id);
            } else if (data.line) {
              item = cart.items[data.line - 1];
            }
            if (!item) return originalSend.apply(xhr, [body]);

            return getMinForHandle(item.handle).then((min) => {
              if (min > 1 && data.quantity !== undefined && data.quantity > 0 && data.quantity < min) {
                data.quantity = min;
              }
              return originalSend.apply(xhr, [JSON.stringify(data)]);
            });
          })
          .catch(() => originalSend.apply(xhr, [body]));
        return;
      } catch (e) {}
    }
    return originalSend.apply(this, arguments);
  };

  // ─── PRODUCT PAGE INPUT ENFORCEMENT ─────────────────────────
  if (window.location.pathname.includes('/products/')) {
    fetch(window.location.pathname + '.js')
      .then((r) => r.json())
      .then((product) => {
        const tags = (product.tags || []).map((t) =>
          t.toLowerCase().replace(/\s+/g, '-')
        );
        const match = rules.find((rule) => tags.includes(rule.handle));
        if (!match) return;

        productMinCache[product.handle] = match.min;

        const apply = () => enforceOnInput(
          document.querySelector('input[name="quantity"]'), match.min
        );
        apply();
        new MutationObserver(apply).observe(document.body, {
          childList: true, subtree: true
        });
      });
  }

  // ─── SHARED INPUT ENFORCEMENT ───────────────────────────────
  function enforceOnInput(input, min) {
    if (!input) return;
    input.setAttribute('min', min);
    if (parseInt(input.value) < min || isNaN(parseInt(input.value))) {
      input.value = min;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (input.dataset.moqListenerAdded) return;
    input.dataset.moqListenerAdded = 'true';
    input.addEventListener('change', () => {
      if (parseInt(input.value) < min) {
        input.value = min;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    input.addEventListener('blur', () => {
      if (parseInt(input.value) < min || isNaN(parseInt(input.value))) {
        input.value = min;
      }
    });
  }
})();