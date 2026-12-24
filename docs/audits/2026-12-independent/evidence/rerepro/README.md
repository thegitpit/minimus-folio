# Coordinator re-repro

Pin: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`

Local pin demo: `http://127.0.0.1:4199/` (`dist-demo/serve.mjs`)

Live demo: https://thegitpit.github.io/minimus-folio/

Live help: https://thegitpit.github.io/minimus-folio/help/

Browser: Google Chrome 157.0.8103.50, Playwright persistent context, headless

Viewports: 1440×900 desktop, 390×844 phone

Live `app.js` SHA-256 matched the pin `dist-demo` build: `2272a2be6ac794a151656768fa49c5eb92404b560184ddc4310068a8771bda97`. Live `index.html` also matched.

Node: v24.24.0

Logs: `log.json`, `followup-log.json`, `cli/`

Shots: `shots/`

Capture proof: `capture-passwd.png` shows a local `/etc/passwd` render written into a disposable center. Proof only.
