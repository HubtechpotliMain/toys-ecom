'use client';

import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Label } from '@repo/ui/label';
import { cn } from '@repo/ui/utils';

interface FormCheckboxProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export function FormCheckbox<T extends FieldValues>({
  control,
  name,
  label,
  description,
  disabled,
  className,
}: FormCheckboxProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <div className={cn('flex items-start gap-3', className)}>
          <input
            id={name}
            type="checkbox"
            disabled={disabled}
            checked={!!field.value}
            onChange={(e) => field.onChange(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-input"
          />
          <div className="space-y-1">
            <Label htmlFor={name} className="cursor-pointer font-normal">
              {label}
            </Label>
            {description && !fieldState.error && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
            {fieldState.error && (
              <p className="text-xs text-destructive">{fieldState.error.message}</p>
            )}
          </div>
        </div>
      )}
    />
  );
}
