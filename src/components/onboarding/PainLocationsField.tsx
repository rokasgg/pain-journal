import { pillOptions, SelectPillGroup } from '@/components/selection';
import { PAIN_LOCATION_OPTIONS } from '@/constants/onboarding';
import { useTranslation } from '@/lib/i18n/useTranslation';

export interface PainLocationsFieldProps {
  value: string[];
  onChange: (value: string[]) => void;
}

// Flat, single-level multi-select of broad body regions — no accordion, no
// second-level muscle picker; onboarding only needs a quick toggle list.
export function PainLocationsField({ value, onChange }: PainLocationsFieldProps) {
  const { t } = useTranslation();
  return <SelectPillGroup multiple options={pillOptions(t, PAIN_LOCATION_OPTIONS)} value={value} onChange={onChange} />;
}
