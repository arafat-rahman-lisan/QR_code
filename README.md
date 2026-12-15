# Quiz Mania 2.0 — Single JSON edition

All participant data lives in data/participants.json. Name, student ID, email, serial, status and arrival_time stay together in each row. Serial is automatically written into the same participant record on check-in. participants.txt is regenerated from the master JSON; it is a read-only mirror, not a second editable database. Existing arrivals.json is migrated once and renamed as a backup. Back up the data folder before updating. To edit manually, stop Node first, edit the master JSON, then restart; do not edit TXT. Duplicate or invalid serials are rejected. Missing or invalid names/IDs stay in the master as Needs review but cannot check in.

## Run
1. Install Node.js LTS. Copy data/participants.json from your private roster into the repo data folder. If updating an existing event, keep the existing data files (including arrivals.json) instead of replacing them with an empty roster.
2. Run START.bat. Open http://localhost:8000/volunteer.html. Volunteer PIN defaults to 001.
3. Same Wi-Fi: use the LAN volunteer URL printed in the terminal on the volunteer phone. For public mobile access install cloudflared (winget install --id Cloudflare.cloudflared), run PUBLIC_LINK.bat and open the printed HTTPS URL followed by /volunteer.html. Share this link with all volunteers; no per-phone server configuration is needed. Keep both windows open.
4. Enter PIN, tap QR or Excel. Participant scans QR, enters name and ID, sees valid/invalid popup and serial. Excel refreshes and downloads XLSX.
5. GitHub Pages is optional: it cannot write files. To use it, set the public HTTPS server URL in config.js once, or connect on the volunteer page. The QR embeds the server URL. Do not expose the data folder. No Python or database account.

One Node process only. PIN 001 is weak public authentication; use only for a short event and stop the tunnel afterwards. Shared login attempt limits may temporarily block volunteers. No email or full ID is returned by the dashboard. QR and Excel use external services/CDN. The master JSON and TXT contain personal information; keep them private. If TXT export fails, JSON remains authoritative and TXT is rebuilt on restart. Quick Tunnel is temporary and not guaranteed to stay online. Test with multiple phones before the event.
