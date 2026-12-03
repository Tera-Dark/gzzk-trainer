import { useMemo } from 'react';
import { renderMarkdown } from '../lib/md';

interface MarkdownContentProps {
  src: string;
  className?: string;
}

export function MarkdownContent({ src, className = '' }: MarkdownContentProps) {
  const html = useMemo(() => renderMarkdown(src), [src]);
  return (
    <div
      className={`exam-md ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
