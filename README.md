# Quiz Mania 2.0 — JSON / TXT edition

No Python, Google Sheets, Firebase, Supabase or database account. The front end is HTML/CSS/JS and a single Node.js process reads/writes private files. GitHub Pages is static and cannot write to JSON/TXT, so the Node process must remain running. Do not deploy multiple server instances using the same file.

## Start
1. Install Node.js LTS. Download/clone this repository. Copy the data/participants.json from your earlier Quiz_Mania_Simple_Full.zip into the data folder (array of {student_id,name}).
2. Double-click START.bat (or run node server.js). No npm install. On the PC open http://localhost:8000/volunteer.html. Same-Wi-Fi phones can use the printed LAN address. PIN defaults to 001.
3. For a temporary public test, install cloudflared (winget install --id Cloudflare.cloudflared), open a fresh terminal if needed, then run PUBLIC_LINK.bat while Node is running. Copy the HTTPS trycloudflare.com URL. Keep both windows open.
4. On the GitHub Pages volunteer page, enter the HTTPS server URL in the connection field and press Connect, then enter 001. QR contains the GitHub Pages participant URL with the shared server URL. Every phone connects to the same server. You can alternatively open the tunnel's own /volunteer.html directly. Quick Tunnel URLs change after restart and have no uptime guarantee; use a stable HTTPS host for reliable production.
5. QR is generated via the QRServer public service using only the participant page URL; Excel uses the SheetJS CDN. Excel refreshes when visible and downloads XLSX. Internet required for these two libraries/services. If QR doesn't load, share the displayed URL.
6. Check-in saves data/arrivals.json atomically and regenerates data/arrivals.txt (tab-separated). JSON is authoritative; if TXT write fails it is rebuilt at next startup. Copy both files for backup after the event; do not edit them while running. Blank names and malformed IDs excluded until corrected.

The data folder is ignored by Git and never served by the HTTP server. The PIN 001 is deliberately weak; keep the temporary URL limited to event attendees, avoid exposing private data, and stop the tunnel when finished. Volunteer table masks IDs and does not return emails. Login attempts are globally limited (can temporarily block volunteers); PIN alone is not strong public authentication. Name/ID matching cannot prove physical presence. No fake localStorage attendance or browser-only counters.
