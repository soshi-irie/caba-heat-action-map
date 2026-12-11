"use client";

import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { type FormEvent, useState } from "react";
import { LanguageProvider, useLanguage } from "../language";
import { type AssistantEvent, type AssistantSource, parseSseEvents } from "./sse";
import { type ToolLog, groupToolLog } from "./toolLog";

const ASSISTANT_URL = process.env.NEXT_PUBLIC_ASSISTANT_URL ?? "http://localhost:8000";

const TOOL_LABELS: Record<string, { es: string; en: string }> = {
  get_unmet_need: { es: "Necesidad no atendida (500 m)", en: "Unmet need (500 m)" },
  get_comuna_profile: { es: "Perfil de la comuna", en: "Comuna profile" },
  plan_new_sites: { es: "Sitios nuevos necesarios", en: "New sites needed" },
  get_tree_deficit: { es: "Déficit de arbolado", en: "Tree deficit" },
};

const TEXT = {
  es: {
    title: "Asistente de datos",
    placeholder: "Por ejemplo: ¿Cuántos mayores de 65 años están a más de 500 m de un refugio?",
    ask: "Preguntar",
    asking: "Consultando...",
    tools: "Consultas a datos",
    failedCalls: "con error",
    showData: "Ver datos de las consultas",
    arguments: "Argumentos enviados:",
    results: "Resultados:",
    sources: "Fuentes",
    failed: "No se pudo completar la consulta.",
    unsupported: "Cifras sin respaldo en los datos",
  },
  en: {
    title: "Data assistant",
    placeholder: "For example: How many people aged 65+ are more than 500 m from a shelter?",
    ask: "Ask",
    asking: "Asking...",
    tools: "Data lookups",
    failedCalls: "failed",
    showData: "Show the data behind these lookups",
    arguments: "Arguments sent:",
    results: "Results:",
    sources: "Sources",
    failed: "The question could not be completed.",
    unsupported: "Figures without support in the data",
  },
} as const;

export default function AssistantPage() {
  return (
    <LanguageProvider>
      <AssistantView />
    </LanguageProvider>
  );
}

function AssistantView() {
  const { language } = useLanguage();
  const t = TEXT[language];
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [tools, setTools] = useState<ToolLog[]>([]);
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<AssistantSource[]>([]);
  const [error, setError] = useState<string | null>(null);

  function apply(event: AssistantEvent) {
    switch (event.type) {
      case "tool_call":
        setTools((log) => [...log, { name: event.name, ok: null, arguments: event.arguments }]);
        break;
      case "tool_result":
        setTools((log) => {
          const index = log.map((item) => item.name).lastIndexOf(event.name);
          return log.map((item, i) => (i === index ? { ...item, ok: event.ok, result: event.result } : item));
        });
        break;
      case "delta":
        setAnswer((text) => text + event.text);
        break;
      case "done":
        setSources(event.sources);
        break;
      case "error":
        setError(
          event.unsupported?.length
            ? `${t.unsupported}: ${event.unsupported.join(", ")}`
            : event.message,
        );
        break;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim() || running) return;
    setRunning(true);
    setTools([]);
    setAnswer("");
    setSources([]);
    setError(null);
    try {
      const response = await fetch(`${ASSISTANT_URL}/assistant/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, language }),
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseEvents(buffer);
        buffer = parsed.rest;
        parsed.events.forEach(apply);
      }
    } catch {
      setError(t.failed);
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={t.placeholder}
          maxLength={1000}
          className="flex-1 rounded border px-3 py-2"
        />
        <button
          type="submit"
          disabled={running}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {running ? t.asking : t.ask}
        </button>
      </form>

      {tools.length > 0 && (
        <section>
          <h2 className="font-medium">{t.tools}</h2>
          <ul className="text-sm">
            {groupToolLog(tools).map((group) => (
              <li key={group.name} className="mb-2">
                {TOOL_LABELS[group.name]?.[language] ?? group.name}
                {group.count > 1 ? ` × ${group.count}` : ""}
                {group.failed > 0 ? ` (${group.failed} ${t.failedCalls})` : ""}
                {group.results.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-gray-600">{t.showData}</summary>
                    <p className="mt-1 text-xs text-gray-600">{t.arguments}</p>
                    <pre className="max-h-40 overflow-auto rounded bg-gray-50 p-2 text-xs">
                      {group.arguments.join("\n")}
                    </pre>
                    <p className="mt-1 text-xs text-gray-600">{t.results}</p>
                    <pre className="mt-1 max-h-96 overflow-auto rounded bg-gray-50 p-2 text-xs">
                      {JSON.stringify(group.results, null, 2)}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {answer && (
        <div className="space-y-2 leading-relaxed [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{answer}</ReactMarkdown>
        </div>
      )}

      {error && <p role="alert" className="text-red-700">{error}</p>}

      {sources.length > 0 && (
        <section className="text-sm">
          <h2 className="font-medium">{t.sources}</h2>
          <ul className="list-disc pl-5">
            {sources.map((source) => (
              <li key={source.id}>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noreferrer" className="underline">
                    {source.title}
                  </a>
                ) : (
                  source.title
                )}
                <span className="text-gray-600"> — {source.note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
