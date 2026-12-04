'use client';

import { Badge } from '@repo/ui/badge';
import { AI_TASKS, PROVIDER_LABEL, TASK_LABEL, type AiProvider, type AiTask, type EffectiveTask, type TaskOverride } from '@/lib/api/ai-provider';

const OPTIONS: Array<{ value: TaskOverride; label: string }> = [
  { value: 'default', label: 'Use primary' },
  { value: 'claude', label: 'Claude' },
  { value: 'openai', label: 'OpenAI' },
];

/** Advanced: per-task provider overrides, with what each task will actually use right now. */
export function TaskOverrides({
  primary,
  overrides,
  effective,
  dirty,
  onChange,
  disabled,
}: {
  primary: AiProvider;
  overrides: Record<AiTask, TaskOverride>;
  effective: Partial<Record<AiTask, EffectiveTask>>;
  dirty: boolean;
  onChange: (task: AiTask, value: TaskOverride) => void;
  disabled?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2 pr-4 font-medium">Task</th>
            <th className="py-2 pr-4 font-medium">Provider</th>
            <th className="py-2 font-medium">Right now</th>
          </tr>
        </thead>
        <tbody>
          {AI_TASKS.map((task) => {
            const e = effective[task];
            const chosen = overrides[task] === 'default' ? primary : overrides[task];
            return (
              <tr key={task} className="border-b last:border-0 align-top">
                <td className="py-2 pr-4">
                  <div className="font-medium">{TASK_LABEL[task].title}</div>
                  <div className="text-xs text-muted-foreground">{TASK_LABEL[task].detail}</div>
                </td>
                <td className="py-2 pr-4">
                  <select
                    aria-label={`Provider for ${TASK_LABEL[task].title}`}
                    className="h-9 rounded-md border bg-background px-2"
                    value={overrides[task]}
                    disabled={disabled}
                    onChange={(ev) => onChange(task, ev.target.value as TaskOverride)}
                  >
                    {OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.value === 'default' ? `${o.label} (${PROVIDER_LABEL[primary]})` : o.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2">
                  {dirty ? (
                    <span className="text-muted-foreground">{PROVIDER_LABEL[chosen]} after saving</span>
                  ) : !e ? null : e.provider ? (
                    <span className="flex flex-wrap items-center gap-1">
                      <Badge variant={e.fellBackFrom ? 'warning' : 'info'}>{PROVIDER_LABEL[e.provider]}</Badge>
                      {e.fellBackFrom ? <span className="text-xs text-muted-foreground">{PROVIDER_LABEL[e.fellBackFrom]} unavailable — fallback</span> : null}
                    </span>
                  ) : (
                    <span className="text-xs text-red-700 dark:text-red-300">{e.problem ?? 'No provider available'}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
