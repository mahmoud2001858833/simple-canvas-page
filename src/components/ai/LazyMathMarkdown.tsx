import { lazy, Suspense } from "react";

// The markdown + KaTeX renderer is ~1 MB of code. Load it only when a message is actually shown,
// and show the plain text meanwhile so nothing jumps or disappears.
const MathMarkdownImpl = lazy(() => import("./MathMarkdown"));

interface LazyMathMarkdownProps {
  content: string;
  className?: string;
}

export function MathMarkdown({ content, className }: LazyMathMarkdownProps) {
  return (
    <Suspense fallback={<div className={className} style={{ whiteSpace: "pre-wrap" }}>{content}</div>}>
      <MathMarkdownImpl content={content} className={className} />
    </Suspense>
  );
}
