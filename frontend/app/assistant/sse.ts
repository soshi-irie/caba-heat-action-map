// Parses the server-sent events sent by POST /assistant/ask (one JSON object per "data:" block).

export type AssistantSource = {
  id: string;
  title: string;
  url: string | null;
  note: string;
};

export type AssistantEvent =
  | { type: "tool_call"; name: string; arguments: string }
  | { type: "tool_result"; name: string; ok: boolean; result?: unknown }
  | { type: "delta"; text: string }
  | { type: "done"; sources: AssistantSource[] }
  | { type: "error"; message: string; unsupported?: string[] };

// Events end with a blank line. A chunk can end mid-event, so the unfinished tail is returned.
export function parseSseEvents(buffer: string): { events: AssistantEvent[]; rest: string } {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: AssistantEvent[] = [];
  for (const block of blocks) {
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice("data: ".length))
      .join("\n");
    if (data) events.push(JSON.parse(data) as AssistantEvent);
  }
  return { events, rest };
}
