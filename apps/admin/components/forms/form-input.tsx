'use client';

import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { cn } from '@repo/ui/utils';

interface FormInputProps<T extends FieldValues> {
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
          <Label htmlFor={name}>
            {label}
            {required && <span className="ml-1 text-destructive">*</span>}
          </Label>
          <Input
            id={name}
            type={type}
            placeholder={placeholder}
            disabled={disabled}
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
