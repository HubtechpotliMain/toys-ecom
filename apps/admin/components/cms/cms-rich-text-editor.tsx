'use client';

import { useEditor, useEditorState, EditorContent, type Editor } from '@tiptap/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { buildCmsEditorExtensions } from '@/components/cms/cms-editor-extensions';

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
  disabled,
  onClick,
  children,
  label,
}: {
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'ghost'}
      size="icon"
      // aria-pressed is what tells a screen reader that "Heading 2" is the
      // state of the current block and not just a button that was clicked.
      aria-pressed={active}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={cn(
        'h-8 w-8 shrink-0',
        active && 'bg-accent text-accent-foreground ring-1 ring-inset ring-border',
      )}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function ToolbarSeparator() {
  return <span aria-hidden className="mx-0.5 w-px shrink-0 self-stretch bg-border" />;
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

  /**
   * The last HTML this editor itself emitted. The sync effect below compares
   * against this instead of re-serialising the editor on every render: a
   * `setContent` call resets the selection, so it must only ever run for a
   * genuinely external change (loading a blog, switching records) and never in
   * response to the author's own typing.
   */
  const lastEmitted = useRef<string | null>(null);

  const editor = useEditor({
    extensions: buildCmsEditorExtensions(placeholder),
    content: value || '',
    immediatelyRender: false,
    onUpdate: ({ editor: ed }) => {
      const html = sanitizeCmsHtmlForSave(ed.getHTML());
      lastEmitted.current = html;
      onChange(html);
    },
    editorProps: {
      attributes: {
        // `cms-prose` is the shared rich-text stylesheet (packages/ui/src/globals.css)
        // that gives headings, links, lists and quotes their real appearance.
        // It replaces `prose prose-sm`, which compiled to nothing because
        // @tailwindcss/typography is not installed in this monorepo.
        class: 'cms-prose max-w-none px-4 py-3 focus:outline-none',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Rich text content',
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const incoming = sanitizeCmsHtmlForSave(value || '');
    if (incoming === lastEmitted.current) return;
    if (incoming === sanitizeCmsHtmlForSave(editor.getHTML())) return;
    lastEmitted.current = incoming;
    editor.commands.setContent(incoming, false);
  }, [editor, value]);

  /**
   * Toolbar state. `useEditorState` subscribes to the editor's transactions, so
   * the active flags update when the caret moves — not only when a command is
   * run. Reading `editor.isActive(...)` inline during render happens to work
   * today but is invisible to React, so it silently stops updating the moment
   * this component is memoised or the React Compiler is enabled for the admin.
   */
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }: { editor: Editor | null }) => {
      if (!ed) return null;
      return {
        h1: ed.isActive('heading', { level: 1 }),
        h2: ed.isActive('heading', { level: 2 }),
        h3: ed.isActive('heading', { level: 3 }),
        h4: ed.isActive('heading', { level: 4 }),
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        bulletList: ed.isActive('bulletList'),
        orderedList: ed.isActive('orderedList'),
        blockquote: ed.isActive('blockquote'),
        codeBlock: ed.isActive('codeBlock'),
        link: ed.isActive('link'),
        linkHref: String(ed.getAttributes('link').href ?? ''),
        linkNewTab: ed.getAttributes('link').target === '_blank',
        inTable: ed.isActive('table'),
        // A code block's schema allows no marks at all, so bold/italic/link in
        // there are silent no-ops. Disabling them says so instead of letting
        // the author click a button that cannot do anything.
        canMark: !ed.isActive('codeBlock'),
      };
    },
  });

  const currentLink = useMemo<LinkValue | null>(() => {
    if (!state?.link) return null;
    return { href: state.linkHref, newTab: state.linkNewTab };
  }, [state?.link, state?.linkHref, state?.linkNewTab]);

  const applyLink = useCallback(
    (next: LinkValue) => {
      if (!editor) return;
      const attrs = {
        href: next.href,
        target: next.newTab ? '_blank' : null,
        rel: next.newTab ? 'noopener noreferrer' : null,
      };

      // With a collapsed caret and no link under it there is no range to mark,
      // so `setLink` applied the mark to nothing and the click appeared to do
      // nothing at all. Insert the URL as its own linked text instead, which is
      // what every other CMS does in this situation.
      if (editor.state.selection.empty && !editor.isActive('link')) {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'text',
            text: next.href,
            marks: [{ type: 'link', attrs }],
          })
          // Leaving the mark active would extend the link over whatever the
          // author types next.
          .unsetMark('link')
          .run();
        return;
      }

      // extendMarkRange makes "caret anywhere inside the link" edit the whole
      // link rather than splitting it in two.
      editor.chain().focus().extendMarkRange('link').setLink(attrs).run();
    },
    [editor],
  );

  const removeLink = useCallback(() => {
    editor?.chain().focus().extendMarkRange('link').unsetLink().run();
  }, [editor]);

  const insertImage = useCallback(
    (asset: MediaPickerSelection) => {
      if (!editor) return;
      editor
        .chain()
        .focus()
        .setImage({ src: asset.url, alt: asset.altText ?? asset.filename })
        .run();
      setMediaOpen(false);
    },
    [editor],
  );

  if (!editor || !state) return null;

  const marksDisabled = !state.canMark;

  return (
    <div className={cn('overflow-hidden rounded-md border bg-background', className)}>
      {/*
        Scrolls on narrow screens instead of wrapping into three rows and
        pushing the editor off-screen. min-w-0 on the wrapper is what stops the
        rail from widening its grid column and creating page-level overflow.
      */}
      <div className="min-w-0 border-b">
        <div
          role="toolbar"
          aria-label="Formatting"
          aria-controls="cms-editor-content"
          className="flex items-stretch gap-0.5 overflow-x-auto p-1 [scrollbar-width:thin]"
        >
          <ToolbarButton
            active={state.h1}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            label="Heading 1"
          >
            <Heading1 className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.h2}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            label="Heading 2"
          >
            <Heading2 className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.h3}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            label="Heading 3"
          >
            <Heading3 className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.h4}
            onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
            label="Heading 4"
          >
            <Heading4 className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton
            active={state.bold}
            disabled={marksDisabled}
            onClick={() => editor.chain().focus().toggleBold().run()}
            label="Bold"
          >
            <Bold className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.italic}
            disabled={marksDisabled}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            label="Italic"
          >
            <Italic className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.underline}
            disabled={marksDisabled}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            label="Underline"
          >
            <UnderlineIcon className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.strike}
            disabled={marksDisabled}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            label="Strikethrough"
          >
            <Strikethrough className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton
            active={state.bulletList}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            label="Bullet list"
          >
            <List className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.orderedList}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            label="Numbered list"
          >
            <ListOrdered className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.blockquote}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            label="Quote"
          >
            <Quote className="h-4 w-4" />
          </ToolbarButton>

          <ToolbarSeparator />

          <ToolbarButton
            active={state.link}
            disabled={marksDisabled}
            onClick={() => setLinkOpen(true)}
            label={state.link ? 'Edit link' : 'Insert link'}
          >
            <Link2 className="h-4 w-4" />
          </ToolbarButton>
          {/* Always rendered. This used to be gated on mediaUsage, which callers
              only supply once an entity has an id — so on a NEW policy or page the
              image button simply did not exist and image insertion looked broken.
              DAM usage tracking is the only thing that needs the id, and it is
              best-effort inside MediaPicker. */}
          <ToolbarButton onClick={() => setMediaOpen(true)} label="Insert image">
            <ImageIcon className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            disabled={state.inTable}
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            label="Insert table"
          >
            <Table2 className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            label="Divider"
          >
            <Minus className="h-4 w-4" />
          </ToolbarButton>
          <ToolbarButton
            active={state.codeBlock}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            label="Code block"
          >
            <Code className="h-4 w-4" />
          </ToolbarButton>
        </div>
      </div>

      {/* Clicking the padding around the text should put the caret in the
          document, the way it does in every other editor. */}
      {/* grid rather than block so the ProseMirror element stretches to the
          full minHeight — `min-height: 100%` inside a plain block parent with
          no fixed height resolves to 0, which is why clicking low in an empty
          editor did not focus it. */}
      <div
        id="cms-editor-content"
        style={{ minHeight }}
        className="grid cursor-text"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) editor.chain().focus('end').run();
        }}
      >
        <EditorContent editor={editor} className="grid" />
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
