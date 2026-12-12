// Vercel serverless function: keeps your API key secret on the server.
const SYSTEM = "You are Milo, a friendly study tutor for students. Follow the instructions in the user's message about level and format exactly.";

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const { messages } = req.body || {};
    if (!Array.isArray(messages) || !messages.length || JSON.stringify(messages).length > 30000)
      return res.status(400).json({ error: "bad request" });
    const clean = messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 12000) }));
    const provider = (process.env.AI_PROVIDER || "claude").toLowerCase();
    let text = "";

    if (provider === "gemini") {
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: clean.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }))
        })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(JSON.stringify(d));
      text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    } else {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: process.env.CLAUDE_MODEL || "claude-haiku-5-5", max_tokens: 1500, system: SYSTEM, messages: clean })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(JSON.stringify(d));
      text = (d.content || []).map(c => c.text || "").join("");
    }
    res.status(200).json({ text });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "AI request failed" });
  }
};
