import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../ui/icon';
import type { Insight } from '@spendlens/contracts';
import { I18n } from '../../core/i18n/i18n';

/** Parses ISO or SQLite 'YYYY-MM-DD HH:MM:SS' (UTC, no zone) timestamps to epoch ms. */
function toMs(value: string): number {
  const v = value.trim().replace(' ', 'T');
  return Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(v) ? v : `${v}Z`);
}

/** The model's reading of the month, stored in both languages: switching language is instant. */
@Component({
  selector: 'app-insights-card',
  imports: [Icon, RouterLink],
  host: { class: 'card relative flex flex-col overflow-hidden p-5' },
  templateUrl: './insights-card.html',
})
export class InsightsCard {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  readonly insight = input<Insight | null | undefined>(null);
  readonly aiReady = input(false);
  /** The demo has no AI: no generate button, no link to the settings. */
  readonly demo = input(false);
  readonly generating = input(false);
  readonly hasSpending = input(true);
  /** When the period's transactions last changed: an older analysis quotes figures that moved. */
  readonly changedAt = input<string | null>(null);
  protected readonly stale = computed(() => {
    const ins = this.insight();
    const changed = this.changedAt();
    if (!ins || !changed) return false;
    const changedMs = toMs(changed);
    const generatedMs = toMs(ins.generatedAt);
    if (Number.isNaN(changedMs) || Number.isNaN(generatedMs)) return false;
    return changedMs > generatedMs;
  });
  readonly generate = output<void>();
}
