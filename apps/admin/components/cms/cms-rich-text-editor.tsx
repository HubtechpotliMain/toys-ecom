'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Table2,
  UnderlineIcon,
} from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@/lib/utils';
import { sanitizeCmsHtmlForSave } from '@/lib/sanitize-cms-html';
import { MediaPicker, type MediaPickerSelection } from '@/components/cms/media-picker';
import { LinkDialog, type LinkValue } from '@/components/cms/link-dialog';

interface CmsRichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
  /** When set, enables inline image insertion via MediaPicker */
  mediaUsage?: { entityType: string; entityId: string; field: string };
}

function ToolbarButton({
  active,
  onClick,
  children,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'ghost'}
      size="icon"
      className="h-8 w-8"
      onClick={onClick}
      title={title}
    >
      {children}
    </Button>
  );
}

export function CmsRichTextEditor({
  value,
  onChange,
  placeholder = 'Write your content…',
  className,
  minHeight = '200px',
  mediaUsage,
}: CmsRichTextEditorProps) {
  const [mediaOpen, setMediaOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        codeBlock: {},
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        protocols: ['http', 'https', 'mailto', 'tel'],
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder }),
    ],
    content: value || '',
    immediatelyRender: false,
    onUpdate: ({ editor: ed }) => {
      onChange(sanitizeCmsHtmlForSave(ed.getHTML()));
    },
    editorProps: {
      attributes: {
        class:
          'prose prose-sm max-w-none focus:outline-none min-h-[120px] px-3 py-2',
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = sanitizeCmsHtmlForSave(editor.getHTML());
    const incoming = sanitizeCmsHtmlForSave(value || '');
    if (incoming !== current) {
      editor.commands.setContent(incoming, false);
    }
  }, [editor, value]);

  const currentLink = useMemo<LinkValue | null>(() => {
    if (!editor?.isActive('link')) return null;
    const attrs = editor.getAttributes('link');
    return { href: String(attrs.href ?? ''), newTab: attrs.target === '_blank' };
  }, [editor, linkOpen]);

  const applyLink = useCallback(
    (value: LinkValue) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .extendMarkRange('link')
        .setLink({
          href: value.href,
          target: value.newTab ? '_blank' : null,
          rel: value.newTab ? 'noopener noreferrer' : null,
        })
        .run();
    },
    [editor],
  );

  const removeLink = useCallback(() => {
    editor?.chain().focus().extendMarkRange('link').unsetLink().run();
  }, [editor]);

  const insertImage = useCallback(
    (asset: MediaPickerSelection) => {
      if (!editor) return;
      editor.chain().focus().setImage({ src: asset.url, alt: asset.altText ?? asset.filename }).run();
      setMediaOpen(false);
    },
    [editor],
  );

  if (!editor) return null;

  return (
    <div className={cn('rounded-md border bg-background', className)}>
      <div className="flex flex-wrap gap-0.5 border-b p-1">
        <ToolbarButton active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} title="Heading 1">
          <Heading1 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="Heading 2">
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} title="Heading 3">
          <Heading3 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('heading', { level: 4 })} onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()} title="Heading 4">
          <Heading4 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold">
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic">
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline">
          <UnderlineIcon className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough">
          <Strikethrough className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bullet list">
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered list">
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Quote">
          <Quote className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('link')} onClick={() => setLinkOpen(true)} title="Link">
          <Link2 className="h-4 w-4" />
        </ToolbarButton>
        {/* Always rendered. This used to be gated on , which callers
            only supply once an entity has an id — so on a NEW policy or page the
            image button simply did not exist and image insertion looked broken.
            DAM usage tracking is the only thing that needs the id, and it is
            best-effort inside MediaPicker. */}
        <ToolbarButton onClick={() => setMediaOpen(true)} title="Insert image">
          <ImageIcon className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} title="Table">
          <Table2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Divider">
          <Minus className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton active={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()} title="Code block">
          <Code className="h-4 w-4" />
        </ToolbarButton>
      </div>
      <div style={{ minHeight }}>
        <EditorContent editor={editor} />
      </div>
      <MediaPicker
        open={mediaOpen}
        onOpenChange={setMediaOpen}
        onSelect={insertImage}
        usage={mediaUsage}
        title="Insert image"
      />
      <LinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        initial={currentLink}
        onSubmit={applyLink}
        onRemove={currentLink ? removeLink : undefined}
      />
    </div>
  );
}
