'use client';

import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Label } from '@repo/ui/label';
import { cn } from '@repo/ui/utils';

interface FormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  description?: string;
  required?: boolean;
  children: (field: {
    value: unknown;
    onChange: (value: unknown) => void;
    onBlur: () => void;
    name: string;
    ref: React.Ref<unknown>;
  }) => React.ReactNode;
  error?: string;
  className?: string;
}

export function FormField<T extends FieldValues>({
  label,
  description,
  required,
  children,
  error,
  className,
  name,
}: FormFieldProps<T> & { name: FieldPath<T> }) {
  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={name}>
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </Label>
      {children({
        value: undefined,
        onChange: () => {},
        onBlur: () => {},
        name: String(name),
        ref: null,
      })}
      {description && !error && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
