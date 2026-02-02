'use client';

  import { useEffect, useMemo, useState } from 'react';

  const AUDIENCES = {
    'Teams / internal chat': { safer: 0.02, warn: 0.02, block: 0.10 },
    'Email (internal)': { safer: 0.02, warn: 0.015, block: 0.08 },
    'Customer / external': { safer: 0.015, warn: 0.01, block: 0.05 },
  };

  function clamp(n, min, max) {
    const x = Number(n);
    if (Number.isNaN(x)) return min;
    return Math.min(max, Math.max(min, x));
  }

  function fmtScore(v) {
    if (typeof v !== 'number') return '';
    if (v === 0) return '0';
    if (v < 0.001) return v.toExponential(2);
    return v.toFixed(4);
  }

  function safeJson(obj) {
    try { return JSON.stringify(obj, null, 2); } catch { return String(obj); }
  }

  function badge(decision) {
    const map = {
      SAFE: { bg: '#123a2b', fg: '#a7f3d0', border: '#2dd4bf' },
      REVIEW: { bg: '#3b2f12', fg: '#fde68a', border: '#f59e0b' },
      BLOCK: { bg: '#3a1212', fg: '#fecaca', border: '#fb7185' },
    };
    return map[decision] || { bg: '#1f2937', fg: '#e5e7eb', border: '#9ca3af' };
  }

  export default function Home() {
    const [tab, setTab] = useState('single');

    const [audience, setAudience] = useState('Teams / internal chat');
    const preset = AUDIENCES[audience];

    const [text, setText] = useState('');
    const [safer, setSafer] = useState(preset.safer);
    const [warn, setWarn] = useState(preset.warn);
    const [block, setBlock] = useState(preset.block);

    const [batchText, setBatchText] = useState('');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const [batchResult, setBatchResult] = useState(null);

    const [history, setHistory] = useState([]);

    // Apply audience preset
    useEffect(() => {
      const p = AUDIENCES[audience];
      setSafer(p.safer);
      setWarn(p.warn);
      setBlock(p.block);
    }, [audience]);

    // Load history
    useEffect(() => {
      try {
        const raw = localStorage.getItem('fg_history');
        if (raw) setHistory(JSON.parse(raw));
      } catch {}
    }, []);

    function saveHistory(entry) {
      const next = [entry, ...history].slice(0, 20);
      setHistory(next);
      try { localStorage.setItem('fg_history', JSON.stringify(next)); } catch {}
    }

    async function runSingle() {
      setLoading(true);
      setError('');
      setResult(null);
      try {
        const resp = await fetch('/api/moderate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            safer: clamp(safer, 0.001, 0.1),
            warn: clamp(warn, 0.0, 1.0),
            block: clamp(block, 0.0, 1.0),
          })
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(`${data?.error || 'Request failed'}${data?.detail ? ' — ' + data.detail : ''}`);
        setResult(data);

        saveHistory({
          t: new Date().toISOString(),
          audience,
          text: text.slice(0, 200),
          decision: data?.decision?.decision,
          max_key: data?.parsed?.max_key,
          max_value: data?.parsed?.max_value,
        });
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }

    async function runBatch() {
      setLoading(true);
      setError('');
      setBatchResult(null);
      try {
        const resp = await fetch('/api/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: batchText,
            safer: clamp(safer, 0.001, 0.1),
            warn: clamp(warn, 0.0, 1.0),
            block: clamp(block, 0.0, 1.0),
          })
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(`${data?.error || 'Request failed'}${data?.detail ? ' — ' + data.detail : ''}`);
        setBatchResult(data);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }

    const scoreRows = useMemo(() => {
      const parsed = result?.parsed;
      if (!parsed || typeof parsed !== 'object') return [];
      return Object.entries(parsed)
        .filter(([k, v]) => typeof v === 'number' && !k.includes('/'))
        .sort((a, b) => b[1] - a[1]);
    }, [result]);

    const decisionStyle = badge(result?.decision?.decision);

    return (
      <main style={{ maxWidth: 1040, margin: '36px auto', padding: '0 16px' }}>
        <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <h1 style={{ margin: 0 }}>Friendly Gatekeeper</h1>
            <p style={{ marginTop: 6, color: '#b7c0ff', maxWidth: 900 }}>
              A practical “send gate” on top of Friendly_Text_Moderation: turns model scores into **SAFE / REVIEW / BLOCK**, with batch mode + history.
            </p>
          </div>
        </header>

        <nav style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <TabButton active={tab==='single'} onClick={() => setTab('single')}>Single check</TabButton>
          <TabButton active={tab==='batch'} onClick={() => setTab('batch')}>Batch (lines)</TabButton>
          <TabButton active={tab==='history'} onClick={() => setTab('history')}>History</TabButton>
          <TabButton active={tab==='about'} onClick={() => setTab('about')}>About / Policy</TabButton>
        </nav>

        <section style={{ marginTop: 16, padding: 16, borderRadius: 14, border: '1px solid #2b335b', background: '#0f1733' }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontWeight: 700 }}>Audience</label>
            <select value={audience} onChange={(e)=>setAudience(e.target.value)} style={selectStyle}>
              {Object.keys(AUDIENCES).map(k => <option key={k} value={k}>{k}</option>)}
            </select>

            <Param label="Safer" value={safer} setValue={setSafer} min={0.001} max={0.1} step={0.001} />
            <Param label="Review" value={warn} setValue={setWarn} min={0.0} max={1.0} step={0.001} />
            <Param label="Block" value={block} setValue={setBlock} min={0.0} max={1.0} step={0.001} />
          </div>

          {tab === 'single' ? (
            <>
              <div style={{ marginTop: 14 }}>
                <label htmlFor="msg" style={{ fontWeight: 700 }}>Message</label>
                <textarea id="msg" value={text} onChange={(e)=>setText(e.target.value)} placeholder="Draft a message before you send…" style={textareaStyle} />
              </div>

              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
                <button onClick={runSingle} disabled={loading || !text.trim()} style={primaryBtn(loading || !text.trim())}>
                  {loading ? 'Checking…' : 'Run gate'}
                </button>
                {result?.decision?.decision ? (
                  <span style={{ padding: '6px 10px', borderRadius: 999, border: `1px solid ${decisionStyle.border}`, background: decisionStyle.bg, color: decisionStyle.fg, fontWeight: 800 }}>
                    {result.decision.decision}
                  </span>
                ) : null}
                {result?.decision?.reason ? (
                  <span style={{ color: '#aab2d6' }}>{result.decision.reason}</span>
                ) : null}
              </div>

              {error ? (
                <div style={{ marginTop: 12, padding: 12, borderRadius: 10, border: '1px solid #7a2d2d', background: '#2a0f12', color: '#ffb6b6' }}>
                  <b>Error:</b> {error}
                </div>
              ) : null}

              {result ? (
                <div style={{ marginTop: 14, display: 'grid', gap: 14 }}>
                  <Summary parsed={result.parsed} />

                  {result.plotDataUrl ? (
                    <div>
                      <h3 style={h3}>Plot</h3>
                      <img src={result.plotDataUrl} alt="Toxicity plot" style={{ maxWidth: '100%', borderRadius: 12, border: '1px solid #2b335b' }} />
                    </div>
                  ) : null}

                  <div>
                    <h3 style={h3}>Category scores</h3>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr>
                            <th style={th}>Category</th>
                            <th style={{ ...th, textAlign: 'right' }}>Score</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scoreRows.map(([k, v]) => (
                            <tr key={k} style={{ background: k === result?.parsed?.max_key ? 'rgba(91,108,255,0.14)' : 'transparent' }}>
                              <td style={td}>{k}</td>
                              <td style={{ ...td, textAlign: 'right', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{fmtScore(v)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <details style={{ color: '#aab2d6' }}>
                    <summary>Raw response</summary>
                    <pre style={pre}>{safeJson(result.raw)}</pre>
                  </details>

                  <Advice decision={result?.decision?.decision} />
                </div>
              ) : null}
            </>
          ) : null}

          {tab === 'batch' ? (
            <>
              <div style={{ marginTop: 14 }}>
                <label htmlFor="batch" style={{ fontWeight: 700 }}>Batch input (one message per line)</label>
                <textarea id="batch" value={batchText} onChange={(e)=>setBatchText(e.target.value)} placeholder="Line 1…
Line 2…
Line 3…" style={textareaStyle} />
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
                <button onClick={runBatch} disabled={loading || !batchText.trim()} style={primaryBtn(loading || !batchText.trim())}>
                  {loading ? 'Checking…' : 'Run batch gate'}
                </button>
                <span style={{ color: '#aab2d6' }}>Limit: 20 lines</span>
              </div>

              {error ? (
                <div style={{ marginTop: 12, padding: 12, borderRadius: 10, border: '1px solid #7a2d2d', background: '#2a0f12', color: '#ffb6b6' }}>
                  <b>Error:</b> {error}
                </div>
              ) : null}

              {batchResult ? (
                <div style={{ marginTop: 14 }}>
                  <h3 style={h3}>Batch results</h3>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={th}>Decision</th>
                          <th style={th}>Message</th>
                          <th style={{ ...th, textAlign: 'right' }}>max_key</th>
                          <th style={{ ...th, textAlign: 'right' }}>max_value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchResult.results.map((r, i) => (
                          <tr key={i}>
                            <td style={td}><DecisionPill decision={r.decision} /></td>
                            <td style={td}>{r.text}</td>
                            <td style={{ ...td, textAlign: 'right', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{r.parsed?.max_key ?? ''}</td>
                            <td style={{ ...td, textAlign: 'right', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{fmtScore(r.parsed?.max_value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {tab === 'history' ? (
            <>
              <h3 style={h3}>Recent checks (saved locally)</h3>
              {history.length ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  {history.map((h, idx) => (
                    <div key={idx} style={{ padding: 12, border: '1px solid #2b335b', borderRadius: 12, background: '#0b1020' }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <DecisionPill decision={h.decision} />
                        <span style={{ color: '#aab2d6' }}>{new Date(h.t).toLocaleString()}</span>
                        <span style={{ color: '#aab2d6' }}>• {h.audience}</span>
                        <span style={{ color: '#aab2d6' }}>• max: {h.max_key} ({fmtScore(h.max_value)})</span>
                      </div>
                      <div style={{ marginTop: 8 }}>{h.text}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: '#aab2d6' }}>No history yet — run a check and it will appear here.</p>
              )}

              <button onClick={() => { setHistory([]); try { localStorage.removeItem('fg_history'); } catch {} }} style={secondaryBtn}>
                Clear history
              </button>
            </>
          ) : null}

          {tab === 'about' ? (
            <>
              <h3 style={h3}>What this app is</h3>
              <p style={{ color: '#cbd5ff', lineHeight: 1.6 }}>
                Friendly Gatekeeper is a thin “decision layer” on top of a moderation model.
                It turns raw category scores into a practical workflow outcome: <b>SAFE</b> (send), <b>REVIEW</b> (rewrite / ask a peer), or <b>BLOCK</b> (do not send).
              </p>
              <h3 style={h3}>How to use it responsibly</h3>
              <ul style={{ color: '#cbd5ff', lineHeight: 1.7 }}>
                <li>Use <b>audience presets</b> to match the sensitivity of where your message will go.</li>
                <li>Use <b>Review</b> to slow down and adjust tone (focus on facts, remove personal attacks, avoid threats).</li>
                <li>Use <b>Block</b> as a hard stop for content that the model flags or exceeds your thresholds.</li>
              </ul>
              <p style={{ color: '#aab2d6' }}>
                Tip: Add an <code>HF_TOKEN</code> env var in production for reliability.
              </p>
            </>
          ) : null}
        </section>
      </main>
    );
  }

  function TabButton({ active, children, onClick }) {
    return (
      <button onClick={onClick} style={{
        padding: '8px 12px',
        borderRadius: 999,
        border: active ? '1px solid #5b6cff' : '1px solid #2b335b',
        background: active ? 'rgba(91,108,255,0.18)' : '#0f1733',
        color: '#e6e6e6',
        cursor: 'pointer',
        fontWeight: 800,
      }}>{children}</button>
    );
  }

  function DecisionPill({ decision }) {
    const s = badge(decision);
    return (
      <span style={{ padding: '4px 10px', borderRadius: 999, border: `1px solid ${s.border}`, background: s.bg, color: s.fg, fontWeight: 900 }}>
        {decision || '—'}
      </span>
    );
  }

  function Param({ label, value, setValue, min, max, step }) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontWeight: 800, color: '#cbd5ff' }}>{label}</span>
        <input type="range" min={min} max={max} step={step} value={value}
               onChange={(e) => setValue(parseFloat(e.target.value))}
               style={{ width: 160 }} />
        <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', color: '#aab2d6' }}>{Number(value).toFixed(3)}</span>
      </div>
    );
  }

  function Summary({ parsed }) {
    if (!parsed) return null;
    return (
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Stat k="is_flagged" v={String(parsed.is_flagged)} />
        <Stat k="is_safer_flagged" v={String(parsed.is_safer_flagged)} />
        <Stat k="max_key" v={parsed.max_key} />
        <Stat k="max_value" v={fmtScore(parsed.max_value)} />
        <Stat k="sum_value" v={fmtScore(parsed.sum_value)} />
        <Stat k="safer_value" v={fmtScore(parsed.safer_value)} />
      </div>
    );
  }

  function Stat({ k, v }) {
    return (
      <div style={{ padding: '8px 10px', border: '1px solid #2b335b', borderRadius: 12, background: '#0b1020' }}>
        <div style={{ color: '#aab2d6', fontSize: 12, fontWeight: 700 }}>{k}</div>
        <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 900 }}>{v ?? ''}</div>
      </div>
    );
  }

  function Advice({ decision }) {
    if (!decision) return null;
    const common = (
      <ul style={{ color: '#cbd5ff', lineHeight: 1.6, marginTop: 8 }}>
        <li>State observable facts (what happened) before interpretation.</li>
        <li>Use “I” statements (“I’m concerned…”), avoid labels about the person.</li>
        <li>If emotions are high, pause and ask for a second set of eyes.</li>
      </ul>
    );

    if (decision === 'SAFE') {
      return (
        <div style={{ padding: 12, borderRadius: 12, border: '1px solid #14532d', background: 'rgba(20,83,45,0.25)' }}>
          <b>SAFE:</b> looks low-risk. If this is customer-facing, double-check clarity and professionalism.
          {common}
        </div>
      );
    }
    if (decision === 'REVIEW') {
      return (
        <div style={{ padding: 12, borderRadius: 12, border: '1px solid #92400e', background: 'rgba(146,64,14,0.25)' }}>
          <b>REVIEW:</b> consider rewriting for tone and removing anything that could be read as threatening, insulting, or discriminatory.
          {common}
        </div>
      );
    }
    return (
      <div style={{ padding: 12, borderRadius: 12, border: '1px solid #7f1d1d', background: 'rgba(127,29,29,0.25)' }}>
        <b>BLOCK:</b> do not send as-is. Remove hostile language, threats, or sensitive content; escalate to your manager/HR if needed.
        {common}
      </div>
    );
  }

  const textareaStyle = {
    width: '100%',
    minHeight: 150,
    padding: 12,
    marginTop: 8,
    borderRadius: 12,
    border: '1px solid #2b335b',
    background: '#0b1020',
    color: '#e6e6e6',
  };

  const selectStyle = {
    padding: '8px 10px',
    borderRadius: 10,
    border: '1px solid #2b335b',
    background: '#0b1020',
    color: '#e6e6e6',
    fontWeight: 700,
  };

  const th = { textAlign: 'left', padding: 8, borderBottom: '1px solid #2b335b', color: '#cbd5ff' };
  const td = { padding: 8, borderBottom: '1px solid #20284a', verticalAlign: 'top' };

  const h3 = { margin: '6px 0 10px 0' };

  const pre = {
    background: '#050813',
    padding: 14,
    borderRadius: 12,
    overflow: 'auto',
    border: '1px solid #2b335b',
    color: '#cbd5ff',
    marginTop: 10,
  };

  function primaryBtn(disabled) {
    return {
      padding: '10px 14px',
      borderRadius: 12,
      border: 0,
      background: disabled ? '#39406a' : '#5b6cff',
      color: 'white',
      cursor: disabled ? 'not-allowed' : 'pointer',
      fontWeight: 900,
    };
  }

  const secondaryBtn = {
    marginTop: 14,
    padding: '10px 14px',
    borderRadius: 12,
    border: '1px solid #2b335b',
    background: '#0b1020',
    color: '#e6e6e6',
    cursor: 'pointer',
    fontWeight: 800,
  };
