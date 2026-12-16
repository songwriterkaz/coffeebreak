/* Beanie Club storefront. Uses payid-cart for totals, references and PayID copy. */
(function () {
  var C = window.CoffeebreakCart;
  var products = Array.isArray(window.BEANIE_PRODUCTS) ? window.BEANIE_PRODUCTS : [];
  var KEY = 'cb-payid-beanieclub';
  var BUYER_KEY = 'cb-beanieclub-buyer';
  var OWNER = 'songwriterkaz@gmail.com';
  var ORDERS = 'darkokaz@gmx.com';
  var COPY = 'coffeebreakhq@mail.grokbot.com';
  var PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#fff0f6"/><path d="M38 118c0-46 28-78 62-78s62 32 62 78v8H38z" fill="#e8559a"/><rect x="38" y="116" width="124" height="30" rx="10" fill="#c2185b"/><circle cx="72" cy="96" r="7" fill="#fff"/><circle cx="100" cy="82" r="7" fill="#fff"/><circle cx="128" cy="96" r="7" fill="#fff"/></svg>'
  );
  var lines = [];
  var previous = null;
  var query = '';
  var category = 'All';
  var buyer = { name: '', email: '', phone: '', address: '', notes: '' };
  var formReady = false;

  function money(minor) {
    return 'A$' + C.formatMinor(minor);
  }

  function productById(id) {
    for (var i = 0; i < products.length; i++) {
      if (products[i].id === id) return products[i];
    }
    return null;
  }

  function readStorage(storage, key) {
    try { return JSON.parse(storage.getItem(key) || 'null'); }
    catch (err) { return null; }
  }

  function writeStorage(storage, key, value) {
    try { storage.setItem(key, JSON.stringify(value)); }
    catch (err) {}
  }

  function restore() {
    if (!C) return;
    var saved = C.restore(localStorage, KEY);
    if (saved && Array.isArray(saved.lines)) {
      lines = saved.lines.filter(function (line) { return productById(line.id); });
      previous = saved;
    }
    var savedBuyer = readStorage(sessionStorage, BUYER_KEY);
    if (savedBuyer && typeof savedBuyer === 'object') {
      buyer.name = String(savedBuyer.name || '');
      buyer.email = String(savedBuyer.email || '');
      buyer.phone = String(savedBuyer.phone || '');
      buyer.address = String(savedBuyer.address || '');
      buyer.notes = String(savedBuyer.notes || '');
    }
  }

  function captureBuyer() {
    var form = document.getElementById('order-form');
    if (!form) return;
    buyer = {
      name: form.name.value,
      email: form.email.value,
      phone: form.phone.value,
      address: form.address.value,
      notes: form.notes.value
    };
    writeStorage(sessionStorage, BUYER_KEY, buyer);
  }

  function view() {
    var built = C.buildState({
      storeId: 'beanieclub',
      currency: 'AUD',
      lines: lines,
      previous: previous
    });
    if (!built.ok) return built;
    previous = built;
    C.persist(localStorage, KEY, built);
    var checkout = C.checkout(built, { currency: 'AUD', fulfilmentVerified: true });
    checkout.snapshotKey = built.snapshotKey;
    return checkout;
  }

  function setStatus(text) {
    var node = document.getElementById('status');
    if (node) node.textContent = text || '';
  }

  function add(id) {
    var product = productById(id);
    if (!product || !C) return;
    var existing = null;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].id === id) existing = lines[i];
    }
    if (existing) {
      var next = C.changeQty(lines, id, existing.qty + 1, C.MAX_QTY);
      if (!next.ok) {
        setStatus('You can add up to ' + C.MAX_QTY + ' of one beanie.');
        return;
      }
      lines = next.lines;
    } else {
      lines = lines.concat([{
        id: product.id,
        name: product.name,
        unitMinor: C.dollarsToMinor(product.price),
        qty: 1
      }]);
    }
    setStatus(product.name + ' is in the cart.');
    paintCart();
  }

  function setQty(id, qty) {
    if (!C) return;
    if (!Number.isInteger(qty) || qty < 1) {
      lines = C.removeLine(lines, id);
    } else {
      var next = C.changeQty(lines, id, qty, C.MAX_QTY);
      if (!next.ok) {
        setStatus('You can add up to ' + C.MAX_QTY + ' of one beanie.');
        paintCart();
        return;
      }
      lines = next.lines;
    }
    paintCart();
  }

  function filtered() {
    var q = query.trim().toLowerCase();
    return products.filter(function (product) {
      if (category !== 'All' && product.category !== category) return false;
      if (!q) return true;
      return product.name.toLowerCase().indexOf(q) !== -1;
    });
  }

  function photo(src, alt) {
    var img = document.createElement('img');
    img.alt = alt;
    img.src = src || PLACEHOLDER;
    img.addEventListener('error', function onPhotoError() {
      img.removeEventListener('error', onPhotoError);
      img.src = PLACEHOLDER;
    });
    return img;
  }

  function button(label, className, onClick) {
    var node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = label;
    node.addEventListener('click', onClick);
    return node;
  }

  function paintCatalog() {
    var grid = document.getElementById('grid');
    var empty = document.getElementById('empty-catalog');
    var list = filtered();
    grid.replaceChildren();
    empty.hidden = list.length > 0;
    list.forEach(function (product) {
      var card = document.createElement('article');
      card.className = 'card';
      card.appendChild(photo(product.image, product.name));
      var body = document.createElement('div');
      body.className = 'body';
      var cat = document.createElement('p');
      cat.className = 'cat';
      cat.textContent = product.category;
      var title = document.createElement('h2');
      title.textContent = product.name;
      var price = document.createElement('p');
      price.className = 'price';
      price.textContent = 'A$' + product.price;
      var addBtn = button('Add to cart', 'add', function () { add(product.id); });
      addBtn.setAttribute('aria-label', 'Add ' + product.name + ' to cart');
      body.append(cat, title, price, addBtn);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function paintFilters() {
    var box = document.getElementById('filters');
    var names = ['All'];
    products.forEach(function (product) {
      if (names.indexOf(product.category) === -1) names.push(product.category);
    });
    box.replaceChildren();
    names.forEach(function (name) {
      var chip = button(name, 'chip' + (name === category ? ' on' : ''), function () {
        category = name;
        paintFilters();
        paintCatalog();
      });
      chip.setAttribute('aria-pressed', name === category ? 'true' : 'false');
      box.appendChild(chip);
    });
  }

  function orderBody(current) {
    var rows = current.lines.map(function (line) {
      return line.qty + ' x ' + line.name + ' @ ' + C.formatMinor(line.unitMinor) + ' AUD';
    });
    return [
      'Coffeebreak Beanie Club order',
      'Order reference: ' + (current.reference || ''),
      'Name: ' + buyer.name.trim(),
      'Email: ' + buyer.email.trim(),
      'Phone: ' + buyer.phone.trim(),
      'Delivery address: ' + buyer.address.trim(),
      buyer.notes.trim() ? 'Notes: ' + buyer.notes.trim() : '',
      'Currency: AUD',
      'Total: ' + current.totalLabel + ' AUD',
      'The buyer covers transfer fees. The amount received needs to match the order total.',
      C.PAYMENT_LABEL,
      'This email is an order note. It is not proof of payment.',
      rows.join('\n')
    ].filter(Boolean).join('\n');
  }

  function mailtoHref(current) {
    var subject = 'Beanie Club order ' + (current.reference || 'draft');
    return 'mailto:' + ORDERS
      + '?cc=' + encodeURIComponent(COPY)
      + '&subject=' + encodeURIComponent(subject)
      + '&body=' + encodeURIComponent(orderBody(current));
  }

  function validBuyer() {
    if (!buyer.name.trim() || !buyer.address.trim() || !buyer.phone.trim()) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email.trim());
  }

  function paintCart() {
    if (formReady) captureBuyer();
    var current = view();
    var count = 0;
    lines.forEach(function (line) { count += line.qty; });
    document.getElementById('cart-count').textContent = String(count);
    document.getElementById('bar-count').textContent = String(count);
    var box = document.getElementById('lines');
    var checkout = document.getElementById('checkout');
    var bar = document.getElementById('bar');
    box.replaceChildren();
    if (!current.ok) {
      checkout.hidden = true;
      bar.hidden = true;
      document.body.classList.remove('has-cart');
      setStatus('This cart could not be totalled. No payment is requested.');
      return;
    }
    if (!current.lines.length) {
      var empty = document.createElement('p');
      empty.id = 'cart-empty';
      empty.textContent = 'Your cart is empty.';
      box.appendChild(empty);
      checkout.hidden = true;
      bar.hidden = true;
      document.body.classList.remove('has-cart');
      document.getElementById('cart-total').textContent = '';
      return;
    }
    current.lines.forEach(function (line) {
      var product = productById(line.id);
      var row = document.createElement('div');
      row.className = 'line';
      row.appendChild(photo(product ? product.image : '', line.name));
      var info = document.createElement('div');
      var name = document.createElement('strong');
      name.textContent = line.name;
      var meta = document.createElement('div');
      meta.textContent = money(C.lineMinor(line.unitMinor, line.qty));
      var qty = document.createElement('div');
      qty.className = 'qty';
      var input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = String(C.MAX_QTY);
      input.value = String(line.qty);
      input.setAttribute('aria-label', 'Quantity of ' + line.name);
      input.addEventListener('change', function () {
        setQty(line.id, parseInt(input.value, 10));
      });
      qty.append(
        button('−', 'icon-btn', function () { setQty(line.id, line.qty - 1); }),
        input,
        button('+', 'icon-btn', function () { setQty(line.id, line.qty + 1); }),
        button('Remove', 'icon-btn', function () { setQty(line.id, 0); })
      );
      info.append(name, meta, qty);
      row.appendChild(info);
      box.appendChild(row);
    });
    document.getElementById('cart-total').textContent = 'Total: ' + money(current.totalMinor);
    document.getElementById('bar-total').textContent = money(current.totalMinor);
    document.getElementById('pay-label').textContent = C.PAYMENT_LABEL;
    document.getElementById('order-ref').textContent = 'Order reference: ' + current.reference;
    checkout.hidden = false;
    bar.hidden = false;
    document.body.classList.add('has-cart');
    var form = document.getElementById('order-form');
    form.name.value = buyer.name;
    form.email.value = buyer.email;
    form.phone.value = buyer.phone;
    form.address.value = buyer.address;
    form.notes.value = buyer.notes;
    var mail = document.getElementById('mail-link');
    mail.href = mailtoHref(current);
    formReady = true;
  }

  function bind() {
    document.getElementById('search').addEventListener('input', function (event) {
      query = event.target.value;
      paintCatalog();
    });
    document.getElementById('order-form').addEventListener('input', function () {
      captureBuyer();
      var current = view();
      if (current.ok && current.lines.length) {
        document.getElementById('mail-link').href = mailtoHref(current);
      }
    });
    function orderPayload(current) {
      return {
        name: buyer.name.trim(),
        email: buyer.email.trim(),
        phone: buyer.phone.trim(),
        address: buyer.address.trim(),
        notes: buyer.notes.trim(),
        items: current.lines.map(function (line) {
          return line.qty + ' x ' + line.name + ' @ ' + C.formatMinor(line.unitMinor) + ' AUD';
        }).join('\n'),
        total: current.totalLabel + ' AUD',
        currency: 'AUD',
        reference: current.reference || '',
        payId: C.PAYID,
        fees: 'The buyer covers transfer fees.',
        note: 'This email is an order note. It is not proof of payment.',
        _subject: 'Beanie Club order ' + (current.reference || 'draft'),
        _captcha: 'false',
        _cc: COPY,
        _replyto: buyer.email.trim(),
        _honey: ''
      };
    }
    function showMailFallback(current) {
      var href = mailtoHref(current);
      document.getElementById('mail-link').href = href;
      setStatus('The mailbox did not accept the order details yet. Payment is not verified. You can email the order from the draft link.');
      try { window.location.href = href; } catch (err) {}
    }
    function sendOrder() {
      captureBuyer();
      var current = view();
      if (!current.ok || !current.lines.length) return false;
      if (!validBuyer()) {
        setStatus('Add your name, a valid email, a phone number and a delivery address.');
        document.getElementById('order-form').reportValidity();
        return false;
      }
      var submitBtn = document.getElementById('email-order');
      if (submitBtn) submitBtn.disabled = true;
      setStatus('Sending the order details. Payment is not verified.');
      fetch('https://formsubmit.co/ajax/' + ORDERS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(orderPayload(current))
      }).then(function (res) {
        return res.json().then(function (body) { return body; }).catch(function () { return null; });
      }).then(function (body) {
        var ok = body && (body.success === true || body.success === 'true');
        if (ok) setStatus('Order details were handed to the mailbox. Payment is not verified.');
        else showMailFallback(current);
      }).catch(function () {
        showMailFallback(current);
      }).then(function () {
        if (submitBtn) submitBtn.disabled = false;
      });
      return true;
    }
    document.getElementById('order-form').addEventListener('submit', function (event) {
      event.preventDefault();
      sendOrder();
    });
    document.getElementById('mail-link').addEventListener('click', function (event) {
      event.preventDefault();
      sendOrder();
    });
    document.getElementById('copy-amount').addEventListener('click', function () {
      var current = view();
      copyText(current.ok ? C.copyFields(current).amount : '');
    });
    document.getElementById('copy-payid').addEventListener('click', function () {
      copyText(C.PAYID);
    });
    document.getElementById('copy-ref').addEventListener('click', function () {
      var current = view();
      copyText(current.ok ? current.reference : '');
    });
  }

  function copyText(value) {
    if (!value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () {
        setStatus('Copied.');
      }).catch(function () { fallbackCopy(value); });
    } else {
      fallbackCopy(value);
    }
  }

  function fallbackCopy(value) {
    var input = document.createElement('textarea');
    input.value = value;
    input.setAttribute('readonly', '');
    input.style.position = 'absolute';
    input.style.left = '-9999px';
    document.body.appendChild(input);
    input.select();
    try { document.execCommand('copy'); setStatus('Copied.'); }
    catch (err) { setStatus('Copy the details from the cart.'); }
    input.remove();
  }

  function boot() {
    if (!C) {
      document.getElementById('grid').textContent = 'Checkout could not load. No payment is requested.';
      return;
    }
    restore();
    paintFilters();
    paintCatalog();
    bind();
    paintCart();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
