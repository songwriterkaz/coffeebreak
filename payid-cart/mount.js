/* Store checkout. Places an order by email. It does not mark a payment received. */
(function () {
  var C = window.CoffeebreakCart;
  if (!C) return;
  var COPY = 'coffeebreakhq@mail.grokbot.com';
  var MAX_QTY = 20;

  function mount(el, opts) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (!el) return;
    opts = opts || {};
    var storeId = (opts.storeId) || (document.body && document.body.dataset && document.body.dataset.store) || 'store';
    var key = 'cb-payid-order-' + String(storeId).replace(/\W/g, '');
    var qtyOverride = {};
    var buyer = { name: '', email: '', phone: '', address: '' };
    var lastKey = null;
    var painting = false;

    function readPrev() {
      try { return JSON.parse(localStorage.getItem(key) || 'null'); }
      catch (err) { return null; }
    }

    function scope() {
      return el.closest('#cart, aside, section') || document.body || document;
    }

    function pageBuyer() {
      var root = scope();
      var cust = root.querySelector('#cust');
      if (cust && cust.elements && cust.elements.name) {
        var parts = [];
        ['address', 'suburb', 'state', 'postcode'].forEach(function (name) {
          if (cust.elements[name] && cust.elements[name].value) parts.push(cust.elements[name].value.trim());
        });
        return {
          name: cust.elements.name.value || '',
          email: cust.elements.email ? cust.elements.email.value : '',
          phone: cust.elements.phone ? cust.elements.phone.value : '',
          address: parts.join(', '),
          fromPage: true
        };
      }
      function val(id) {
        var node = root.querySelector('#' + id);
        return node && 'value' in node ? node.value : '';
      }
      var named = val('cName');
      if (root.querySelector('#cName') || root.querySelector('#cEmail') || root.querySelector('#cAddr')) {
        return { name: named, email: val('cEmail'), phone: val('cPhone'), address: val('cAddr'), fromPage: true };
      }
      return { name: '', email: '', phone: '', address: '', fromPage: false };
    }

    function groupItems(items) {
      var groups = [];
      (items || []).forEach(function (item, index) {
        if (!item || item.amount == null || item.amount === '') return;
        var name = String(item.name || 'Item');
        var amount = String(item.amount);
        var qty = Number.isInteger(item.qty) ? item.qty : parseInt(item.qty, 10);
        if (!Number.isInteger(qty) || qty < 1) qty = 1;
        var id = String(item.id || name || ('line-' + index));
        var groupKey = id + '\n' + name + '\n' + amount;
        var found = null;
        for (var i = 0; i < groups.length; i++) if (groups[i].key === groupKey) found = groups[i];
        if (found) found.base += qty;
        else groups.push({ key: groupKey, id: id, name: name, amount: amount, base: qty });
      });
      groups.forEach(function (group) {
        if (group.base > MAX_QTY) group.base = MAX_QTY;
      });
      return groups;
    }

    function effectiveQty(group) {
      var over = qtyOverride[group.key];
      if (over && over.base === group.base && Number.isInteger(over.qty)) return over.qty;
      return group.base;
    }

    function setQty(group, qty) {
      var next = parseInt(qty, 10);
      if (!Number.isInteger(next)) return;
      if (next < 0) next = 0;
      if (next > MAX_QTY) next = MAX_QTY;
      qtyOverride[group.key] = { base: group.base, qty: next };
      lastKey = null;
      paint();
    }

    function orderLines(groups) {
      var lines = [];
      groups.forEach(function (group) {
        var qty = effectiveQty(group);
        if (qty < 1) return;
        lines.push({ id: group.id, name: group.name, amount: group.amount, qty: qty });
      });
      return lines;
    }

    function money(label) {
      return 'A$' + label;
    }

    function orderText(view) {
      var rows = (view.lines || []).map(function (line) {
        return line.qty + ' x ' + line.name + ' @ ' + C.formatMinor(line.unitMinor) + ' AUD';
      });
      return [
        'Coffeebreak order',
        'Store: ' + storeId,
        'Order reference: ' + (view.reference || ''),
        'Name: ' + buyer.name.trim(),
        'Email: ' + buyer.email.trim(),
        'Phone: ' + buyer.phone.trim(),
        'Delivery address: ' + buyer.address.trim(),
        'Currency: AUD',
        'Total: ' + view.totalLabel + ' AUD',
        'The buyer covers transfer fees.',
        C.PAYMENT_LABEL,
        'This email is an order note. It is not proof of payment.',
        rows.join('\n')
      ].join('\n');
    }

    function mailtoHref(view) {
      var subject = 'Coffeebreak order ' + (view.reference || 'draft');
      return 'mailto:' + C.ORDERS_EMAIL
        + '?cc=' + encodeURIComponent(COPY)
        + '&subject=' + encodeURIComponent(subject)
        + '&body=' + encodeURIComponent(orderText(view));
    }

    function payload(view) {
      return {
        name: buyer.name.trim(),
        email: buyer.email.trim(),
        phone: buyer.phone.trim(),
        address: buyer.address.trim(),
        store: String(storeId),
        items: (view.lines || []).map(function (line) {
          return line.qty + ' x ' + line.name + ' @ ' + C.formatMinor(line.unitMinor) + ' AUD';
        }).join('\n'),
        total: view.totalLabel + ' AUD',
        currency: 'AUD',
        reference: view.reference || '',
        payId: C.PAYID,
        fees: 'The buyer covers transfer fees.',
        note: 'This order is not proof of payment.',
        _subject: 'Coffeebreak order ' + (view.reference || 'draft'),
        _captcha: 'false',
        _cc: COPY,
        _replyto: buyer.email.trim(),
        _honey: ''
      };
    }

    function validBuyer() {
      if (!buyer.name.trim() || !buyer.address.trim() || !buyer.phone.trim()) return false;
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email.trim());
    }

    function button(text, className, onClick) {
      var node = document.createElement('button');
      node.type = 'button';
      node.textContent = text;
      node.style.minHeight = '44px';
      node.style.marginRight = '6px';
      if (className) node.className = className;
      node.addEventListener('click', onClick);
      return node;
    }

    function paint() {
      if (painting) return;
      painting = true;
      var items = [];
      try { items = (opts.getItems && opts.getItems()) || []; }
      catch (err) { items = []; }
      var groups = groupItems(items);
      var lines = orderLines(groups);
      var shipAmount = 0;
      if (typeof opts.shipping === 'function') {
        try { shipAmount = Number(opts.shipping()) || 0; } catch (err) { shipAmount = 0; }
      }
      if (shipAmount > 0) lines.push({ id: 'shipping', name: 'Shipping', amount: shipAmount, qty: 1 });
      var view = C.catalogueCheckout(lines, {
        currency: 'AUD',
        storeId: String(storeId),
        fulfilmentVerified: true,
        mode: 'manual-aud',
        previous: readPrev()
      });
      var signature = (view.ok ? (view.snapshotKey || 'empty') : view.error) + '|ship:' + shipAmount + '|' + groups.map(function (group) {
        return group.key + ':' + effectiveQty(group);
      }).join(',');
      if (lastKey === signature) {
        painting = false;
        return;
      }
      lastKey = signature;
      if (view.ok) {
        try {
          localStorage.setItem(key, JSON.stringify({
            snapshotKey: view.snapshotKey || '',
            reference: view.reference || null,
            paid: false,
            confirmed: false,
            status: 'draft'
          }));
        } catch (err) {}
      }
      var page = pageBuyer();
      if (page.fromPage) buyer = { name: page.name, email: page.email, phone: page.phone, address: page.address };
      el.replaceChildren();
      var box = document.createElement('div');
      box.id = 'cb-store-checkout';
      if (!view.ok) {
        var bad = document.createElement('p');
        bad.textContent = 'This cart total could not be read. No payment is requested.';
        box.appendChild(bad);
        el.appendChild(box);
        painting = false;
        return;
      }
      if (!lines.length) {
        var empty = document.createElement('p');
        empty.textContent = 'Add a priced item to place an order.';
        box.appendChild(empty);
        el.appendChild(box);
        painting = false;
        return;
      }
      groups.forEach(function (group) {
        var qty = effectiveQty(group);
        if (qty < 1) return;
        var row = document.createElement('div');
        row.style.margin = '8px 0';
        var name = document.createElement('strong');
        name.textContent = group.name;
        var meta = document.createElement('div');
        meta.textContent = 'A$' + group.amount + ' each';
        var controls = document.createElement('div');
        var input = document.createElement('input');
        input.type = 'number';
        input.min = '1';
        input.max = String(MAX_QTY);
        input.value = String(qty);
        input.setAttribute('aria-label', 'Quantity of ' + group.name);
        input.style.minHeight = '44px';
        input.style.width = '64px';
        input.addEventListener('change', function () { setQty(group, input.value); });
        controls.append(
          button('Reduce quantity', '', function () { setQty(group, qty - 1); }),
          input,
          button('Increase quantity', '', function () { setQty(group, qty + 1); }),
          button('Remove', '', function () { setQty(group, 0); })
        );
        row.append(name, meta, controls);
        box.appendChild(row);
      });
      if (shipAmount > 0) {
        var shipLine = document.createElement('p');
        shipLine.textContent = 'Shipping: ' + money(Number(shipAmount).toFixed(2));
        box.appendChild(shipLine);
      }
      var total = document.createElement('p');
      total.id = 'cb-order-total';
      total.textContent = 'Total: ' + money(view.totalLabel);
      var label = document.createElement('p');
      label.id = 'cb-payid-label';
      label.textContent = C.PAYMENT_LABEL;
      var ref = document.createElement('p');
      ref.id = 'cb-order-ref';
      ref.textContent = 'Order reference: ' + (view.reference || '');
      var fees = document.createElement('p');
      fees.textContent = 'The buyer covers transfer fees.';
      var limit = document.createElement('p');
      limit.textContent = 'This page does not mark a payment as received.';
      box.append(total, label, ref, fees, limit);
      if (typeof window.CB_STORE_NOTE === 'string' && window.CB_STORE_NOTE) {
        var restriction = document.createElement('p');
        restriction.textContent = String(window.CB_STORE_NOTE).replace(' and does not take payment', '');
        box.appendChild(restriction);
      }
      var form = document.createElement('form');
      form.id = 'cb-place-order-form';
      form.noValidate = true;
      var honey = document.createElement('input');
      honey.name = '_honey';
      honey.tabIndex = -1;
      honey.autocomplete = 'off';
      honey.setAttribute('aria-hidden', 'true');
      honey.style.position = 'absolute';
      honey.style.left = '-9999px';
      form.appendChild(honey);
      if (!page.fromPage) {
        form.append(
          labelled('Name', 'name', buyer.name),
          labelled('Email', 'email', buyer.email, 'email'),
          labelled('Phone', 'phone', buyer.phone, 'tel'),
          labelled('Delivery address', 'address', buyer.address)
        );
      }
      var submit = document.createElement('button');
      submit.type = 'submit';
      submit.id = 'cb-place-order';
      submit.textContent = 'Place order';
      submit.style.minHeight = '44px';
      var status = document.createElement('p');
      status.id = 'cb-order-status';
      form.appendChild(submit);
      form.appendChild(status);
      form.addEventListener('input', function () {
        if (page.fromPage) return;
        buyer.name = form.elements.name.value;
        buyer.email = form.elements.email.value;
        buyer.phone = form.elements.phone.value;
        buyer.address = form.elements.address.value;
      });
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (honey.value) return;
        var fresh = pageBuyer();
        if (fresh.fromPage) buyer = { name: fresh.name, email: fresh.email, phone: fresh.phone, address: fresh.address };
        if (typeof opts.validate === 'function' && opts.validate() === false) return;
        if (!validBuyer()) {
          status.textContent = 'Add your name, a valid email, a phone number and a delivery address.';
          if (form.reportValidity) form.reportValidity();
          return;
        }
        submit.disabled = true;
        status.textContent = 'Sending the order details. Payment is not verified.';
        fetch('https://formsubmit.co/ajax/' + C.ORDERS_EMAIL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload(view))
        }).then(function (res) {
          return res.json().then(function (body) { return body; }).catch(function () { return null; });
        }).then(function (body) {
          var ok = body && (body.success === true || body.success === 'true');
          if (ok) status.textContent = 'Order details were handed to the mailbox. Payment is not verified.';
          else showMail(view, status, 'The mailbox did not accept the order details yet. Payment is not verified.');
        }).catch(function () {
          showMail(view, status, 'The mailbox did not accept the order details yet. Payment is not verified.');
        }).then(function () { submit.disabled = false; });
      });
      box.appendChild(form);
      el.appendChild(box);
      painting = false;

      function showMail(current, statusNode, notice) {
        var href = mailtoHref(current);
        statusNode.textContent = notice + ' You can email the order with the link below.';
        var mail = box.querySelector('#cb-order-mail');
        if (!mail) {
          mail = document.createElement('a');
          mail.id = 'cb-order-mail';
          mail.textContent = 'Email this order';
          box.appendChild(mail);
        }
        mail.href = href;
        try { window.location.href = href; } catch (err) {}
      }
    }

    function labelled(text, name, value, type) {
      var wrap = document.createElement('label');
      wrap.style.display = 'block';
      wrap.style.margin = '8px 0';
      wrap.appendChild(document.createTextNode(text));
      var input = name === 'address' ? document.createElement('textarea') : document.createElement('input');
      input.name = name;
      input.value = value || '';
      input.required = true;
      if (type) input.type = type;
      input.style.display = 'block';
      input.style.width = '100%';
      input.style.minHeight = '44px';
      wrap.appendChild(input);
      return wrap;
    }

    paint();
    document.addEventListener('click', function () { paint(); });
    if (window.MutationObserver) {
      var obs = new MutationObserver(function () { paint(); });
      var lines = document.getElementById('lines');
      var tot = document.getElementById('tot');
      if (lines) obs.observe(lines, { childList: true, subtree: true, characterData: true });
      if (tot) obs.observe(tot, { childList: true, subtree: true, characterData: true });
    }
  }

  window.CBPay = {
    mount: mount,
    PAYID: C.PAYID,
    SOON: 'Price coming soon',
    label: function (n, cur) {
      return n == null ? 'Price coming soon' : 'A$' + (+n).toFixed(2) + (cur && cur !== 'AUD' ? '' : '');
    }
  };
})();
