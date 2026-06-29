(function () {
  const rules = window.__moq_rules || [];
  if (rules.length === 0) return;

  if (!window.location.pathname.includes('/products/')) return;

  fetch(window.location.pathname + '.js')
    .then((r) => r.json())
    .then((product) => {
      const tags = (product.tags || []).map((t) =>
        t.toLowerCase().replace(/\s+/g, '-')
      );

      // Find matching rule by tag (most reliable without Plus)
      const match = rules.find((rule) => tags.includes(rule.handle));
      if (!match) return;

      enforceMinQty(match.min);
    })
    .catch(() => {});

  function enforceMinQty(min) {
    const applyToInput = (input) => {
      if (!input) return;
      input.setAttribute('min', min);
      if (parseInt(input.value) < min || isNaN(parseInt(input.value))) {
        input.value = min;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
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
    };

    applyToInput(document.querySelector('input[name="quantity"]'));

    new MutationObserver(() => {
      applyToInput(document.querySelector('input[name="quantity"]'));
    }).observe(document.body, { childList: true, subtree: true });
  }
})();