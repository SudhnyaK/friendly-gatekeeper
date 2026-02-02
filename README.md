# Friendly Gatekeeper — a unique moderation assistant (Hugging Face Space)

A **public-facing** Next.js web app that uses the Hugging Face Space **duchaba/Friendly_Text_Moderation** via the official Gradio JavaScript client.

**What makes it unique**
- **Send Gate**: turns scores into a practical decision (**SAFE / REVIEW / BLOCK**) based on your chosen policy thresholds.
- **Audience presets**: different strictness for Teams / Email / Customer-facing messages.
- **Batch mode**: paste multiple lines (one message per line) and review results in a table.
- **Local history**: last 20 checks saved in your browser.

## Setup
1) Install:
```bash
npm install
```

2) (Recommended) Add a Hugging Face token for reliability/rate limits:
Create `.env.local` in the project root:
```
HF_TOKEN=hf_...your_token...
```

3) Run:
```bash
npm run dev
```
Open http://localhost:3000

## Deploy
- Vercel: import GitHub repo, set `HF_TOKEN` env var, deploy.
