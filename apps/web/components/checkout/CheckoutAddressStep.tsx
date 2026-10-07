'use client';

import type { UseFormReturn } from 'react-hook-form';
import { ChevronLeft, Plus } from 'lucide-react';
import type { Address } from '@repo/types';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { IndiaStateCityFields } from '@/components/shared/IndiaStateCityFields';
import { Section, ChoiceRow, RowList, RowMeta, InlineAction, STEP_HEADING_ID } from './CheckoutUI';

/**
 * Step 1 — shipping address, in its two states: pick one from the address book,
 * or type a new one.
 *
 * Extracted from `CheckoutShell` for size only. Every handler is still the
 * shell's; this component holds no state of its own and decides nothing about
 * what a valid address is.
 */

/* The shell owns the form; this component only renders its fields. */
type AddressForm = UseFormReturn<{
  shippingAddress: Address;
  guestPhone?: string | undefined;
}>;

interface CheckoutAddressStepProps {
  form: AddressForm;
  savedAddresses: Address[] | undefined;
  /** True when the shopper is typing a new address rather than picking one. */
  addingNewAddress: boolean;
  selectedAddressId: string | null;
  onSelectAddress: (address: Address) => void;
  onStartNewAddress: () => void;
  onUseSavedAddresses: () => void;
  saveNewAddress: boolean;
  onSaveNewAddressChange: (value: boolean) => void;
  pinLoading: boolean;
  onPinBlur: (pin: string) => void;
}

export function CheckoutAddressStep({
  form,
  savedAddresses,
  addingNewAddress,
  selectedAddressId,
  onSelectAddress,
  onStartNewAddress,
  onUseSavedAddresses,
  saveNewAddress,
  onSaveNewAddressChange,
  pinLoading,
  onPinBlur,
}: CheckoutAddressStepProps) {
  const hasSaved = !!savedAddresses && savedAddresses.length > 0;

  if (hasSaved && !addingNewAddress) {
    return (
      <Section labelledBy={STEP_HEADING_ID} flush>
        <RowList>
          {savedAddresses!.map((addr) => (
            <ChoiceRow
              key={addr.id}
              name="saved-address"
              value={addr.id ?? ''}
              checked={selectedAddressId === addr.id}
              onSelect={() => onSelectAddress(addr)}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {addr.fullName}
                  {addr.isDefault ? (
                    <span className="rounded-full bg-surface-mist px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-surface-ink-muted">
                      Default
                    </span>
                  ) : null}
                </span>
              }
            >
              <RowMeta>
                {addr.line1}
                {addr.line2 ? `, ${addr.line2}` : ''}
              </RowMeta>
              {/* The PIN carries the delivery promise, so it is the one part of
                  the address block given real weight. */}
              <RowMeta>
                {addr.city}, {addr.state}{' '}
                <span className="font-semibold tabular-nums text-surface-ink">
                  {addr.postalCode}
                </span>
              </RowMeta>
              <RowMeta className="mt-1 font-medium text-surface-ink/75">{addr.phone}</RowMeta>
            </ChoiceRow>
          ))}

          {/* Last row of the same list, not a button floating under a card —
              "add one more" belongs at the end of the choices it extends. */}
          <button
            type="button"
            onClick={onStartNewAddress}
            className="flex min-h-[52px] w-full items-center gap-2 px-4 py-3 text-left text-[14px] font-semibold text-joy-700 transition-colors hover:bg-joy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            Add a new address
          </button>
        </RowList>
      </Section>
    );
  }

  const errors = form.formState.errors.shippingAddress;

  return (
    <Section
      title={hasSaved ? 'New address' : undefined}
      labelledBy={STEP_HEADING_ID}
      action={
        hasSaved ? (
          <InlineAction icon={ChevronLeft} onClick={onUseSavedAddresses}>
            Use a saved address
          </InlineAction>
        ) : undefined
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="checkout-full-name">Full name</Label>
          <Input
            id="checkout-full-name"
            autoComplete="name"
            {...form.register('shippingAddress.fullName')}
          />
          {errors?.fullName && <p className="text-xs text-destructive">{errors.fullName.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="checkout-phone">Phone</Label>
          <Input
            id="checkout-phone"
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={10}
            autoComplete="tel"
            placeholder="10-digit mobile number"
            {...form.register('shippingAddress.phone')}
          />
          {errors?.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="checkout-pin">PIN code</Label>
          <Input
            id="checkout-pin"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="postal-code"
            {...form.register('shippingAddress.postalCode')}
            onBlur={(e) => onPinBlur(e.target.value)}
          />
          {errors?.postalCode ? (
            <p className="text-xs text-destructive">{errors.postalCode.message}</p>
          ) : (
            // Always rendered: inserting this line on blur shifted the Continue
            // button between mousedown and mouseup and swallowed the click.
            <p className="min-h-4 text-xs text-muted-foreground" aria-live="polite">
              {pinLoading ? 'Looking up PIN...' : ''}
            </p>
          )}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="checkout-line1">Address line 1</Label>
          <Input
            id="checkout-line1"
            autoComplete="address-line1"
            {...form.register('shippingAddress.line1')}
          />
          {errors?.line1 && <p className="text-xs text-destructive">{errors.line1.message}</p>}
        </div>

        <IndiaStateCityFields
          state={form.watch('shippingAddress.state') ?? ''}
          city={form.watch('shippingAddress.city') ?? ''}
          onStateChange={(v) =>
            form.setValue('shippingAddress.state', v, { shouldValidate: true, shouldDirty: true })
          }
          onCityChange={(v) =>
            form.setValue('shippingAddress.city', v, { shouldValidate: true, shouldDirty: true })
          }
          stateError={errors?.state?.message}
          cityError={errors?.city?.message}
          stateId="checkout-state"
          cityId="checkout-city"
        />
      </div>

      <label className="mt-4 flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[14px] text-surface-ink">
        <input
          type="checkbox"
          checked={saveNewAddress}
          onChange={(e) => onSaveNewAddressChange(e.target.checked)}
          className="h-[18px] w-[18px] shrink-0 accent-joy-600"
        />
        Save this address to my account
      </label>
    </Section>
  );
}
