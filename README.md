# Dr. Aishwarya Gupta

[Visit the portfolio](https://dr-aishwarya-gupta.vercel.app) · [Download the résumé](https://dr-aishwarya-gupta.vercel.app/Aishwarya-Gupta-Resume.pdf)

Selected projects in enterprise AI, multilingual speech recognition, meeting analytics and risk prediction, alongside nine research publications.

## Run locally

From the repository root, run `python3 -m http.server 8000 --directory site` and open [localhost:8000](http://localhost:8000). No package installation or build step is required.

## Update the site

- Edit text and links in `site/index.html`, presentation in `site/style.css`, and navigation and waveform behavior in `site/main.js`.
- Edit `resume.html` and print from Chrome to A4 PDF with headers and footers off. Save to `site/Aishwarya-Gupta-Resume.pdf`.
- Vercel serves `site/` using the settings in `vercel.json`. To publish a change with the Vercel CLI, run `vercel link` from the repository root, select the existing `dr-aishwarya-gupta` project, then run `vercel --prod`.

## Credits

DM Sans and Newsreader are self-hosted under the SIL Open Font License. Lucide icon licensing is included in `site/lucide-LICENSE.txt`.

## HOARDframework

The [demo](https://dr-aishwarya-gupta.vercel.app/#hoard) validates WAV and MP3 in the browser. The form sends 16 kHz mono PCM and the destination address to a same-origin Vercel function. A separate private worker handles inference and Gmail delivery. The static server above only previews the interface. Run `npm ci` and `npm test` for API tests.

Production uses a private Blob store, Vercel Runtime Cache and the environment variable `HOARD_WORKER_SHA256`. Keep the worker credential, Gmail client, model and user files outside this project. A worker heartbeat opens the single upload slot. Audio is removed after acknowledgement and expires automatically after one day. Rate limits are best effort.
