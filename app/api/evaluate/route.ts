import { NextRequest, NextResponse } from "next/server";

interface TestCase {
  id: string;
  variables: Record<string, string>;
  expectedKeywords: string[];
}

interface EvalResult {
  id: string;
  input: string;
  output: string;
  keywordsFound: string[];
  keywordsMissed: string[];
  score: number;
  passed: boolean;
}

function interpolateTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`);
}

async function runSingleCase(
  systemPrompt: string,
  userMessage: string,
  expectedKeywords: string[]
): Promise<{ output: string; keywordsFound: string[]; keywordsMissed: string[]; score: number; passed: boolean }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not set");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5",
      max_tokens: 512,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Anthropic API error: ${response.status} ${err}`);
  }

  const data = await response.json();
  const output: string = data.content?.[0]?.text ?? "";

  const lowerOutput = output.toLowerCase();
  const keywordsFound: string[] = [];
  const keywordsMissed: string[] = [];

  for (const kw of expectedKeywords) {
    if (lowerOutput.includes(kw.toLowerCase())) {
      keywordsFound.push(kw);
    } else {
      keywordsMissed.push(kw);
    }
  }

  const score = expectedKeywords.length > 0 ? Math.round((keywordsFound.length / expectedKeywords.length) * 100) : 100;
  const passed = score >= 70;

  return { output, keywordsFound, keywordsMissed, score, passed };
}

export async function POST(req: NextRequest) {
  try {
    const { systemPrompt, userTemplate, testCases } = (await req.json()) as {
      systemPrompt: string;
      userTemplate: string;
      testCases: TestCase[];
    };

    const results: EvalResult[] = await Promise.all(
      testCases.map(async (tc) => {
        const userMessage = interpolateTemplate(userTemplate, tc.variables);
        const result = await runSingleCase(systemPrompt, userMessage, tc.expectedKeywords);
        return {
          id: tc.id,
          input: userMessage,
          ...result,
        };
      })
    );

    return NextResponse.json({ results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
