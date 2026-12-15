/* payout. — digital product payout calculator
   Fee rates read from each platform's own page on 2026-12-15 (see the fee table in index.html).
   No dependencies, no network calls, nothing stored. */
(function () {
  'use strict';

  /* Card / wallet processing for the platforms that do not include it
     (Payhip, Ko-fi, Gumroad direct). US published rates:
     Stripe 2.9% + $0.30 · PayPal 3.49% + $0.49. */
  var PROC = {
    'stripe-us': { pct: 0.029, fixed: 0.30, label: 'Stripe (US)' },
    'paypal-us': { pct: 0.0349, fixed: 0.49, label: 'PayPal (US)' }
  };

  /* Etsy sets its processing rate by the country of the seller's bank account. */
  var ETSY_PROC = { pct: 0.03, fixed: 0.25 };
  var ETSY_AD_CAP = 100;   /* off-site ads: 12–15% of the order, capped at $100 per order */

  var PLATFORMS = [
    { id: 'payhip-free', name: 'Payhip Free', sub: '5% + processing', pct: 0.05, fixed: 0, monthly: 0, proc: true,
      basis: 'The 5% is Payhip’s; your own Stripe or PayPal fee is charged on top.' },
    { id: 'payhip-plus', name: 'Payhip Plus', sub: '2% + processing', pct: 0.02, fixed: 0, monthly: 29, proc: true,
      basis: '$29 a month lowers the platform fee to 2%. It only wins above a certain volume — see the monthly view.' },
    { id: 'payhip-pro', name: 'Payhip Pro', sub: '0% + processing', pct: 0, fixed: 0, monthly: 99, proc: true,
      basis: '$99 a month removes the platform fee: you pay only your processor.' },
    { id: 'kofi', name: 'Ko-fi Shop', sub: '5% + processing', pct: 0.05, fixed: 0, monthly: 0, proc: true,
      basis: '5% service fee on shop sales; your own Stripe or PayPal fee applies on top.' },
    { id: 'kofi-gold', name: 'Ko-fi Gold', sub: '0% + processing', pct: 0, fixed: 0, monthly: 12, proc: true,
      basis: '$12 a month removes the 5% service fee. Processing still applies.' },
    { id: 'gumroad', name: 'Gumroad', sub: '10% + $0.50 + processing', pct: 0.10, fixed: 0.50, monthly: 0, proc: true,
      basis: 'Gumroad adds card processing (2.9% + $0.30) or PayPal fees on top of its 10% + $0.50. Sales through Gumroad Discover are a flat 30% with processing included, and direct sales drop to 5% + $0.50 once you pass $20,000 in a month.' },
    { id: 'etsy', name: 'Etsy (digital)', sub: '6.5% + $0.20 + processing', pct: 0.065, fixed: 0.20, monthly: 0, proc: true, etsy: true,
      basis: '$0.20 per listing and at each 4-month renewal (shown per sale here), 6.5% on the order, 3% + $0.25 US processing on the tax-inclusive total. An off-site ad order adds 12–15%, capped at $100 per order.' }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return (Math.round(n * 100) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pctFmt = function (x) { return (Math.round(x * 1000) / 10).toFixed(1).replace(/\.0$/, '') + '%'; };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var ceil2 = function (n) { return Math.ceil(n * 100) / 100; };

  function num(el, decimals) {
    if (!el) return 0;
    var raw = String(el.value || '').replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '');
    var v = parseFloat(raw);
    if (!isFinite(v) || v < 0) return 0;
    return Math.min(v, 1000000);
  }

  function state() {
    return {
      price: num($('price'), true),
      units: Math.round(num($('units'), false)),
      proc: PROC[$('proc') ? $('proc').value : 'stripe-us'] || PROC['stripe-us'],
      offsite: parseFloat($('offsite') ? $('offsite').value : '0') || 0
    };
  }

  function procRate(p, s) { return p.etsy ? ETSY_PROC : s.proc; }

  /* Every fee line, rounded to cents first, so the lines always add up to the total. */
  function feesFor(p, price, s) {
    var lines = [];
    if (p.pct) lines.push([pctFmt(p.pct) + ' platform fee', r2(price * p.pct)]);
    if (p.fixed) lines.push([p.etsy ? '$0.20 listing / renewal' : 'Fixed fee', r2(p.fixed)]);
    if (p.proc) {
      var pr = procRate(p, s);
      lines.push([(p.etsy ? 'Etsy processing' : pr.label) + ' ' + pctFmt(pr.pct) + ' + ' + fmt(pr.fixed), r2(price * pr.pct + pr.fixed)]);
    }
    if (p.etsy && s.offsite > 0) {
      var ad = price * s.offsite;
      var adShown = Math.min(ad, ETSY_AD_CAP);
      lines.push(['Off-site ad ' + pctFmt(s.offsite) + (ad > ETSY_AD_CAP ? ' (capped at $100)' : ''), r2(adShown)]);
    }
    var total = r2(lines.reduce(function (sum, l) { return sum + l[1]; }, 0));
    var net = r2(price - total);
    return { lines: lines, total: total, net: net, eff: price > 0 ? total / price : 0 };
  }

  /* Price that leaves `target` after fees. Ad fees are capped, so solve twice. */
  function priceToKeep(p, target, s) {
    var a = p.pct + (p.proc ? procRate(p, s).pct : 0);
    var b = p.fixed + (p.proc ? procRate(p, s).fixed : 0);
    if (p.etsy) a += s.offsite;
    if (a >= 1) return 0;
    var price = (target + b) / (1 - a);
    if (p.etsy && s.offsite > 0 && price * s.offsite > ETSY_AD_CAP) {
      price = (target + b + ETSY_AD_CAP) / (1 - (a - s.offsite));
    }
    return price;
  }

  function esc(t) {
    return String(t).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function render() {
    var s = state();
    var price = s.price;
    var rows = PLATFORMS.map(function (p) {
      var f = feesFor(p, price, s);
      return { p: p, f: f, net: f.net, eff: f.eff, monthly: r2(s.units * f.net - p.monthly) };
    });
    var sorted = rows.slice().sort(function (a, b) { return b.net - a.net; });
    var best = sorted[0], second = sorted[1], worst = sorted[sorted.length - 1];

    var badge = $('modeBadge');
    if (badge) badge.textContent = price > 0 ? 'per ' + fmt(price) + ' sale' : 'type a price';

    var verdict = $('verdict');
    if (verdict) {
      if (!price) {
        verdict.innerHTML = 'Enter a list price to see what each platform pays you.';
      } else {
        var tie = second && Math.abs(second.net - best.net) < 0.005;
        verdict.innerHTML = 'At <b>' + fmt(price) + '</b>, ' +
          (tie ? '<b>' + esc(best.p.name) + '</b> and <b>' + esc(second.p.name) + '</b> tie' : '<b>' + esc(best.p.name) + '</b> pays you the most') +
          ' per sale: <b>' + fmt(best.net) + '</b>, ' + fmt(best.net - worst.net) + ' more than ' + esc(worst.p.name) + ' (' + fmt(worst.net) + ').' +
          (best.p.monthly ? ' ' + esc(best.p.name) + ' carries a ' + fmt(best.p.monthly) + '/month plan fee, so the monthly view decides whether it really wins.' : '');
      }
    }

    var box = $('plats');
    if (box) {
      box.innerHTML = sorted.map(function (r) {
        var isBest = price > 0 && Math.abs(r.net - best.net) < 0.005;
        var feeRows = r.f.lines.map(function (l) {
          return '<div class="fr"><span>' + esc(l[0]) + '</span><b>−' + fmt(l[1]) + '</b></div>';
        }).join('');
        return '<article class="plat' + (isBest ? ' best' : '') + '" data-id="' + r.p.id + '">' +
          '<h3>' + esc(r.p.name) + '<span class="eff">' + (price ? pctFmt(r.eff) : '') + '</span></h3>' +
          '<div class="net">' + (price ? fmt(r.net) : '—') + '</div>' +
          '<div class="eff">' + esc(r.p.sub) + (r.p.monthly ? ' · ' + fmt(r.p.monthly) + '/mo' : '') + '</div>' +
          '<div class="bar"><span style="width:' + Math.max(2, Math.min(100, (price ? r.net / price : 0) * 100)) + '%"></span></div>' +
          '<button type="button" class="more" data-more="1">fees ' + (price ? '−' + fmt(r.f.total) : '') + '</button>' +
          '<div class="brk">' + feeRows + '<div class="fr tot"><span>Net before income tax</span><b>' + (price ? fmt(r.net) : '—') + '</b></div>' +
            '<p class="micro">' + esc(r.p.basis) + '</p></div>' +
          '</article>';
      }).join('');
      box.querySelectorAll('[data-more]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var card = btn.closest('.plat');
          var open = card.classList.toggle('open');
          var row = rows.filter(function (r) { return r.p.id === card.getAttribute('data-id'); })[0];
          btn.textContent = open ? 'hide fees' : 'fees ' + (price ? '−' + fmt(row.f.total) : '');
        });
      });
    }

    /* target payout */
    var target = num($('targetKeep'), true);
    var tList = $('targetList');
    if (tList) {
      if (!target) {
        tList.innerHTML = '<p class="micro">Type how much you want to keep per sale.</p>';
      } else {
        var tRows = PLATFORMS.map(function (p) { return { p: p, asked: priceToKeep(p, target, s) }; })
          .sort(function (a, b) { return a.asked - b.asked; });
        tList.innerHTML = tRows.map(function (r, i) {
          return '<div class="trow"><span class="nm">' + esc(r.p.name) +
            '<small>' + esc(r.p.sub) + (r.p.monthly ? ' · ' + fmt(r.p.monthly) + '/mo' : '') + '</small></span>' +
            '<span class="pr">' + fmt(ceil2(r.asked)) + (i === 0 ? '<small>lowest price</small>' : '<small>&nbsp;</small>') + '</span></div>';
        }).join('');
      }
    }

    /* monthly view */
    var lead = $('monthlyLead');
    if (lead) {
      lead.innerHTML = s.units && price
        ? 'At <b>' + s.units + ' sales a month</b> of <b>' + fmt(price) + '</b> (' + fmt(s.units * price) + '), a paid plan has to earn back its own monthly fee:'
        : 'Add a price and a monthly sales number to compare plans over a month.';
    }
    var tbody = $('monthlyTable') ? $('monthlyTable').querySelector('tbody') : null;
    if (tbody) {
      var mRows = rows.slice().sort(function (a, b) { return b.monthly - a.monthly; });
      var mBest = mRows[0];
      tbody.innerHTML = mRows.map(function (r) {
        var feesTotal = s.units ? r2(s.units * r.f.total + r.p.monthly) : 0;
        return '<tr' + (r === mBest && s.units > 0 ? ' class="win"' : '') + '>' +
          '<td>' + esc(r.p.name) + '</td>' +
          '<td>' + (price ? fmt(r.net) : '—') + '</td>' +
          '<td>' + (s.units ? fmt(feesTotal) + (r.p.monthly ? ' <small>(incl. ' + fmt(r.p.monthly) + ' plan)</small>' : '') : '—') + '</td>' +
          '<td>' + (s.units && price ? fmt(r.monthly) : '—') + '</td></tr>';
      }).join('');

      var be = $('breakEven');
      if (be) {
        if (price > 0) {
          var plusUnits = Math.ceil(29 / (0.03 * price));
          var proUnits = Math.ceil(99 / (0.05 * price));
          var goldUnits = Math.ceil(12 / (0.05 * price));
          be.innerHTML = 'Plan maths at this price: <b>Payhip Plus</b> ($29, 2% instead of 5%) is ahead from <b>' + plusUnits +
            ' sales a month</b> (' + fmt(plusUnits * price) + ' in sales); <b>Payhip Pro</b> ($99, 0%) from <b>' + proUnits +
            ' sales</b> (' + fmt(proUnits * price) + '); <b>Ko-fi Gold</b> ($12, 0% instead of 5%) from <b>' + goldUnits +
            ' sales</b> (' + fmt(goldUnits * price) + '). One sale fewer and the free plan keeps you ahead.' +
            (s.units ? ' At your ' + s.units + ' sales a month the winner is <b>' + esc(mBest.p.name) + '</b>, keeping ' + fmt(mBest.monthly) + '.' : '');
        } else {
          be.textContent = 'Enter a price to see when the paid plans pay off.';
        }
      }
    }
  }

  function cleanMoney(id, decimals) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var v = el.value.replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '');
      if (decimals) {
        var parts = v.split('.');
        if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
        if (parts[1] && parts[1].length > 2) v = parts[0] + '.' + parts[1].slice(0, 2);
      }
      if (v !== el.value) el.value = v;
      render();
    });
  }

  function shareURL() {
    var s = state();
    var q = new URLSearchParams({ price: String(s.price), proc: $('proc').value, units: String(s.units), offsite: String(s.offsite) });
    return location.origin + location.pathname + '?' + q.toString();
  }

  function loadQuery() {
    if (!location.search) return;
    var q = new URLSearchParams(location.search);
    [['price', 'price'], ['units', 'units'], ['proc', 'proc'], ['offsite', 'offsite']].forEach(function (pair) {
      if (q.has(pair[0]) && $(pair[1])) $(pair[1]).value = q.get(pair[0]);
    });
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
