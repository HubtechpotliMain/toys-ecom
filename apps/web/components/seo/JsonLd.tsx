interface JsonLdProps {
  data: Record<string, unknown> | Record<string, unknown>[];
}

export function JsonLd({ data }: JsonLdProps) {
  // JSON.stringify does not escape "</script>" — some fields here (e.g. a
  // review comment in productJsonLd) come from user-submitted text, and a
  // literal "</script>" inside it would prematurely close this tag and
  // inject the remainder as raw HTML into the page.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
