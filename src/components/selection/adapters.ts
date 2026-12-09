import type { OptionCardOption } from './OptionCardGroup';
import type { SelectPillOption } from './SelectPillGroup';

// The app's option constants carry i18n keys (`labelKey`, `descriptionKey`);
// these turn them into the shared groups' translated options.
interface KeyedOption<T extends string> {
  value: T;
  labelKey: string;
  descriptionKey?: string;
}

type Translate = (key: string) => string;

export function pillOptions<T extends string>(t: Translate, options: readonly KeyedOption<T>[]): SelectPillOption<T>[] {
  return options.map((option) => ({ value: option.value, label: t(option.labelKey) }));
}

export function cardOptions<T extends string>(t: Translate, options: readonly KeyedOption<T>[]): OptionCardOption<T>[] {
  return options.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
    description: option.descriptionKey ? t(option.descriptionKey) : undefined,
  }));
}
