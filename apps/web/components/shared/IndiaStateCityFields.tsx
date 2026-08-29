'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { Label } from '@repo/ui/label';
import { INDIA_STATES, districtsForState } from '@/lib/india-locations';

interface IndiaStateCityFieldsProps {
  state: string;
  city: string;
  onStateChange: (state: string) => void;
  onCityChange: (city: string) => void;
  stateError?: string;
  cityError?: string;
  disabled?: boolean;
  /** Ids so a wrapping <Label htmlFor> (if any) keeps working; also used for a11y. */
  stateId?: string;
  cityId?: string;
}

/**
 * State → City/District cascading dropdowns for an India-only storefront.
 * Selecting a state resets the city (a previously-picked district almost
 * never belongs to the new state) and narrows the city list to that
 * state's real districts, instead of free-text fields that let typos and
 * inconsistent naming reach Shiprocket serviceability checks.
 */
export function IndiaStateCityFields({
  state,
  city,
  onStateChange,
  onCityChange,
  stateError,
  cityError,
  disabled,
  stateId = 'address-state',
  cityId = 'address-city',
}: IndiaStateCityFieldsProps) {
  const districts = districtsForState(state);
  // A currently-set value that isn't in our canonical list (a PIN-lookup
  // district name that doesn't exactly match ours, or a pre-existing saved
  // address from before this dataset existed) must still render as a real,
  // selected option instead of the dropdown silently going blank — the
  // underlying form value stays whatever it already was either way.
  const stateOptions = state && !INDIA_STATES.some((s) => s.name === state)
    ? [{ code: '_current', name: state, districts: [] }, ...INDIA_STATES]
    : INDIA_STATES;
  const cityOptions = city && !districts.includes(city) ? [city, ...districts] : districts;

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={stateId}>State</Label>
        <Select
          value={state || undefined}
          onValueChange={(value) => {
            onStateChange(value);
            if (city) onCityChange('');
          }}
          disabled={disabled}
        >
          <SelectTrigger id={stateId} aria-invalid={!!stateError}>
            <SelectValue placeholder="Select state" />
          </SelectTrigger>
          <SelectContent>
            {stateOptions.map((s) => (
              <SelectItem key={s.code} value={s.name}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {stateError && <p className="text-sm text-destructive">{stateError}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor={cityId}>City / District</Label>
        <Select value={city || undefined} onValueChange={onCityChange} disabled={disabled || !state}>
          <SelectTrigger id={cityId} aria-invalid={!!cityError}>
            <SelectValue placeholder={state ? 'Select city / district' : 'Select a state first'} />
          </SelectTrigger>
          <SelectContent>
            {cityOptions.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {cityError && <p className="text-sm text-destructive">{cityError}</p>}
      </div>
    </>
  );
}
