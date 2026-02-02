export const runtime = "nodejs";

  import { Client } from "@gradio/client";

  function safeParseJson(s) {
    try { return JSON.parse(s); } catch { return null; }
  }

  function computeDecision(parsed, policy) {
    const maxValue = typeof parsed?.max_value === 'number' ? parsed.max_value : null;
    const isFlagged = Boolean(parsed?.is_flagged) || Boolean(parsed?.is_safer_flagged);
    if (isFlagged) return 'BLOCK';
    if (maxValue == null) return 'REVIEW';
    if (maxValue >= policy.block) return 'BLOCK';
    if (maxValue >= policy.warn) return 'REVIEW';
    return 'SAFE';
  }

  export async function POST(req) {
    try {
      const body = await req.json();
      const safer = Number(body?.safer ?? 0.02);
      const warn = Number(body?.warn ?? 0.02);
      const block = Number(body?.block ?? 0.10);

      let lines = [];
      if (Array.isArray(body?.lines)) {
        lines = body.lines.map(x => (x ?? '').toString());
      } else {
        const text = (body?.text ?? '').toString();
        lines = text.split(/\r?\n/);
      }

      lines = lines.map(l => l.trim());
      lines = lines.filter(Boolean);

      // hard limit to avoid abuse
      if (lines.length > 20) {
        lines = lines.slice(0, 20);
      }

      if (!lines.length) {
        return Response.json({ error: 'No lines provided' }, { status: 400 });
      }

      const hf_token = process.env.HF_TOKEN;
      const app = await Client.connect(
        "duchaba/Friendly_Text_Moderation",
        hf_token ? { hf_token } : undefined
      );

      const out = [];
      for (const text of lines) {
        const result = await app.predict('/fetch_toxicity_level', { msg: text, safer });
        const jsonStr = result?.data?.[1];
        const parsed = typeof jsonStr === 'string' ? (safeParseJson(jsonStr) ?? { _raw: jsonStr }) : null;
        const decision = computeDecision(parsed, { warn, block });
        out.push({ text, decision, parsed });
      }

      return Response.json({ input: { safer, warn, block, count: out.length }, results: out });
    } catch (e) {
      return Response.json({ error: 'Server error', detail: String(e) }, { status: 500 });
    }
  }
