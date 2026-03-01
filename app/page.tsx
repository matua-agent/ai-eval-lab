"use client";

import { useState, useRef, useCallback } from "react";

// ────────────────────────────────────────────
// Types
// ────────────────────────────────────────────

interface TestCase {
  id: string;
  variables: Record<string, string>;
  expectedKeywords: string[];
  expanded: boolean;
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

// ────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful assistant. Always respond concisely.";

const DEFAULT_USER_TEMPLATE =
  "Summarize this in one sentence: {{text}}";

const DEFAULT_TEST_CASES: TestCase[] = [
  {
    id: uid(),
    variables: { text: "The sky is blue because of Rayleigh scattering of sunlight." },
    expectedKeywords: ["Rayleigh", "scattering"],
    expanded: false,
  },
  {
    id: uid(),
    variables: { text: "Paris is the capital of France and home to the Eiffel Tower." },
    expectedKeywords: ["Paris", "capital", "France"],
    expanded: false,
  },
  {
    id: uid(),
    variables: { text: "Machine learning models learn patterns from training data." },
    expectedKeywords: ["patterns", "training", "data"],
    expanded: false,
  },
];

// ────────────────────────────────────────────
// Score Ring SVG
// ────────────────────────────────────────────

function ScoreRing({ passed, total }: { passed: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((passed / total) * 100);
  const r = 54;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  const color =
    pct === 100 ? "#10b981" : pct >= 70 ? "#f59e0b" : "#ef4444";

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={r} fill="none" stroke="#1f2937" strokeWidth="12" />
        <circle
          cx="70"
          cy="70"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          transform="rotate(-90 70 70)"
          style={{ transition: "stroke-dasharray 0.6s ease" }}
        />
        <text x="70" y="65" textAnchor="middle" fill={color} fontSize="22" fontWeight="bold" fontFamily="monospace">
          {pct}%
        </text>
        <text x="70" y="84" textAnchor="middle" fill="#9ca3af" fontSize="11" fontFamily="sans-serif">
          {passed}/{total} passed
        </text>
      </svg>
    </div>
  );
}

// ────────────────────────────────────────────
// Test Case Row
// ────────────────────────────────────────────

function TestCaseRow({
  tc,
  index,
  onChange,
  onRemove,
  onToggle,
}: {
  tc: TestCase;
  index: number;
  onChange: (id: string, updated: Partial<TestCase>) => void;
  onRemove: (id: string) => void;
  onToggle: (id: string) => void;
}) {
  const varKeys = Object.keys(tc.variables);

  return (
    <div className="border border-gray-800 rounded-lg overflow-hidden">
      <button
        onClick={() => onToggle(tc.id)}
        className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-gray-900 transition-colors"
      >
        <span className="font-mono text-emerald-400">Case {index + 1}</span>
        <span className="text-gray-500 text-xs truncate max-w-[180px]">
          {varKeys.map((k) => `${k}="${tc.variables[k]?.slice(0, 30)}…"`).join(", ")}
        </span>
        <span className="text-gray-600">{tc.expanded ? "▲" : "▼"}</span>
      </button>

      {tc.expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2 bg-gray-950">
          {varKeys.map((key) => (
            <div key={key}>
              <label className="text-xs text-gray-500 font-mono">{`{{${key}}}`}</label>
              <textarea
                className="w-full mt-1 bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-200 font-mono resize-none focus:outline-none focus:border-emerald-600"
                rows={2}
                value={tc.variables[key] ?? ""}
                onChange={(e) =>
                  onChange(tc.id, { variables: { ...tc.variables, [key]: e.target.value } })
                }
              />
            </div>
          ))}
          <div>
            <label className="text-xs text-gray-500">Expected Keywords (comma-separated)</label>
            <input
              className="w-full mt-1 bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-200 font-mono focus:outline-none focus:border-emerald-600"
              value={tc.expectedKeywords.join(", ")}
              onChange={(e) =>
                onChange(tc.id, {
                  expectedKeywords: e.target.value
                    .split(",")
                    .map((k) => k.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <button
            onClick={() => onRemove(tc.id)}
            className="text-xs text-red-500 hover:text-red-400 transition-colors"
          >
            Remove case
          </button>
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────
// Results Table
// ────────────────────────────────────────────

function ResultsTable({ results, testCases }: { results: EvalResult[]; testCases: TestCase[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-gray-800">
            <th className="text-left py-2 px-2 text-gray-500 font-medium w-8">#</th>
            <th className="text-left py-2 px-2 text-gray-500 font-medium">Input</th>
            <th className="text-left py-2 px-2 text-gray-500 font-medium">Response</th>
            <th className="text-left py-2 px-2 text-gray-500 font-medium">Keywords</th>
            <th className="text-right py-2 px-2 text-gray-500 font-medium">Score</th>
            <th className="text-center py-2 px-2 text-gray-500 font-medium w-8">Pass</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r, i) => (
            <tr
              key={r.id}
              className={`border-b border-gray-900 ${r.passed ? "hover:bg-emerald-950/20" : "hover:bg-red-950/20"}`}
            >
              <td className="py-2 px-2 text-gray-600 font-mono">{i + 1}</td>
              <td className="py-2 px-2 text-gray-400 font-mono max-w-[160px]">
                <span className="line-clamp-2">{r.input.slice(0, 80)}…</span>
              </td>
              <td className="py-2 px-2 text-gray-300 max-w-[200px]">
                <span className="line-clamp-2">{r.output.slice(0, 100)}</span>
              </td>
              <td className="py-2 px-2">
                <div className="flex flex-wrap gap-1">
                  {r.keywordsFound.map((kw) => (
                    <span key={kw} className="bg-emerald-900/50 text-emerald-300 rounded px-1 py-0.5 text-[10px]">
                      {kw}
                    </span>
                  ))}
                  {r.keywordsMissed.map((kw) => (
                    <span key={kw} className="bg-red-900/40 text-red-400 rounded px-1 py-0.5 text-[10px] line-through">
                      {kw}
                    </span>
                  ))}
                </div>
              </td>
              <td className="py-2 px-2 text-right font-mono">
                <span className={r.passed ? "text-emerald-400" : "text-red-400"}>{r.score}%</span>
              </td>
              <td className="py-2 px-2 text-center text-base">{r.passed ? "✅" : "❌"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ────────────────────────────────────────────
// Main Page
// ────────────────────────────────────────────

export default function Home() {
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [userTemplate, setUserTemplate] = useState(DEFAULT_USER_TEMPLATE);
  const [testCases, setTestCases] = useState<TestCase[]>(DEFAULT_TEST_CASES);
  const [results, setResults] = useState<EvalResult[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fixSuggestions, setFixSuggestions] = useState("");
  const [fixing, setFixing] = useState(false);
  const fixRef = useRef<HTMLDivElement>(null);

  // ── Test case handlers ──
  const addTestCase = useCallback(() => {
    // Extract variable names from template
    const vars = [...userTemplate.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    const variables: Record<string, string> = {};
    for (const v of vars) variables[v] = "";
    setTestCases((prev) => [
      ...prev,
      { id: uid(), variables, expectedKeywords: [], expanded: true },
    ]);
  }, [userTemplate]);

  const updateTestCase = useCallback((id: string, updated: Partial<TestCase>) => {
    setTestCases((prev) => prev.map((tc) => (tc.id === id ? { ...tc, ...updated } : tc)));
  }, []);

  const removeTestCase = useCallback((id: string) => {
    setTestCases((prev) => prev.filter((tc) => tc.id !== id));
  }, []);

  const toggleTestCase = useCallback((id: string) => {
    setTestCases((prev) =>
      prev.map((tc) => (tc.id === id ? { ...tc, expanded: !tc.expanded } : tc))
    );
  }, []);

  // ── Run evaluation ──
  const runEvaluation = useCallback(async () => {
    setRunning(true);
    setError(null);
    setResults([]);
    setFixSuggestions("");

    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ systemPrompt, userTemplate, testCases }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResults(data.results);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }, [systemPrompt, userTemplate, testCases]);

  // ── Fix my prompt (streaming) ──
  const fixPrompt = useCallback(async () => {
    const failures = results.filter((r) => !r.passed);
    if (failures.length === 0) return;

    setFixing(true);
    setFixSuggestions("");

    try {
      const res = await fetch("/api/fix-prompt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ systemPrompt, failures }),
      });

      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const parsed = JSON.parse(line.slice(6));
              if (parsed.text) {
                setFixSuggestions((prev) => prev + parsed.text);
                setTimeout(() => fixRef.current?.scrollTo({ top: fixRef.current.scrollHeight, behavior: "smooth" }), 50);
              }
            } catch {
              // skip
            }
          }
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setFixing(false);
    }
  }, [results, systemPrompt]);

  // ── Derived stats ──
  const passedCount = results.filter((r) => r.passed).length;
  const failedResults = results.filter((r) => !r.passed);
  const allPassed = results.length > 0 && failedResults.length === 0;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100">
      {/* Header */}
      <header className="border-b border-gray-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              <span className="text-emerald-400">AI Eval Lab</span>
              <span className="text-gray-500 font-normal ml-2">— Test your prompts systematically</span>
            </h1>
          </div>
          <div className="text-xs text-gray-600 font-mono">claude-haiku-4-5</div>
        </div>
      </header>

      {/* Body */}
      <main className="max-w-7xl mx-auto px-6 py-6 flex gap-6 min-h-[calc(100vh-65px)]">

        {/* ── Left Panel ── */}
        <div className="w-2/5 flex flex-col gap-4">

          {/* System Prompt */}
          <div className="space-y-1">
            <label className="text-xs text-gray-500 uppercase tracking-wider font-medium">System Prompt</label>
            <textarea
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono resize-none focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 transition-colors"
              rows={4}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Enter your system prompt…"
            />
          </div>

          {/* User Template */}
          <div className="space-y-1">
            <label className="text-xs text-gray-500 uppercase tracking-wider font-medium">
              User Template{" "}
              <span className="text-emerald-600 normal-case">use {"{{variable}}"} placeholders</span>
            </label>
            <textarea
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono resize-none focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 transition-colors"
              rows={3}
              value={userTemplate}
              onChange={(e) => setUserTemplate(e.target.value)}
              placeholder="e.g. Translate {{text}} to {{language}}"
            />
          </div>

          {/* Test Cases */}
          <div className="space-y-2 flex-1">
            <div className="flex items-center justify-between">
              <label className="text-xs text-gray-500 uppercase tracking-wider font-medium">
                Test Cases ({testCases.length})
              </label>
              <button
                onClick={addTestCase}
                className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-800 hover:border-emerald-600 rounded px-2 py-1 transition-colors"
              >
                <span>+</span> Add Test Case
              </button>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {testCases.length === 0 && (
                <div className="text-center text-gray-600 text-xs py-6 border border-dashed border-gray-800 rounded-lg">
                  No test cases yet. Add one above.
                </div>
              )}
              {testCases.map((tc, i) => (
                <TestCaseRow
                  key={tc.id}
                  tc={tc}
                  index={i}
                  onChange={updateTestCase}
                  onRemove={removeTestCase}
                  onToggle={toggleTestCase}
                />
              ))}
            </div>
          </div>

          {/* Run Button */}
          <button
            onClick={runEvaluation}
            disabled={running || testCases.length === 0}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-800 disabled:text-gray-600 text-white font-semibold py-3 rounded-lg transition-colors text-sm"
          >
            {running ? (
              <>
                <span className="animate-spin">⟳</span> Running…
              </>
            ) : (
              <>▶ Run Evaluation</>
            )}
          </button>

          {error && (
            <div className="text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-lg p-3">
              {error}
            </div>
          )}
        </div>

        {/* ── Right Panel ── */}
        <div className="w-3/5 flex flex-col gap-4">

          {/* Score Ring */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-6 flex flex-col items-center">
            {results.length === 0 ? (
              <div className="text-center text-gray-600 py-4">
                <p className="text-3xl mb-2">⬡</p>
                <p className="text-sm">Run an evaluation to see your score</p>
              </div>
            ) : (
              <ScoreRing passed={passedCount} total={results.length} />
            )}
          </div>

          {/* Results Table */}
          {results.length > 0 && (
            <div className="bg-gray-900/50 border border-gray-800 rounded-xl overflow-hidden flex-1">
              <div className="px-4 py-2.5 border-b border-gray-800 flex items-center justify-between">
                <span className="text-xs text-gray-500 uppercase tracking-wider font-medium">Results</span>
                <div className="flex gap-2 text-xs">
                  <span className="text-emerald-400">{passedCount} passed</span>
                  <span className="text-gray-600">·</span>
                  <span className="text-red-400">{results.length - passedCount} failed</span>
                </div>
              </div>
              <div className="max-h-[300px] overflow-y-auto">
                <ResultsTable results={results} testCases={testCases} />
              </div>
            </div>
          )}

          {/* Fix My Prompt */}
          {results.length > 0 && (
            <div className="space-y-2">
              <button
                onClick={fixPrompt}
                disabled={allPassed || fixing}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  allPassed
                    ? "bg-gray-800 text-gray-600 cursor-not-allowed"
                    : "bg-amber-600/20 hover:bg-amber-600/30 border border-amber-700/50 text-amber-400 hover:text-amber-300"
                }`}
              >
                {fixing ? (
                  <><span className="animate-spin inline-block">⟳</span> Analyzing…</>
                ) : (
                  <>🔧 Fix My Prompt{allPassed ? " (all passed!)" : ` (${failedResults.length} failures)`}</>
                )}
              </button>

              {(fixSuggestions || fixing) && (
                <div className="bg-gray-900/60 border border-amber-900/30 rounded-xl overflow-hidden">
                  <div className="px-4 py-2 border-b border-amber-900/20 text-xs text-amber-500 uppercase tracking-wider font-medium">
                    Prompt Improvement Suggestions
                  </div>
                  <div
                    ref={fixRef}
                    className="p-4 text-sm text-gray-300 font-mono whitespace-pre-wrap max-h-[280px] overflow-y-auto leading-relaxed"
                  >
                    {fixSuggestions}
                    {fixing && <span className="animate-pulse text-amber-400">▍</span>}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
