/**
 * @vitest-environment jsdom
 *
 * Proves the toolbar commands produce real semantic structure — <h2>, <a href>,
 * lists, blockquote — and that it survives the save-time sanitizer. This is the
 * property the styling fix must not be mistaken for: the structure has to be
 * correct in the ProseMirror document, not merely painted to look correct.
 *
 * Runs in jsdom rather than a browser because the dev server serves stale
 * modules for component edits.
 */
import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { buildCmsEditorExtensions, isSafeCmsHref } from './cms-editor-extensions';
import { sanitizeCmsHtmlForSave } from '@/lib/sanitize-cms-html';

function makeEditor(content = '<p>Hello world</p>') {
  return new Editor({
    element: document.createElement('div'),
    extensions: buildCmsEditorExtensions(),
    content,
  });
}

describe('headings', () => {
  for (const level of [1, 2, 3, 4] as const) {
    it(`toggleHeading(${level}) produces a semantic h${level} that survives the save pass`, () => {
      const editor = makeEditor();
      editor.commands.selectAll();
      editor.commands.toggleHeading({ level });

      expect(editor.isActive('heading', { level })).toBe(true);
      expect(editor.getHTML()).toContain(`<h${level}>Hello world</h${level}>`);
      expect(sanitizeCmsHtmlForSave(editor.getHTML())).toContain(`<h${level}>`);
      editor.destroy();
    });
  }

  it('toggling the active heading again returns it to a paragraph', () => {
    const editor = makeEditor();
    editor.commands.selectAll();
    editor.commands.toggleHeading({ level: 2 });
    editor.commands.toggleHeading({ level: 2 });
    expect(editor.isActive('heading', { level: 2 })).toBe(false);
    expect(editor.getHTML()).toContain('<p>Hello world</p>');
    editor.destroy();
  });

  it('active state tracks the caret moving between a heading and a paragraph', () => {
    const editor = makeEditor('<h2>Head</h2><p>Body</p>');
    editor.commands.setTextSelection(3);
    expect(editor.isActive('heading', { level: 2 })).toBe(true);

    editor.commands.setTextSelection(editor.state.doc.content.size - 2);
    expect(editor.isActive('heading', { level: 2 })).toBe(false);
    expect(editor.isActive('paragraph')).toBe(true);
    editor.destroy();
  });

  it('a multi-block selection converts every block to the chosen heading', () => {
    const editor = makeEditor('<p>One</p><p>Two</p>');
    editor.commands.selectAll();
    editor.commands.toggleHeading({ level: 3 });
    const html = editor.getHTML();
    expect(html).toContain('<h3>One</h3>');
    expect(html).toContain('<h3>Two</h3>');
    editor.destroy();
  });

  it('Enter at the end of a heading starts a paragraph, not another heading', () => {
    const editor = makeEditor('<h2>Head</h2>');
    editor.commands.setTextSelection(5); // end of "Head"
    editor.commands.splitBlock();
    expect(editor.isActive('heading')).toBe(false);
    expect(editor.getHTML()).toBe('<h2>Head</h2><p></p>');
    editor.destroy();
  });
});

describe('links', () => {
  it('setLink over a selection produces a real anchor with an href', () => {
    const editor = makeEditor('<p>Best toys for kids</p>');
    editor.commands.setTextSelection({ from: 6, to: 19 });
    editor.commands.setLink({ href: 'https://example.com' });

    expect(editor.isActive('link')).toBe(true);
    expect(editor.getAttributes('link').href).toBe('https://example.com');
    expect(editor.getHTML()).toMatch(
      /<a [^>]*href="https:\/\/example\.com"[^>]*>toys for kids<\/a>/,
    );
    expect(sanitizeCmsHtmlForSave(editor.getHTML())).toMatch(/href="https:\/\/example\.com"/);
    editor.destroy();
  });

  it.each(['/collections/toys', '/blog/best-toys', '/products/example-product', 'mailto:hi@example.com', 'tel:+911234567890', 'http://example.com'])(
    'accepts %s and keeps it through the sanitizer',
    (href) => {
      const editor = makeEditor('<p>anchor</p>');
      editor.commands.selectAll();
      editor.commands.setLink({ href });
      expect(editor.getAttributes('link').href).toBe(href);
      expect(sanitizeCmsHtmlForSave(editor.getHTML())).toContain(`href="${href}"`);
      editor.destroy();
    },
  );

  it('an existing link can be edited in place and then removed', () => {
    const editor = makeEditor('<p>see <a href="https://old.test">the docs</a> now</p>');
    editor.commands.setTextSelection(7);
    expect(editor.isActive('link')).toBe(true);

    editor.chain().extendMarkRange('link').setLink({ href: 'https://new.test' }).run();
    expect(editor.getAttributes('link').href).toBe('https://new.test');
    expect(editor.getHTML()).toMatch(/href="https:\/\/new\.test"[^>]*>the docs<\/a>/);

    editor.chain().extendMarkRange('link').unsetLink().run();
    expect(editor.getHTML()).not.toContain('<a ');
    expect(editor.getHTML()).toContain('the docs');
    editor.destroy();
  });

  it('inserting a link with nothing selected writes the URL as the link text', () => {
    const editor = makeEditor('<p></p>');
    editor.commands.focus();
    // This is the collapsed-caret path the toolbar takes when no text is
    // selected: without inserting text first, setLink applies a mark over an
    // empty range and nothing appears in the document at all.
    editor
      .chain()
      .insertContent({ type: 'text', text: 'https://example.com', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] })
      .run();
    expect(editor.getHTML()).toMatch(
      /<a [^>]*href="https:\/\/example\.com"[^>]*>https:\/\/example\.com<\/a>/,
    );
    editor.destroy();
  });

  it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>x</script>', 'vbscript:msgbox'])(
    'refuses the unsafe scheme %s',
    (href) => {
      expect(isSafeCmsHref(href)).toBe(false);

      const editor = makeEditor('<p>anchor</p>');
      editor.commands.selectAll();
      editor.commands.setLink({ href });
      // The extension's `validate` rejects it, so no link mark is created.
      expect(editor.isActive('link')).toBe(false);
      const saved = sanitizeCmsHtmlForSave(editor.getHTML());
      expect(saved).not.toMatch(/javascript:/i);
      expect(saved).not.toMatch(/vbscript:/i);
      expect(saved).not.toMatch(/data:text\/html/i);
      editor.destroy();
    },
  );

  it('an unsafe href pasted as raw HTML never becomes a live link mark', () => {
    const editor = makeEditor('<p><a href="javascript:alert(1)">click</a></p>');
    expect(editor.getHTML()).not.toMatch(/javascript:/i);
    expect(sanitizeCmsHtmlForSave(editor.getHTML())).not.toMatch(/javascript:/i);
    editor.destroy();
  });
});

