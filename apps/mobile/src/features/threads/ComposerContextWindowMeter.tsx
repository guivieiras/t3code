import {
  type ContextWindowSnapshot,
  deriveLatestContextWindowSnapshot,
  formatContextWindowCompactionMessage,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import {
  formatThreadTokenCost,
  threadTokenUsageCost,
  threadTokenUsageRows,
  threadTokenUsageTotal,
} from "@t3tools/client-runtime/state/thread-token-usage";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { formatTokens } from "@t3tools/shared/usageFormat";
import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { msg, T, useGT, useLocale, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { withUniwind } from "uniwind";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import type { MessageResolver } from "../../i18n/messages";
import { orchestrationEnvironment } from "../../state/orchestration";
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

function usedLabel(usage: ContextWindowSnapshot, resolve: MessageResolver): string {
  const percentage = formatPercentage(usage.usedPercentage);
  const used = formatTokens(usage.usedTokens);
  return usage.maxTokens != null && percentage
    ? `${percentage} · ${used} / ${formatTokens(usage.maxTokens)}`
    : resolve(msg("{used} tokens", { used }));
}

function usedPercentage(usage: ContextWindowSnapshot): number {
  return Math.max(0, Math.min(100, usage.usedPercentage ?? 0));
}

export function ComposerContextWindowMeter(props: {
  readonly threadRef: ScopedThreadRef | null;
  readonly size: "regular" | "large";
  readonly onPress: () => void;
}) {
  const usage = useContextWindowSnapshot(props.threadRef);
  const { scale } = useAndroidControlSizing();
  const gt = useGT();
  const resolve = useMessages();
  if (usage === null) return null;

  const percentage = usedPercentage(usage);
  const diameter = Math.round((props.size === "large" ? 24 : 20) * scale);
  const radius = (diameter - STROKE_WIDTH) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <Pressable
      accessibilityLabel={gt("Context window, {usage} used", {
        usage: usedLabel(usage, resolve),
      })}
      accessibilityRole="button"
      className="h-[44px] w-[32px] shrink-0 items-center justify-center active:opacity-70"
      hitSlop={{ top: 0, bottom: 0, left: 4, right: 4 }}
      onPress={props.onPress}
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

function DetailRow(props: {
  readonly label: string;
  readonly value: string;
  readonly inset?: boolean;
}) {
  return (
    <View
      className={
        props.inset
          ? "flex-row items-center justify-between gap-3 ps-3"
          : "flex-row items-center justify-between gap-3"
      }
    >
      <Text className="text-xs text-foreground-muted">{props.label}</Text>
      <Text className="font-t3-medium text-xs text-foreground-secondary tabular-nums">
        {props.value}
      </Text>
    </View>
  );
}

/** Tokens the thread's finished turns used, one row per type. Hidden on servers without totals. */
function ThreadTokenTotals(props: { readonly threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const resolve = useMessages();
  const locale = useLocale();
  const result = useAtomValue(
    orchestrationEnvironment.threadTokenUsage({
      environmentId: props.threadRef.environmentId,
      input: { threadId: props.threadRef.threadId },
    }),
  );
  const usage = AsyncResult.getOrElse(result, () => null);
  if (usage === null || threadTokenUsageTotal(usage) === 0) return null;
  const withCost = (tokens: number, costUsd: number | null) =>
    costUsd === null
      ? formatTokens(tokens)
      : `${formatTokens(tokens)} · ${formatThreadTokenCost(costUsd, locale)}`;
  return (
    <View className="gap-1.5">
      <DetailRow
        label={gt("Thread tokens")}
        value={withCost(threadTokenUsageTotal(usage), threadTokenUsageCost(usage))}
      />
      {threadTokenUsageRows(usage, resolve).map((row) => (
        <DetailRow
          key={row.id}
          label={row.subsetLabel ?? row.label}
          inset
          value={withCost(row.tokens, row.costUsd)}
        />
      ))}
    </View>
  );
}

export function ComposerContextWindowPanel(props: {
  readonly threadRef: ScopedThreadRef | null;
  /** Absent when the provider cannot compact on request. */
  readonly onCompact: (() => void) | null;
  readonly compactDisabledReason: string | null;
  readonly onClose: () => void;
}) {
  const usage = useContextWindowSnapshot(props.threadRef);
  const gt = useGT();
  const resolve = useMessages();
  const locale = useLocale();
  if (usage === null) return null;
  const percentage = usedPercentage(usage);
  const totalProcessed = usage.totalProcessedTokens ?? 0;

  return (
    <View className="gap-3 overflow-hidden rounded-[20px] border-continuous bg-card px-4 pt-3 pb-4">
      <View className="flex-row items-center gap-3">
        <Text className="min-w-0 flex-1 text-base text-foreground">{gt("Context window")}</Text>
        <Text className="text-xs text-foreground-muted tabular-nums">
          {usedLabel(usage, resolve)}
        </Text>
        <Pressable
          accessibilityLabel={gt("Dismiss context window")}
          accessibilityRole="button"
          hitSlop={12}
          onPress={props.onClose}
          className="-me-1 p-1 active:opacity-60"
        >
          <SymbolView
            name="xmark"
            size={14}
            tintColorClassName="accent-icon-muted"
            type="monochrome"
          />
        </Pressable>
      </View>
      {usage.maxTokens != null ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={gt("Context window usage")}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(percentage) }}
          className="h-1.5 overflow-hidden rounded-full bg-foreground/12"
        >
          <View
            className={
              percentage > 90
                ? "h-full rounded-full bg-danger"
                : "h-full rounded-full bg-foreground-muted"
            }
            style={{ width: `${percentage}%` }}
          />
        </View>
      ) : null}
      {totalProcessed > 0 || usage.cost != null ? (
        <View className="gap-1.5">
          {totalProcessed > 0 ? (
            <DetailRow label={gt("Total processed")} value={formatTokens(totalProcessed)} />
          ) : null}
          {usage.cost != null ? (
            <DetailRow label={gt("Cost")} value={formatCost(usage.cost)} />
          ) : null}
        </View>
      ) : null}
      {props.threadRef !== null ? <ThreadTokenTotals threadRef={props.threadRef} /> : null}
      {usage.compactsAutomatically ? (
        <Text className="text-xs text-foreground-muted">
          {formatContextWindowCompactionMessage(usage.autoCompactThreshold, resolve, locale)}
        </Text>
      ) : null}
      {props.onCompact ? (
        <View className="gap-1.5">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: props.compactDisabledReason !== null }}
            disabled={props.compactDisabledReason !== null}
            onPress={props.onCompact}
            className={
              props.compactDisabledReason !== null
                ? "min-h-11 flex-row items-center justify-center gap-2 rounded-full bg-foreground/8 opacity-50"
                : "min-h-11 flex-row items-center justify-center gap-2 rounded-full bg-foreground/8 active:opacity-70"
            }
          >
            <SymbolView
              name="arrow.down.right.and.arrow.up.left"
              size={16}
              tintColorClassName="accent-foreground"
              type="monochrome"
            />
            <Text className="font-t3-medium text-sm text-foreground">
              <T>Compact context</T>
            </Text>
          </Pressable>
          {props.compactDisabledReason !== null ? (
            <Text className="text-center text-xs text-foreground-muted">
              {props.compactDisabledReason}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
