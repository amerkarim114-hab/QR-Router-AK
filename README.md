# QR Router AK — Eng Amer Karim

A QR code generator and a dynamic-link router, both written from scratch in the browser.
No QR library, no build step, no server: byte-mode encoding, Reed–Solomon error correction
over GF(256), all eight masks scored with the standard penalty rules.

- **Live:** https://amerkarim114-hab.github.io/QR-Router-AK/
- **Author:** Eng Amer Karim — https://eng-amer-karim.vercel.app/

## What it does

| Area | Detail |
| --- | --- |
| Encoder | Byte mode, versions 1–10, levels L/M/Q/H, quiet zone, format and version info |
| Masks | All eight patterns generated and scored with the four standard penalty rules |
| Export | PNG (12 px per module) and vector SVG |
| Dynamic links | Six-character permanent IDs, destination editable any time |
| Router | `#/r/<id>` resolves from `localStorage`, then from `links.json` next to the site, then redirects |
| Portability | Export and import `links.json` so a printed code works for anyone |
| UI | Arabic/English (RTL/LTR), dark and light theme |

## Verified, not assumed

`verify.mjs` compares every version (1–10) at every level (L/M/Q/H) against a reference
implementation, module by module:

```
$ node verify.mjs
v 1  L:ok  M:ok  Q:ok  H:ok
...
v10  L:ok  M:ok  Q:ok  H:ok
passed 40, failed 0
```

The block-order bug that broke version 5 was found by this script: when data codewords do
not divide evenly, the **shorter blocks come first**. Run it before publishing.

## Run locally

```bash
python3 -m http.server 8080
# generator: http://localhost:8080
# router:    http://localhost:8080/#/r/<id>
```

`verify.mjs` needs the reference package once: `npm i qrcode`.

## Structure

```
index.html          generator + link manager
docs.html           documentation (Arabic)
verify.mjs          cross-checks every version and level
assets/qr.js        encoder: GF(256), Reed–Solomon, matrix, masks, penalty
assets/app.js       UI, links, router
assets/app.css      design system
assets/amer.png     project author
```

## Limits

- Byte mode only: numeric or alphanumeric content still uses a byte-mode QR, so it can pick a larger version than strictly necessary.
- Maximum version 10 (57×57 modules).
- No centre logo, which would need level H plus its own mask correction.

Built and maintained by Eng Amer Karim.
