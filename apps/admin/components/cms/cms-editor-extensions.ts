import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import type { Extensions } from '@tiptap/core';

/** Schemes that must never reach an href, in the editor or in the database. */
const UNSAFE_SCHEME = /^\s*(javascript|data|vbscript|file|blob):/i;

/**
 * The editor's own guard, mirroring `sanitizeCmsHtmlForSave` and the storefront
 * sanitizer. Content pasted into the editor never goes through the save
 * sanitizer until `onUpdate` fires, so rejecting here keeps a hostile href from
 * ever existing as a live mark in the document.
 */
export function isSafeCmsHref(href: string): boolean {
  return !UNSAFE_SCHEME.test(href);
}

/**
 * Single source of truth for the CMS editor's schema.
 *
 * It lives apart from the React component so the structural tests instantiate
 * the exact same node and mark set the admin renders with — a test that builds
 * its own extension list proves nothing about the editor authors actually use.
 */
export function buildCmsEditorExtensions(placeholder = 'Write your content…'): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      codeBlock: {},
    }),
    Underline,
    Link.configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      // Bare domains typed into the link dialog are normalised to https there;
      // this covers autolink and paste, which bypass the dialog.
      defaultProtocol: 'https',
      protocols: ['http', 'https', 'mailto', 'tel'],
      // `validate` is what `setLink`, autolink and paste all funnel through, so
      // it is the one place that reliably blocks a scheme from becoming a mark.
      validate: (href) => isSafeCmsHref(href),
    }),
    Image.configure({ inline: false, allowBase64: false }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Placeholder.configure({ placeholder }),
  ];
}
