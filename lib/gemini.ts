import { computeDailyDigest, type DailyDigest } from "@/lib/insights";

async function callGemini(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    // Google retires Gemini model IDs on their own schedule — this one
    // has already been swapped once (from gemini-2.5-flash-lite, which
    // started 404ing for this project with "no longer available to new
    // users"). If this starts 404ing again, check
    // ai.google.dev/gemini-api/docs/models for the current lite-tier
    // model name and swap it in here — nothing else in this file needs
    // to change.
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    if (!res.ok) {
      console.error("Gemini API error:", res.status, await res.text());
      return null;
    }

    const data = await res.json();
    const candidate = data?.candidates?.[0];
    // A reply can arrive split into several parts (and newer models may add
    // a "thought" part first). Reading only the first part is what produced
    // answers cut off after two words, so join every real text part.
    const parts: unknown = candidate?.content?.parts;
    const text = Array.isArray(parts)
      ? parts
          .filter((p) => p && !p.thought && typeof p.text === "string")
          .map((p) => p.text as string)
          .join("")
      : null;
    if (candidate?.finishReason && candidate.finishReason !== "STOP") {
      console.warn("Gemini finished early:", candidate.finishReason);
    }
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch (err) {
    console.error("Failed to call Gemini API:", err);
    return null;
  }
}

// Second free-tier provider (console.groq.com, no card required) — an
// OpenAI-compatible endpoint, so this is a plain chat-completions call.
// llama-3.1-8b-instant specifically because it's the most generous model
// on Groq's free tier (highest daily request cap) — this is only ever a
// fallback for occasional Telegram messages, so headroom matters more
// than raw model quality.
async function callGroq(prompt: string): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) {
      console.error("Groq API error:", res.status, await res.text());
      return null;
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch (err) {
    console.error("Failed to call Groq API:", err);
    return null;
  }
}

/** Tries Gemini first, then Groq if that didn't produce anything — a
 * missing key, an outage, a rate limit, or a retired model name (this
 * has already happened once with Gemini) are all treated the same way:
 * move on to the other provider rather than failing outright. Returns
 * null only if neither is configured or both calls failed, in which case
 * callers fall back to their own plain-text version. */
export async function callAI(prompt: string): Promise<string | null> {
  return (await callGemini(prompt)) ?? (await callGroq(prompt));
}

// The digest numbers carry no currency symbol, so the model used to guess
// one and wrote "$". Every money figure in the store data is in birr (the
// store's base currency, see lib/currency.ts), so the prompts say so, and
// toBirr() fixes the text afterwards in case the model still writes a
// dollar sign.
const MONEY_NOTE = `Every money amount in the data is in Ethiopian birr (ETB), the store's own currency. Write amounts with "Br" in front, with a space and thousands separators (for example Br 12,500). Never use $, USD or the word dollars.`;

export function toBirr(text: string | null): string | null {
  if (!text) return text;
  return text
    .replace(/(?:US)?\$\s?(?=\d)/g, "Br ")
    .replace(/\b(\d[\d,.]*)\s?(?:USD|dollars?)\b/gi, "Br $1")
    .replace(/\b(?:USD|dollars?)\b/gi, "birr");
}

// Optional layer: rephrases the already-computed digest numbers into a
// short natural-language summary. Never asked to calculate anything
// itself — every number it sees is handed to it, so it can't invent one.
//
// Uses free tiers (no card required as of when this was written — verify
// current limits at ai.google.dev / console.groq.com, both have changed
// free-tier terms before). Set GEMINI_API_KEY and/or GROQ_API_KEY to
// enable this; without either, the digest just sends the plain-text
// version from lib/insights.ts.
export async function narrateDigest(digest: DailyDigest): Promise<string | null> {
  const prompt = `You write a short, casual daily business summary for the owner of a small furniture store, to be sent over Telegram. Use plain text with simple emoji, no markdown headers. Keep it under 120 words. Only use the numbers given below, never estimate or invent a number that isn't here.

${MONEY_NOTE}

Data:
${JSON.stringify(digest, null, 2)}
`;

  return toBirr(await callAI(prompt));
}

// Free-form chat for the Telegram bot — anything the owner asks that isn't
// one of the fixed /commands falls through to here. Grounded in the same
// real digest data narrateDigest uses, so it can answer "how's revenue
// this week" conversationally without ever inventing a number that isn't
// actually in the store's data.
export async function chatReply(userMessage: string): Promise<string | null> {
  const digest = await computeDailyDigest();

  const prompt = `You are a helpful assistant for the owner of EcoFurnish, a small sustainable-furniture store, chatting over Telegram. Answer their message conversationally and briefly, a few sentences, plain text, no markdown headers. You only know what's in the store data below; if answering needs a number that isn't there, say plainly that you don't have that figure rather than guessing.

${MONEY_NOTE}

Store data:
${JSON.stringify(digest, null, 2)}

Owner's message: "${userMessage}"`;

  return toBirr(await callAI(prompt));
}
