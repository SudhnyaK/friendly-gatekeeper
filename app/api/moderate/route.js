export const runtime = "nodejs";

import { Client } from "@gradio/client";

function safeParseJson(s) {
  try { return JSON.parse(s); } catch { return null; }
}

function computeDecision(parsed, policy) {
  // Policy: { warn: number, block: number }
  const maxValue = typeof parsed?.max_value === 'number' ? parsed.max_value : null;
  const isFlagged = Boolean(parsed?.is_flagged) || Boolean(parsed?.is_safer_flagged);

  if (isFlagged) return { decision: 'BLOCK', reason: 'Model flagged content' };
  if (maxValue == null) return { decision: 'REVIEW', reason: 'Missing score (unexpected response)' };
  if (maxValue >= policy.block) return { decision: 'BLOCK', reason: `Max score ≥ block threshold (${policy.block})` };
  if (maxValue >= policy.warn) return { decision: 'REVIEW', reason: `Max score ≥ review threshold (${policy.warn})` };
  return { decision: 'SAFE', reason: `Max score < review threshold (${policy.warn})` };
}

export async function POST(req) {
  try {
    const body = await req.json();
    const text = (body?.text ?? '').toString().trim();
    const safer = Number(body?.safer ?? 0.02);
    const warn = Number(body?.warn ?? 0.02);
    const block = Number(body?.block ?? 0.10);

    if (!text) {
      return Response.json({ error: 'text is required' }, { status: 400 });
    }

    const hf_token = process.env.HF_TOKEN;
    const app = await Client.connect(
      "duchaba/Friendly_Text_Moderation",
      hf_token ? { hf_token } : undefined
    );

    const result = await app.predict('/fetch_toxicity_level', { msg: text, safer });
    const plotObj = result?.data?.[0];
    const jsonStr = result?.data?.[1];

    const plotDataUrl = plotObj?.plot ?? null;
    const parsed = typeof jsonStr === 'string' ? (safeParseJson(jsonStr) ?? { _raw: jsonStr }) : null;

    const decision = computeDecision(parsed, { warn, block });

    return Response.json({
      input: { text, safer, warn, block },
      decision,
      plotDataUrl,
      parsed,
      raw: result,
    });
  } catch (e) {
    return Response.json({ error: 'Server error', detail: String(e) }, { status: 500 });
  }
}
