/* payout. — digital product payout calculator
   Fees: read from each platform's own page on 2026-12-15 (see the fee table in index.html).
   No dependencies, no network calls, nothing stored. */
(function () {
  'use strict';

  var PROC = {
    'stripe-us': { pct: 0.029, fixed: 0.30, label: 'Stripe (US)' },
    'paypal-us': { pct: 0.0349, fixed: 0.49, label: 'PayPal (US)' },
    'stripe-other': { pct: 0.035, fixed: 0.30, label: 'Stripe (non-US)' }
  };

  /* Etsy processing is set by Etsy by the country of the bank account, not by your processor. */
  var ETSY_PROC = { pct: 0.03, fixed: 0.25 };

  var PLATFORMS = [
    { id: 'gumroad', name: 'Gumroad', sub: '10% + $0.50', pct: 0.10, fixed: 0.50, monthly: 0, proc: false,
      basis: 'Card processing included. Merchant of record, so sales tax is handled for you.' },
    { id: 'payhip-free', name: 'Payhip Free', sub: '5% + processing', pct: 0.05, fixed: 0, monthly: 0, proc: true,
      basis: 'The 5% is Payhip’s; Stripe or PayPal takes its own cut on top.' },
    { id: 'payhip-plus', name: 'Payhip Plus', sub: '2% + processing', pct: 0.02, fixed: 0, monthly: 29, proc: true,
      basis: 'Lower rate for $29 a month. Worth it only above a certain volume — see the monthly view.' },
    { id: 'kofi', name: 'Ko-fi Shop', sub: '5% + processing', pct: 0.05, fixed: 0, monthly: 0, proc: true,
      basis: '5% service fee on shop sales; your own Stripe/PayPal fee applies on top.' },
    { id: 'kofi-gold', name: 'Ko-fi Gold', sub: '0% + processing', pct: 0, fixed: 0, monthly: 12, proc: true,
      basis: '$12 a month removes the 5% service fee. Processing still applies.' },
    { id: 'lemon', name: 'Lemon Squeezy', sub: '5% + $0.50', pct: 0.05, fixed: 0.50, monthly: 0, proc: false,
      basis: 'Processing included. Merchant of record, so sales tax is handled for you.' },
    { id: 'etsy', name: 'Etsy (digital)', sub: '6.5% + $0.20 + processing', pct: 0.065, fixed: 0.20, monthly: 0, proc: true, etsy: true,
      basis: '$0.20 listing per sale, 6.5% transaction, US processing 3% + $0.25. Off-site ad clicks add 12–15%.' }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pctFmt = function (x) { return (Math.round(x * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%'; };
  var round2 = function (n) { return Math.round(n * 100) / 100; };

  function moneyValue(el, allowDecimal) {
    if (!el) return 0;
    var raw = String(el.value || '').replace(/[^0-9.]/g, '');
    if (!allowDecimal) raw = raw.replace(/\./g, '');
    var parts = raw.split('.');
    if (parts.length > 2) raw = parts[0] + '.' + parts.slice(1).join('');
    var v = parseFloat(raw);
    if (!isFinite(v) || v < 0) return 0;
    return Math.min(v, 1000000);
  }

  function state() {
    var proc = PROC[$('proc') ? $('proc').value : 'stripe-us'] || PROC['stripe-us'];
    return {
      price: moneyValue($('price'), true),
      units: Math.round(moneyValue($('units'), false)),
      proc: proc,
      offsite: parseFloat($('offsite') ? $('offsite').value : '0') || 0
    };
  }

  /* Fee lines for one platform at one price. */
  function feesFor(p, price, s) {
    var lines = [];
    var platformFee = price * p.pct + p.fixed;
    if (p.pct) lines.push([p.pct * 100 + '% platform fee', price * p.pct]);
    if (p.etsy && p.fixed) lines.push(['$0.20 listing fee', p.fixed]);
    else if (!p.etsy && p.fixed) lines.push(['Fixed fee', p.fixed]);
    if (p.proc) {
      var pr = p.etsy ? ETSY_PROC : s.proc;
      var pf = price * pr.pct + pr.fixed;
      lines.push([(p.etsy ? 'Etsy processing' : pr.label) + ' ' + pctFmt(pr.pct) + ' + ' + fmt(pr.fixed), pf]);
      platformFee = price * p.pct + p.fixed;
    } else {
      lines.push(['Card processing', 0, 'included']);
    }
    if (p.etsy && s.offsite > 0) lines.push(['Off-site ad (' + pctFmt(s.offsite) + ')', price * s.offsite]);
    var total = lines.reduce(function (sum, l) { return sum + (l[1] || 0); }, 0);
    return { lines: lines, total: total, keep: price - total, eff: price > 0 ? total / price : 0 };
  }

  function priceToKeep(p, target, s) {
    var a = p.pct + (p.proc ? (p.etsy ? ETSY_PROC.pct : s.proc.pct) : 0) + (p.etsy ? s.offsite : 0);
    var b = p.fixed + (p.proc ? (p.etsy ? ETSY_PROC.fixed : s.proc.fixed) : 0);
    if (a >= 1) return 0;
    return (target + b) / (1 - a);
  }

  function render() {
    var s = state();
    var price = s.price;
    var rows = PLATFORMS.map(function (p) {
      var f = feesFor(p, price, s);
      return { p: p, f: f, keep: f.keep, eff: f.eff, monthly: s.units * f.keep - p.monthly };
    });
    var sorted = rows.slice().sort(function (a, b) { return b.keep - a.keep; });
    var best = sorted[0], worst = sorted[sorted.length - 1];

    /* badge + verdict */
    var badge = $('modeBadge');
    if (badge) badge.textContent = price > 0 ? 'per ' + fmt(price) + ' sale' : 'type a price';

    var verdict = $('verdict');
    if (verdict) {
      if (!price) {
        verdict.innerHTML = 'Enter a list price to see what each platform pays you.';
      } else {
        var gap = best.keep - worst.keep;
        verdict.innerHTML = 'At <b>' + fmt(price) + '</b>, <b>' + esc(best.p.name) + '</b> pays you the most per sale: <b>' + fmt(best.keep) +
          '</b>, ' + fmt(gap) + ' more than ' + esc(worst.p.name) + ' (' + fmt(worst.keep) + ').' +
          (best.p.monthly ? ' It carries a ' + fmt(best.p.monthly) + '/month plan fee, so check the monthly view before switching.' : '');
      }
    }

    /* platform cards, cheapest first */
    var box = $('plats');
    if (box) {
      box.innerHTML = sorted.map(function (r) {
        var isBest = r === best && price > 0;
        var feeRows = r.f.lines.map(function (l) {
          return '<div class="fr"><span>' + esc(l[0]) + '</span><b>' + (l[2] ? l[2] : '−' + fmt(l[1])) + '</b></div>';
        }).join('');
        return '<article class="plat' + (isBest ? ' best' : '') + '" data-id="' + r.p.id + '">' +
          '<h3>' + esc(r.p.name) + '<span class="eff">' + pctFmt(r.eff) + '</span></h3>' +
          '<div class="net">' + (price ? fmt(r.keep) : '—') + '</div>' +
          '<div class="eff">' + esc(r.p.sub) + '</div>' +
          '<div class="bar"><span style="width:' + Math.max(2, Math.min(100, r.keep / (price || 1) * 100)) + '%"></span></div>' +
          '<button type="button" class="more" data-more="1">fees ' + (price ? '−' + fmt(r.f.total) : '') + '</button>' +
          '<div class="brk">' + feeRows + '<div class="fr tot"><span>You keep</span><b>' + (price ? fmt(r.keep) : '—') + '</b></div>' +
            '<p class="micro">' + esc(r.p.basis) + '</p></div>' +
          '</article>';
      }).join('');
      box.querySelectorAll('[data-more]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var card = btn.closest('.plat');
          var open = card.classList.toggle('open');
          btn.textContent = (open ? 'hide' : 'fees ' + (price ? '−' + fmt(rows.filter(function (r) {
            return r.p.id === card.getAttribute('data-id');
          })[0].f.total) : ''));
        });
      });
    }

    /* target payout */
    var tEl = $('targetKeep');
    var target = tEl ? moneyValue(tEl, true) : 0;
    var tList = $('targetList');
    if (tList) {
      if (!target) {
        tList.innerHTML = '<p class="micro">Type how much you want to keep per sale.</p>';
      } else {
        var tRows = PLATFORMS.map(function (p) {
          var asked = priceToKeep(p, target, s);
          return { p: p, asked: asked };
        }).sort(function (a, b) { return a.asked - b.asked; });
        tList.innerHTML = tRows.map(function (r, i) {
          return '<div class="trow"><span class="nm">' + esc(r.p.name) +
            '<small>' + esc(r.p.sub) + ' · you keep ' + fmt(target) + '</small></span>' +
            '<span class="pr">' + fmt(Math.ceil(r.asked * 100) / 100) + (i === 0 ? '<small>cheapest price</small>' : '<small>&nbsp;</small>') + '</span></div>';
        }).join('');
      }
    }

    /* monthly view */
    var lead = $('monthlyLead');
    if (lead) {
      lead.innerHTML = s.units && price
        ? 'At <b>' + s.units + ' sales a month</b> of <b>' + fmt(price) + '</b>, a paid plan has to beat its own monthly fee:'
        : 'Add a price and a monthly sales number to compare plans over a month.';
    }
    var tbody = $('monthlyTable') ? $('monthlyTable').querySelector('tbody') : null;
    if (tbody) {
      var mRows = rows.slice().sort(function (a, b) { return b.monthly - a.monthly; });
      var mBest = mRows[0];
      var totalSales = s.units * price;
      tbody.innerHTML = mRows.map(function (r) {
        var feesTotal = s.units * r.f.total + r.p.monthly;
        return '<tr' + (r === mBest && s.units > 0 ? ' class="win"' : '') + '>' +
          '<td>' + esc(r.p.name) + '</td>' +
          '<td>' + (price ? fmt(r.keep) : '—') + '</td>' +
          '<td>' + (s.units ? fmt(feesTotal) + (r.p.monthly ? ' <small>(incl. ' + fmt(r.p.monthly) + ' plan)</small>' : '') : '—') + '</td>' +
          '<td>' + (s.units && price ? fmt(r.monthly) : '—') + '</td></tr>';
      }).join('');

      var be = $('breakEven');
      if (be) {
        if (price > 0) {
          var plusUnits = Math.ceil(29 / (0.03 * price));
          var goldUnits = Math.ceil(12 / (0.05 * price));
          be.innerHTML = 'Plan maths at this price: <b>Payhip Plus</b> ($29) beats Payhip Free once you pass <b>' + plusUnits +
            ' sales a month</b> (' + fmt(plusUnits * price) + ' in sales). <b>Ko-fi Gold</b> ($12) beats Ko-fi Shop past <b>' +
            goldUnits + ' sales a month</b> (' + fmt(goldUnits * price) + ' in sales).' +
            (s.units ? ' At your ' + s.units + ' sales (' + fmt(totalSales) + '), the winner is <b>' + esc(mBest.p.name) + '</b> with ' + fmt(mBest.monthly) + ' kept.' : '');
        } else {
          be.textContent = 'Enter a price to see when the paid plans pay off.';
        }
      }
    }
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- input wiring ---------- */
  function cleanMoney(id, decimals) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var v = el.value.replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '');
      if (decimals) {
        var p = v.split('.');
        if (p.length > 2) v = p[0] + '.' + p.slice(1).join('');
        if (p[1] && p[1].length > 2) v = p[0] + '.' + p[1].slice(0, 2);
      }
      if (v !== el.value) el.value = v;
      render();
    });
  }

  function shareURL() {
    var s = state();
    var q = new URLSearchParams({
      price: String(s.price), proc: $('proc').value, units: String(s.units), offsite: String(s.offsite)
    });
    return location.origin + location.pathname + '?' + q.toString();
  }

  function loadQuery() {
    if (!location.search) return;
    var q = new URLSearchParams(location.search);
    if (q.has('price') && $('price')) $('price').value = q.get('price');
    if (q.has('units') && $('units')) $('units').value = q.get('units');
    if (q.has('proc') && $('proc')) $('proc').value = q.get('proc');
    if (q.has('offsite') && $('offsite')) $('offsite').value = q.get('offsite');
  }

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    loadQuery();
    cleanMoney('price', true);
    cleanMoney('units', false);
    ['proc', 'offsite'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    var t = $('targetKeep');
    if (t) t.addEventListener('input', function () {
      var v = t.value.replace(/[^0-9.]/g, '');
      if (v !== t.value) t.value = v;
      render();
    });
    document.querySelectorAll('[data-quick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-quick]').forEach(function (b) { b.removeAttribute('aria-pressed'); });
        btn.setAttribute('aria-pressed', 'true');
        if ($('price')) $('price').value = btn.getAttribute('data-quick');
        render();
      });
    });
    var share = $('btnShare');
    if (share) share.addEventListener('click', function () {
      var url = shareURL();
      var done = function () {
        var old = share.textContent;
        share.textContent = 'Link copied';
        setTimeout(function () { share.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); });
      } else { window.prompt('Copy this link', url); }
    });
    var print = $('btnPrint');
    if (print) print.addEventListener('click', function () { window.print(); });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
