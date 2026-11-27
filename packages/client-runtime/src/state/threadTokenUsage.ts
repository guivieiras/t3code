import type {
  OrchestrationV2ProviderTurn,
  OrchestrationV2ThreadTokenUsage,
} from "@t3tools/contracts";
import { formatUsd } from "@t3tools/shared/usageFormat";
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
  /** Null when no model in the thread had a rate. */
  readonly costUsd: number | null;
  /** Set when already counted in another row, so it is not part of the total: the label as a part of it. */
  readonly subsetLabel?: string;
}

export function threadTokenUsageTotal(usage: OrchestrationV2ThreadTokenUsage): number {
  return usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens;
}

/** Null when no model in the thread had a rate. */
export function threadTokenUsageCost(usage: OrchestrationV2ThreadTokenUsage): number | null {
  const cost = usage.cost;
  return cost == null ? null : cost.input + cost.cacheRead + cost.cacheWrite + cost.output;
}

/** One row per token type; cache writes and reasoning appear only for providers that report them. */
export function threadTokenUsageRows(
  usage: OrchestrationV2ThreadTokenUsage,
  resolve: MFunctionType = mFallback,
): ReadonlyArray<ThreadTokenUsageRow> {
  const cost = usage.cost ?? null;
  const rows: Array<ThreadTokenUsageRow> = [
    {
      id: "input",
      label: resolve(msg("Input", { $context: "token type" })),
      tokens: usage.inputTokens,
      costUsd: cost?.input ?? null,
    },
    {
      id: "cacheRead",
      label: resolve(msg("Cache read", { $context: "token type" })),
      tokens: usage.cacheReadTokens,
      costUsd: cost?.cacheRead ?? null,
    },
  ];
  if (usage.cacheWriteTokens > 0) {
    rows.push({
      id: "cacheWrite",
      label: resolve(msg("Cache write", { $context: "token type" })),
      tokens: usage.cacheWriteTokens,
      costUsd: cost?.cacheWrite ?? null,
    });
  }
  rows.push({
    id: "output",
    label: resolve(msg("Output", { $context: "token type" })),
    tokens: usage.outputTokens,
    costUsd: cost?.output ?? null,
  });
  if (usage.reasoningTokens > 0) {
    rows.push({
      id: "reasoning",
      label: resolve(msg("Reasoning", { $context: "token type" })),
      tokens: usage.reasoningTokens,
      costUsd: null,
      subsetLabel: resolve(
        msg("of which reasoning", { $context: "reasoning tokens, part of output" }),
      ),
    });
  }
  return rows;
}

/** Cents, with a nonzero amount below one cent shown as such rather than as $0.00. */
export function formatThreadTokenCost(costUsd: number, locale?: string): string {
  return costUsd > 0 && costUsd < 0.005
    ? `<${formatUsd(0.01, locale)}`
    : formatUsd(costUsd, locale);
}
