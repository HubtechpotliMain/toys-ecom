'use client';

import { useState } from 'react';
import { Check, Copy, Download, KeyRound } from 'lucide-react';
import { Button } from '@repo/ui/button';

interface RecoveryCodesProps {
  codes: string[];
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/**
 * The one and only time recovery codes are visible.
 *
 * They are bcrypt-hashed server-side the moment they are generated, so there is
 * no endpoint that can show them again — hence the explicit confirmation
 * checkbox before the user can move on.
 */
export function RecoveryCodes({
  codes,
  title,
  description,
  confirmLabel,
  onConfirm,
}: RecoveryCodesProps) {
  const [copied, setCopied] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  const asText = codes.join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the codes are selectable on screen.
    }
  };

  const download = () => {
    const blob = new Blob(
      [
        'Khilona Junction — admin recovery codes\n',
        'Each code can be used once. Store them somewhere safe and offline.\n\n',
        asText,
        '\n',
      ],
      { type: 'text/plain' },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'khilona-junction-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-900/60 dark:bg-amber-950/40">
        <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
        <div className="text-sm">
          <p className="font-medium text-amber-950 dark:text-amber-100">{title}</p>
          <p className="text-amber-900/80 dark:text-amber-200/80">{description}</p>
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-4 font-mono text-sm">
        {codes.map((code) => (
          <li key={code} className="select-all text-center tracking-wider">
            {code}
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy} className="flex-1">
          {copied ? (
            <Check className="mr-2 h-4 w-4" aria-hidden />
          ) : (
            <Copy className="mr-2 h-4 w-4" aria-hidden />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={download} className="flex-1">
          <Download className="mr-2 h-4 w-4" aria-hidden />
          Download
        </Button>
      </div>

      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(e) => setAcknowledged(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-input"
        />
        <span>I have saved these codes somewhere safe. I understand they will not be shown again.</span>
      </label>

      <Button type="button" className="w-full" disabled={!acknowledged} onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </div>
  );
}
