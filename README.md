# payout. — digital product payout calculator

One page that answers two questions for anyone selling a digital product:
**what do I actually keep** on Gumroad, Payhip, Ko-fi, Lemon Squeezy and Etsy, and
**what should I charge** to keep a target amount — plus which plan wins at your monthly volume.

Live: https://hjj33776-lgtm.github.io/payout-compare/

## Why it exists

Platform fee pages list percentages; sellers feel the difference only when a payout lands.
Fixed fees (Gumroad's $0.50, Etsy's $0.20 listing) hit small prices hard, and paid plans
(Payhip Plus $29, Ko-fi Gold $12) only pay off above a volume nobody calculates in their head.
This page puts five platforms side by side at your price, line by line, and solves the
break-even point for you.

## Fees (read 15 December 2026)

| Platform | Plan | Per sale | Processing | Monthly |
|---|---|---|---|---|
| Gumroad | direct / profile | 10% + $0.50 | yours (card/PayPal) | $0 |
| Gumroad | Discover sale | 30% | included | $0 |
| Payhip | Free | 5% | yours (Stripe/PayPal) | $0 |
| Payhip | Plus | 2% | yours | $29 |
| Payhip | Pro | 0% | yours | $99 |
| Ko-fi | Shop | 5% | yours | $0 |
| Ko-fi | Gold | 0% | yours | $12 |
| Lemon Squeezy | Store | 5% + $0.50 | included | $0 |
| Etsy | digital download | $0.20 + 6.5% | 3% + $0.25 (US) | $0 |

Sources: gumroad.com/pricing · payhip.com/pricing · help.ko-fi.com (fees, Gold) ·
lemonsqueezy.com/pricing · help.etsy.com (payment processing fees). Etsy processing is
country-specific (South Korea: 6.5% + $0.30).

## Not included

Currency conversion, sales tax/VAT mechanics, refunds and chargebacks, payout fees,
Etsy's regional regulatory operating fee, income tax.

## Files

```
index.html        page (static, no build step)
assets/app.css    styles
assets/app.js     fee model, reverse pricing, monthly view, share link
robots.txt, sitemap.xml
```

`work/venture/payout_check.py` (one level up) runs 51 checks in headless Chrome against a
local server: per-platform payout numbers, PayPal/Stripe variants, Etsy off-site ads,
reverse pricing, plan break-even, share links, print CSS, 390/320 px layout, console errors.

## Privacy

No cookies, no analytics, no network requests after load. Numbers stay in the browser.
