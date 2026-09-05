import { memo, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, TextInput, View } from 'react-native';
import { z } from 'zod';
import { Button, Field, Text, colors, space } from '@/core/ui';
import type { AddressEntity, AddressInput } from '@/core/api/types';
import { usePincode } from '@/features/checkout/hooks';

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the full name').max(100),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, ''))
    .refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number'),
  line1: z.string().trim().min(5, 'Enter the house / flat and street').max(255),
  line2: z.string().trim().max(255).optional(),
  city: z.string().trim().min(2, 'Enter the city').max(100),
  state: z.string().trim().min(2, 'Enter the state').max(100),
  postalCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code'),
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
});

export type AddressFormValues = z.input<typeof addressSchema>;
type Errors = Partial<Record<keyof AddressFormValues, string>>;

interface AddressFormProps {
  initial?: Partial<AddressEntity> | null;
  /** Prefills the guest email field (guest checkout re-edit). */
  initialEmail?: string;
  requireEmail?: boolean;
  submitLabel?: string;
  busy?: boolean;
  onSubmit: (values: AddressInput & { email?: string }) => void;
  showDefaultToggle?: boolean;
}

/**
 * Address form with PIN-code auto-fill (city/state from /checkout/pincode),
 * India-only validation matching the API's DTO, and keyboard-aware layout.
 */
export const AddressForm = memo(function AddressForm({ initial, initialEmail = '', requireEmail = false, submitLabel = 'Save address', busy, onSubmit, showDefaultToggle = true }: AddressFormProps) {
  const [values, setValues] = useState<AddressFormValues>({
    fullName: initial?.fullName ?? '',
    phone: initial?.phone ?? '',
    line1: initial?.line1 ?? '',
    line2: initial?.line2 ?? '',
    city: initial?.city ?? '',
    state: initial?.state ?? '',
    postalCode: initial?.postalCode ?? '',
    email: initialEmail,
  });
  const [isDefault, setIsDefault] = useState(Boolean(initial?.isDefault));
  const [errors, setErrors] = useState<Errors>({});
  const pincode = usePincode(values.postalCode);
  const refs = { phone: useRef<TextInput>(null), line1: useRef<TextInput>(null), line2: useRef<TextInput>(null), postalCode: useRef<TextInput>(null), city: useRef<TextInput>(null), state: useRef<TextInput>(null), email: useRef<TextInput>(null) };

  useEffect(() => {
    if (pincode.data && (!values.city || !values.state)) {
      setValues((v) => ({ ...v, city: v.city || pincode.data.city, state: v.state || pincode.data.state }));
    }
  }, [pincode.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof AddressFormValues) => (t: string) => {
    setValues((v) => ({ ...v, [k]: t }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = () => {
    const parsed = addressSchema.safeParse(values);
    const next: Errors = {};
    if (!parsed.success) for (const i of parsed.error.issues) next[i.path[0] as keyof Errors] = i.message;
    if (requireEmail && !values.email) next.email = 'Email is required for order updates';
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    const d = parsed.data!;
    onSubmit({ fullName: d.fullName, phone: d.phone, line1: d.line1, line2: d.line2 || undefined, city: d.city, state: d.state, postalCode: d.postalCode, country: 'IN', isDefault, email: d.email || undefined });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={80}>
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }} keyboardShouldPersistTaps="handled">
        <Field label="Full name" value={values.fullName} onChangeText={set('fullName')} error={errors.fullName} autoComplete="name" textContentType="name" returnKeyType="next" onSubmitEditing={() => refs.phone.current?.focus()} required />
        <Field ref={refs.phone} label="Mobile number" value={values.phone} onChangeText={set('phone')} error={errors.phone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="10-digit number" returnKeyType="next" onSubmitEditing={() => refs.postalCode.current?.focus()} required />
        <Field ref={refs.postalCode} label="PIN code" value={values.postalCode} onChangeText={(t) => set('postalCode')(t.replace(/\D/g, '').slice(0, 6))} error={errors.postalCode ?? (pincode.isError ? 'We could not find this PIN code' : undefined)} hint={pincode.data ? `${pincode.data.city}, ${pincode.data.state}` : undefined} keyboardType="number-pad" autoComplete="postal-code" textContentType="postalCode" maxLength={6} returnKeyType="next" onSubmitEditing={() => refs.line1.current?.focus()} required />
        <Field ref={refs.line1} label="House / flat, building, street" value={values.line1} onChangeText={set('line1')} error={errors.line1} autoComplete="street-address" textContentType="streetAddressLine1" returnKeyType="next" onSubmitEditing={() => refs.line2.current?.focus()} required />
        <Field ref={refs.line2} label="Area, landmark (optional)" value={values.line2 ?? ''} onChangeText={set('line2')} textContentType="streetAddressLine2" returnKeyType="next" onSubmitEditing={() => refs.city.current?.focus()} />
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <Field ref={refs.city} containerStyle={{ flex: 1 }} label="City" value={values.city} onChangeText={set('city')} error={errors.city} textContentType="addressCity" returnKeyType="next" onSubmitEditing={() => refs.state.current?.focus()} required />
          <Field ref={refs.state} containerStyle={{ flex: 1 }} label="State" value={values.state} onChangeText={set('state')} error={errors.state} textContentType="addressState" returnKeyType={requireEmail ? 'next' : 'done'} onSubmitEditing={() => (requireEmail ? refs.email.current?.focus() : submit())} required />
        </View>
        {requireEmail ? <Field ref={refs.email} label="Email for order updates" value={values.email ?? ''} onChangeText={set('email')} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="done" onSubmitEditing={submit} required /> : null}
        {showDefaultToggle ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space[2] }}>
            <Text variant="bodyMd">Make this my default address</Text>
            <Switch value={isDefault} onValueChange={setIsDefault} trackColor={{ true: colors.brand }} accessibilityLabel="Make this my default address" />
          </View>
        ) : null}
        <Button title={submitLabel} size="lg" fullWidth onPress={submit} loading={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
});

export function formatAddress(a: Pick<AddressEntity, 'line1' | 'line2' | 'city' | 'state' | 'postalCode'>): string {
  return [a.line1, a.line2, `${a.city}, ${a.state} ${a.postalCode}`].filter(Boolean).join(', ');
}
