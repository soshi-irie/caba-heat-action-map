// Groups the tool calls of one question by tool, so repeated calls read as one line.

export type ToolLog = { name: string; ok: boolean | null; arguments?: string; result?: unknown };

export type ToolGroup = {
  name: string;
  count: number;
  failed: number;
  arguments: string[];
  results: unknown[];
};

// Groups keep the order in which each tool first appeared.
export function groupToolLog(log: ToolLog[]): ToolGroup[] {
  const groups = new Map<string, ToolGroup>();
  for (const item of log) {
    const group = groups.get(item.name) ?? { name: item.name, count: 0, failed: 0, arguments: [], results: [] };
    group.count += 1;
    if (item.ok === false) group.failed += 1;
    if (item.arguments !== undefined) group.arguments.push(item.arguments);
    if (item.result !== undefined) group.results.push(item.result);
    groups.set(item.name, group);
  }
  return [...groups.values()];
}
