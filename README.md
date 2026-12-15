# Quiz Mania 2.0 — QR gate

One shared check-in server; mobile participant form and volunteer dashboard.

## Start on Windows (trusted local Wi-Fi)
1. Clone or download this private repository. Extract if needed.
2. Copy `data/participants.json` from your earlier Quiz_Mania_Simple_Full.zip into this project's `data` folder. Alternatively place All_Participants.xlsx in the project root. The server imports valid named records from either source; incomplete rows require correction.
3. Double-click START.bat. Python 3.9+ and first-run internet for qrcode/openpyxl are required. Keep the terminal open and allow private-network firewall access.
4. Open the LAN address printed in the terminal on each volunteer phone (same Wi-Fi). Tap Volunteer, enter 001, then QR or Excel. Choose the host's Wi-Fi address for QR. Participants scan that QR, enter registered name and ID, and get a valid/invalid popup and arrival serial. Excel shows all eligible participants with serial beside each arrived participant; download a real XLSX.
5. The host PC can open http://127.0.0.1:8000/volunteer.html. One server per event. Attendance persists in data/arrivals.json. Back up that file before changing the roster.

The shared PIN 001 is intentionally only for a trusted LAN, not secure public Internet authentication. Do not expose the server directly to the Internet. GitHub Pages cannot run Python or provide synchronized writes. Public deployment needs HTTPS, persistent server storage, and stronger volunteer authentication. Private participant files and attendance are excluded by .gitignore. No names, IDs or emails are published in the repository. Name and ID matching alone does not prove physical attendance.
