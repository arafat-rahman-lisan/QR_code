# Quiz Mania 2.0 — JavaScript online gate

GitHub Pages hosts the mobile UI. Google Apps Script (JavaScript) runs on Google's servers and stores arrival serials in a private Google Sheet. Do not publish the participant roster, spreadsheet ID, access PIN, or email addresses in this repository.

## One-time activation

1. Upload your existing All_Participants.xlsx to Google Drive, open with Google Sheets, then File > Save as Google Sheets. Keep the spreadsheet private. Its tab must be named Participants; columns A:C must be Student ID, Name, Email. Blank names and malformed IDs are excluded until corrected. Do not edit serials while check-ins are running.
2. In the spreadsheet, Extensions > Apps Script. Replace Code.gs with the contents of apps-script/Code.gs in this repo.
3. In Apps Script Project Settings > Script properties, add VOLUNTEER_PIN and set it to your chosen three-digit code. Run setup once from the editor and authorize it. Setup adds Serial and Arrival Time columns.
4. Deploy > New deployment > Web app. Execute as Me, access Anyone. Copy the deployed /exec URL. Do not use /dev. If your organization blocks anonymous web apps, use a suitable account.
5. Edit config.js in GitHub, paste the /exec URL between the quotes, commit to main. GitHub Pages rebuilds. Verify from an incognito browser and two phones before the event.

Volunteer: volunteer.html. PIN is checked on the server. The QR tab generates the public participant URL. Excel shows all eligible names, masked IDs, serials and status, refreshes every 5 seconds when visible, and downloads a real XLSX. Participant: index.html; enter Name and ID; valid submissions get the next serial, duplicates get the same serial. Apps Script LockService serializes writes. Names/IDs must match normalized roster entries. No email is returned by the API. A short shared PIN is weak security; only use for this event, share it privately and disable the web app afterwards. A shared login attempt limit can temporarily block legitimate logins after repeated wrong codes. Name and ID matching is not proof of physical presence. Apps Script quotas apply. Test anonymous CORS and real-device synchronization after deploying. No Python required.
