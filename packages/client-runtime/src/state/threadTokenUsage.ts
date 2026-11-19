import type {
  OrchestrationV2ProviderTurn,
  OrchestrationV2ThreadTokenUsage,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { mFallback, msg } from "gt-i18n";
import type { MFunctionType } from "gt-i18n/types";

/** Changes when another provider turn finishes, which is when the thread's totals can change. */
export function threadTokenUsageRevision(
  turns: ReadonlyArray<Pick<OrchestrationV2ProviderTurn, "completedAt">>,
): number {
  let latest = 0;
  for (const { completedAt } of turns) {
    if (completedAt !== null) latest = Math.max(latest, DateTime.toEpochMillis(completedAt));
  }
  return latest;
}

export interface ThreadTokenUsageRow {
  readonly id: "input" | "cacheRead" | "cacheWrite" | "output" | "reasoning";
  readonly label: string;
  readonly tokens: number;
  /** Set when already counted in another row, so it is not part of the total: the label as a part of it. */
  readonly subsetLabel?: string;
}

export function threadTokenUsageTotal(usage: OrchestrationV2ThreadTokenUsage): number {
  return usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens;
}

/** One row per token type; cache writes and reasoning appear only for providers that report them. */
export function threadTokenUsageRows(
  usage: OrchestrationV2ThreadTokenUsage,
  resolve: MFunctionType = mFallback,
): ReadonlyArray<ThreadTokenUsageRow> {
  const rows: Array<ThreadTokenUsageRow> = [
    {
      id: "input",
      label: resolve(msg("Input", { $context: "token type" })),
      tokens: usage.inputTokens,
    },
    {
      id: "cacheRead",
      label: resolve(msg("Cache read", { $context: "token type" })),
      tokens: usage.cacheReadTokens,
    },
  ];
  if (usage.cacheWriteTokens > 0) {
    rows.push({
      id: "cacheWrite",
      label: resolve(msg("Cache write", { $context: "token type" })),
      tokens: usage.cacheWriteTokens,
    });
  }
  rows.push({
    id: "output",
    label: resolve(msg("Output", { $context: "token type" })),
    tokens: usage.outputTokens,
  });
  if (usage.reasoningTokens > 0) {
    rows.push({
      id: "reasoning",
      label: resolve(msg("Reasoning", { $context: "token type" })),
      tokens: usage.reasoningTokens,
      subsetLabel: resolve(
        msg("of which reasoning", { $context: "reasoning tokens, part of output" }),
      ),
    });
  }
  return rows;
}
