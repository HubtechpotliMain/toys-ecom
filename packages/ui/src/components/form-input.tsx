'use client';

import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Input } from './input';
import { Label } from './label';
import { cn } from '../lib/utils';

export interface FormInputProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  type?: string;
  placeholder?: string;
  description?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function FormInput<T extends FieldValues>({
  control,
  name,
  label,
  type = 'text',
  placeholder,
  description,
  required,
  disabled,
  className,
}: FormInputProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <div className={cn('space-y-2', className)}>
          <Label htmlFor={String(name)}>
            {label}
            {required && <span className="ml-1 text-destructive">*</span>}
          </Label>
          <Input
            id={String(name)}
            type={type}
            placeholder={placeholder}
            disabled={disabled}
            error={!!fieldState.error}
            {...field}
            value={field.value ?? ''}
            onChange={(e) => {
              if (type === 'number') {
                const raw = e.target.value;
                field.onChange(raw === '' ? undefined : Number(raw));
              } else {
                field.onChange(e.target.value);
              }
            }}
          />
          {description && !fieldState.error && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
          {fieldState.error && (
            <p className="text-xs text-destructive">{fieldState.error.message}</p>
          )}
        </div>
      )}
    />
  );
}
