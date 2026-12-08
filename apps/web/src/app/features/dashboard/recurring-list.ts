import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { fromMinor, todayIso, type RecurringItem } from '@spendlens/contracts';
import { API, Api, apiErrorMessage } from '../../core/api';
import { I18n } from '../../core/i18n/i18n';
import { AppState } from '../../core/period';
import { Toasts } from '../../core/toasts';
import { CategoryIcon } from '../../ui/category-icon';
import { Icon } from '../../ui/icon';
import { RecurringEditor } from './recurring-editor';

const VISIBLE = 6;

/**
 * Rent, bills and subscriptions — the month's fixed floor: found by cadence analysis, or declared
 * by the user. A row opens the editor: edit a declared charge, settle a detected one. A declared
 * charge that fell due unpaid is recorded from its row in one click.
 */
@Component({
  selector: 'app-recurring-list',
  imports: [CategoryIcon, Icon, RecurringEditor],
  host: { class: 'card flex flex-col p-5' },
  templateUrl: './recurring-list.html',
})
export class RecurringList {
  protected readonly i18n = inject(I18n);
  private readonly state = inject(AppState);
  private readonly api = inject(Api);
  private readonly toasts = inject(Toasts);
  protected readonly t = this.i18n.t;
  readonly items = input.required<readonly RecurringItem[]>();
  protected readonly visible = VISIBLE;
  protected readonly expanded = signal(false);
  /** undefined: closed; null: a new declaration; an item: that item. */
  protected readonly editing = signal<RecurringItem | null | undefined>(undefined);
  /** Suggestions for the form, fetched when it opens. */
  protected readonly merchants = httpResource<string[]>(() => (this.editing() !== undefined ? `${API}/recurring/merchants` : undefined));

  protected readonly shown = computed(() => (this.expanded() ? this.items() : this.items().slice(0, VISIBLE)));
  /** Ids of the charges being recorded: one click, one payment. */
  protected readonly recording = signal<ReadonlySet<string>>(new Set());
  protected readonly monthly = computed(() => this.items().filter((i) => i.active).reduce((sum, i) => sum + i.monthlyMinor, 0));

  /** A declared charge whose date has come with no payment matched to it. */
  protected due(item: RecurringItem): boolean {
    return item.source === 'manual' && item.active && item.nextDate <= todayIso();
  }

  /** Records the due charge as a payment on its date, in its own currency; undoable from the toast. */
  protected async record(item: RecurringItem): Promise<void> {
    if (this.recording().has(item.id)) return;
    this.recording.update((s) => new Set(s).add(item.id));
    const { amountMinor, currency } = item.original ?? { amountMinor: item.averageMinor, currency: this.state.baseCurrency() };
    try {
      const tx = await this.api.createTransaction({
        date: item.nextDate,
        title: item.merchant,
        merchant: item.merchant,
        amount: -fromMinor(amountMinor, currency),
        currency,
        categoryId: item.categoryId,
      });
      this.toasts.success(this.t().dashboard.fixed.recorded(item.merchant, this.i18n.date(item.nextDate, 'short')), {
        label: this.t().common.cancel,
        run: () => void this.api.deleteTransaction(tx.id).catch((err: unknown) => this.toasts.error(apiErrorMessage(err))),
      });
    } catch (err) {
      this.toasts.error(apiErrorMessage(err));
    } finally {
      this.recording.update((s) => {
        const next = new Set(s);
        next.delete(item.id);
        return next;
      });
    }
  }

  protected money(minor: number, whole = true): string {
    return this.i18n.money(minor, this.state.baseCurrency(), { whole });
  }
}
