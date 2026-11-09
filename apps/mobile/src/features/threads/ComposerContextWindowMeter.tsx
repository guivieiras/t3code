import {
  type ContextWindowSnapshot,
  deriveLatestContextWindowSnapshot,
  formatContextWindowCompactionMessage,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { formatTokens } from "@t3tools/shared/usageFormat";
import { msg, useLocale, useMessages } from "gt-react-native";
import { Pressable } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { withUniwind } from "uniwind";

import * as Dialog from "../../components/ui/Dialog";
import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import type { MessageResolver } from "../../i18n/messages";
import { useQuietThreadStructure } from "../../state/use-thread-detail";

const STROKE_WIDTH = 3;
const ThemedSvg = withUniwind(Svg);

function useContextWindowSnapshot(ref: ScopedThreadRef | null): ContextWindowSnapshot | null {
  const projection = useQuietThreadStructure(ref)?.projection;
  if (projection === undefined) return null;
  const providerThread = projection.providerThreads.find(
    (thread) => thread.id === projection.thread.activeProviderThreadId,
  );
  return deriveLatestContextWindowSnapshot(
    projection.visibleTurnItems,
    latestProviderTurnTokenUsage(projection.providerTurns, projection, providerThread),
    providerThread,
  );
}

function formatPercentage(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return value < 10 ? `${value.toFixed(1).replace(/\.0$/, "")}%` : `${Math.round(value)}%`;
}

function formatCost(cost: { readonly amount: number; readonly currency: string }): string {
  const fractionDigits = Math.abs(cost.amount) > 0 && Math.abs(cost.amount) < 0.01 ? 4 : 2;
  return `${cost.currency} ${cost.amount.toFixed(fractionDigits)}`;
}

function usageSummary(usage: ContextWindowSnapshot, resolve: MessageResolver): string {
  const percentage = formatPercentage(usage.usedPercentage);
  const used = formatTokens(usage.usedTokens);
  return usage.maxTokens != null && percentage
    ? resolve(
        msg("{percentage} used · {used} of {max} tokens", {
          percentage,
          used,
          max: formatTokens(usage.maxTokens),
        }),
      )
    : resolve(msg("{usedTokens} tokens used", { usedTokens: used }));
}

function showDetails(usage: ContextWindowSnapshot, resolve: MessageResolver, locale: string) {
  const totalProcessed = usage.totalProcessedTokens ?? 0;
  const lines = [
    usageSummary(usage, resolve),
    totalProcessed > 0
      ? resolve(msg("Total processed: {tokens}", { tokens: formatTokens(totalProcessed) }))
      : null,
    usage.cost != null ? resolve(msg("Cost: {cost}", { cost: formatCost(usage.cost) })) : null,
    usage.compactsAutomatically
      ? formatContextWindowCompactionMessage(usage.autoCompactThreshold, resolve, locale)
      : null,
  ];
  Dialog.alert(resolve(msg("Context window")), lines.filter((line) => line !== null).join("\n"));
}

export function ComposerContextWindowMeter(props: {
  readonly threadRef: ScopedThreadRef | null;
  readonly size: "regular" | "large";
}) {
  const usage = useContextWindowSnapshot(props.threadRef);
  const { scale } = useAndroidControlSizing();
  const resolve = useMessages();
  const locale = useLocale();
  if (usage === null) return null;

  const percentage = Math.max(0, Math.min(100, usage.usedPercentage ?? 0));
  const diameter = Math.round((props.size === "large" ? 24 : 20) * scale);
  const radius = (diameter - STROKE_WIDTH) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <Pressable
      accessibilityLabel={resolve(
        msg("Context window: {summary}", { summary: usageSummary(usage, resolve) }),
      )}
      accessibilityRole="button"
      className="h-[44px] w-[32px] shrink-0 items-center justify-center active:opacity-70"
      hitSlop={{ top: 0, bottom: 0, left: 4, right: 4 }}
      onPress={() => showDetails(usage, resolve, locale)}
    >
      <ThemedSvg
        width={diameter}
        height={diameter}
        colorClassName={percentage > 90 ? "accent-danger" : "accent-foreground-muted"}
        accessible={false}
        style={{ transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={diameter / 2}
          cy={diameter / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.24}
          strokeWidth={STROKE_WIDTH}
        />
        <Circle
          cx={diameter / 2}
          cy={diameter / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percentage / 100)}
        />
      </ThemedSvg>
    </Pressable>
  );
}