describe('other blocks and marks', () => {
  // Each block type gets its own editor: toggling one off does not always
  // restore a plain paragraph, so sharing an editor makes a later assertion
  // depend on the previous toggle's leftovers rather than on the command.
  it.each([
    ['bulletList', 'toggleBulletList', /^<ul><li><p>Hello world<\/p><\/li><\/ul>$/],
    ['orderedList', 'toggleOrderedList', /^<ol><li><p>Hello world<\/p><\/li><\/ol>$/],
    ['blockquote', 'toggleBlockquote', /^<blockquote><p>Hello world<\/p><\/blockquote>$/],
    ['codeBlock', 'toggleCodeBlock', /^<pre><code>Hello world<\/code><\/pre>$/],
  ] as const)('%s is real structure and reports itself active', (name, command, shape) => {
    const editor = makeEditor();
    editor.commands.selectAll();
    (editor.commands as unknown as Record<string, () => boolean>)[command]!();

    expect(editor.getHTML()).toMatch(shape);
    expect(editor.isActive(name)).toBe(true);
    editor.destroy();
  });

  it('a horizontal rule is a real hr that survives the save pass', () => {
    const editor = makeEditor();
    editor.commands.setHorizontalRule();
    expect(editor.getHTML()).toMatch(/<hr>/);
    expect(sanitizeCmsHtmlForSave(editor.getHTML())).toContain('<hr />');
    editor.destroy();
  });

  it('bold, italic, underline and strike round-trip through the sanitizer', () => {
    const editor = makeEditor();
    editor.commands.selectAll();
    editor.chain().toggleBold().toggleItalic().toggleUnderline().toggleStrike().run();
    const saved = sanitizeCmsHtmlForSave(editor.getHTML());
    for (const tag of ['<strong>', '<em>', '<u>', '<s>']) {
      expect(saved).toContain(tag);
    }
    editor.destroy();
  });

  it('image insertion keeps src and alt through the sanitizer', () => {
    const editor = makeEditor();
    editor.commands.setImage({ src: 'https://cdn.test/a.png', alt: 'A toy' });
    const saved = sanitizeCmsHtmlForSave(editor.getHTML());
    expect(saved).toMatch(/<img[^>]*src="https:\/\/cdn\.test\/a\.png"/);
    expect(saved).toMatch(/alt="A toy"/);
    editor.destroy();
  });

  it('a table survives the save pass as a real table', () => {
    const editor = makeEditor();
    editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
    const saved = sanitizeCmsHtmlForSave(editor.getHTML());
    for (const tag of ['<table>', '<tbody>', '<tr>', '<th', '<td']) {
      expect(saved).toContain(tag);
    }
    editor.destroy();
  });
});

describe('round trip', () => {
  it('a full authored document is byte-identical after a save/reload cycle', () => {
    const editor = makeEditor(
      [
        '<h1>10 Best Educational Toys for Kids</h1>',
        '<p>Educational toys help children learn through play.</p>',
        '<h2>Why Educational Toys Matter</h2>',
        '<p>Choose toys that encourage creativity and problem solving.</p>',
        '<h3>1. Building Blocks</h3>',
        '<h4>Ages 3+</h4>',
        '<p>Building blocks improve <strong>spatial</strong> <em>reasoning</em>.</p>',
        '<p><a href="https://example.com">Learn more about educational toys</a></p>',
        '<p><a href="/collections/toys">Browse our toys</a></p>',
        '<ul><li><p>Building blocks</p></li><li><p>Puzzles</p></li><li><p>STEM kits</p></li></ul>',
        '<ol><li><p>Choose age appropriate toys</p></li><li><p>Check safety</p></li></ol>',
        '<blockquote><p>Learning through play makes education more engaging.</p></blockquote>',
        '<p><u>Underline</u> and <s>strikethrough</s>.</p>',
        '<hr>',
        '<img src="https://cdn.test/blocks.png" alt="Wooden blocks">',
      ].join(''),
    );

    // What the admin sends to the API.
    const saved = sanitizeCmsHtmlForSave(editor.getHTML());

    // What the admin edit page loads back into a fresh editor.
    const reloaded = makeEditor(saved);
    const resaved = sanitizeCmsHtmlForSave(reloaded.getHTML());

    expect(resaved).toBe(saved);
    for (const tag of ['<h1>', '<h2>', '<h3>', '<h4>', '<ul>', '<ol>', '<blockquote>', '<hr />', '<img', '<strong>', '<em>', '<u>', '<s>']) {
      expect(resaved).toContain(tag);
    }
    expect(resaved).toContain('href="https://example.com"');
    expect(resaved).toContain('href="/collections/toys"');

    editor.destroy();
    reloaded.destroy();
  });
});
