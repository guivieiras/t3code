import { useAtomValue } from "@effect/atom-react";
import {
  formatThreadTokenCost,
  threadTokenUsageCost,
  threadTokenUsageRows,
  threadTokenUsageTotal,
} from "@t3tools/client-runtime/state/thread-token-usage";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { formatCount } from "@t3tools/shared/usageFormat";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { part, plural, T, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";

import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { orchestrationEnvironment } from "../../state/orchestration";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import { ThreadDetailsSection } from "./ThreadDetailsSection";

/** Tokens and estimated cost of the thread's finished turns, expandable into one row per token type. */
export function ThreadDetailsTokens({
  environmentId,
  threadId,
}: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const locale = useFormattingLocale();
  const result = useAtomValue(
    orchestrationEnvironment.threadTokenUsage({ environmentId, input: { threadId } }),
  );
  // Servers without this method fail the read; the row stays hidden there.
  const usage = AsyncResult.getOrElse(result, () => null);
  const total = usage === null ? 0 : threadTokenUsageTotal(usage);
  if (usage === null || total === 0) return null;
  const cost = threadTokenUsageCost(usage);
  const unpriced = usage.unpricedTokens ?? 0;
  const notes = [
    gt`${plural(
      { count: usage.turns },
      {
        one: part`${{ turns: formatCount(usage.turns, locale) }} turn`,
        other: part`${{ turns: formatCount(usage.turns, locale) }} turns`,
      },
    )}`,
    ...(cost === null ? [] : [gt`API price estimate`]),
    ...(unpriced > 0
      ? [gt`${{ tokens: formatContextWindowTokens(unpriced, locale) }} tokens unpriced`]
      : []),
    ...(usage.partial ? [gt`some turns reported partial usage`] : []),
  ];

  return (
    <ThreadDetailsSection
      headingId="thread-details-tokens-heading"
      title={gt`Token usage`}
      showHeading={false}
    >
      <Collapsible>
        <CollapsibleTrigger
          aria-label={
            cost === null
              ? gt`Tokens: ${{ tokens: formatCount(total, locale) }} used`
              : gt`Tokens: ${{ tokens: formatCount(total, locale) }} used, about ${{ cost: formatThreadTokenCost(cost, locale) }}`
          }
          className="group/tokens flex h-6 w-full items-center justify-between gap-3 rounded-lg px-2.5 text-xs outline-none hover:bg-black/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-panel-open:bg-black/[0.035] dark:hover:bg-white/[0.08] dark:data-panel-open:bg-white/[0.08]"
        >
          <span className="text-muted-foreground">
            <T>Tokens</T>
          </span>
          <span className="flex items-center gap-1 font-medium text-foreground/80 tabular-nums">
            {formatContextWindowTokens(total, locale)}
            {cost === null ? null : (
              <span className="text-muted-foreground">· {formatThreadTokenCost(cost, locale)}</span>
            )}
            <ChevronDownIcon
              aria-hidden
              className="size-3 text-muted-foreground transition-transform group-data-panel-open/tokens:rotate-180 motion-reduce:transition-none"
            />
          </span>
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <dl className="text-xs text-muted-foreground">
            {threadTokenUsageRows(usage, resolve).map((row) => (
              <div
                key={row.id}
                className="grid h-6 grid-cols-[1fr_auto_4rem] items-center gap-3 ps-5 pe-6.5"
              >
                {/* Indented: reasoning is part of output, so it has no cost of its own. */}
                <dt className={row.subsetLabel === undefined ? "truncate" : "truncate ps-2.5"}>
                  {row.label}
                </dt>
                <dd className="tabular-nums">{formatContextWindowTokens(row.tokens, locale)}</dd>
                <dd className="text-end tabular-nums">
                  {row.costUsd === null ? null : formatThreadTokenCost(row.costUsd, locale)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="px-5 pt-1 text-2xs text-muted-foreground/80">{notes.join(" · ")}</p>
        </CollapsiblePanel>
      </Collapsible>
    </ThreadDetailsSection>
  );
}
