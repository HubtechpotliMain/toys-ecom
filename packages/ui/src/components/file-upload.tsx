'use client';

import { useCallback, useState } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '../lib/utils';

export interface FileUploadProps {
  accept?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
}

export function FileUpload({ accept, multiple, onFiles, className }: FileUploadProps) {
  const [dragging, setDragging] = useState(false);

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList?.length) return;
      onFiles(Array.from(fileList));
    },
    [onFiles],
  );

  return (
    <label
      className={cn(
        'flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-card border-2 border-dashed border-border bg-muted/30 px-6 py-8 text-center transition-colors hover:border-primary/50 hover:bg-muted/50',
        dragging && 'border-primary bg-primary/5',
        className,
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      <Upload className="mb-3 h-8 w-8 text-muted-foreground" />
      <p className="text-body-sm font-medium">Drop files here or click to upload</p>
      <p className="mt-1 text-xs text-muted-foreground">Drag and drop supported</p>
      <input
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        onChange={(e) => handleFiles(e.target.files)}
      />
    </label>
  );
}
