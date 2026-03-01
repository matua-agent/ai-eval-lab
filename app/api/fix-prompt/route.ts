import { NextRequest } from "next/server";

interface FailureCase {
  input: string;
  output: string;
  keywordsMissed: string[];
  score: number;
}

export async function POST(req: NextRequest) {
  const { systemPrompt, failures } = (await req.json()) as {
    systemPrompt: string;
    failures: FailureCase[];
  };

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY not set" }), { status: 500 });
  }

  const failureSummary = failures
    .map(
      (f, i) =>
        `Case ${i + 1}:\n  Input: ${f.input.slice(0, 200)}\n  Output: ${f.output.slice(0, 200)}\n  Missing keywords: ${f.keywordsMissed.join(", ")}\n  Score: ${f.score}%`
    )
    .join("\n\n");

  const analysisPrompt = `You are an expert prompt engineer. A user has a system prompt that is failing some test cases.

Current system prompt:
"""
${systemPrompt}
"""

Failed test cases:
${failureSummary}

Please provide:
1. A brief diagnosis of why the prompt is failing
2. 2-3 specific, actionable improvements to the system prompt
3. A revised version of the system prompt

Be concise and specific. Format your response clearly with numbered sections.`;

  const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5",
      max_tokens: 1024,
      stream: true,
      messages: [{ role: "user", content: analysisPrompt }],
    }),
  });

  if (!anthropicResponse.ok) {
    const err = await anthropicResponse.text();
    return new Response(JSON.stringify({ error: `Anthropic API error: ${err}` }), { status: 500 });
  }

  // Transform Anthropic SSE stream into our SSE stream
  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      const reader = anthropicResponse.body?.getReader();
      if (!reader) {
        controller.close();
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                if (parsed.type === "content_block_delta" && parsed.delta?.type === "text_delta") {
                  const chunk = { text: parsed.delta.text };
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
                }
                if (parsed.type === "message_stop") {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
                }
              } catch {
                // skip malformed lines
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
