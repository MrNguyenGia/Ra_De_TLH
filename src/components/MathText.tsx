import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/contrib/mhchem.mjs';

interface MathSegment {
  type: 'text' | 'inline' | 'display';
  content: string;
}

export function splitMathSegments(input: string): MathSegment[] {
  if (!input) return [];
  const segments: MathSegment[] = [];
  // Match $$...$$ (display) or $...$ (inline, not escaped \$)
  const regex = /\$\$([\s\S]+?)\$\$|\$((?:\\.|[^$\\\n])+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: input.slice(lastIndex, match.index),
      });
    }
    if (match[1] !== undefined) {
      segments.push({ type: 'display', content: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ type: 'inline', content: match[2].trim() });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: 'text',
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

interface MathTextProps {
  text: string;
  className?: string;
}

export function MathText({ text, className = '' }: MathTextProps) {
  const rendered = useMemo(() => {
    const segments = splitMathSegments(text);
    return segments.map((seg, idx) => {
      if (seg.type === 'text') {
        return { key: idx, type: 'text' as const, content: seg.content };
      }
      try {
        const html = katex.renderToString(seg.content, {
          displayMode: seg.type === 'display',
          throwOnError: false,
          strict: false,
          trust: false,
        });
        return { key: idx, type: seg.type, html };
      } catch {
        return { key: idx, type: 'text' as const, content: seg.content };
      }
    });
  }, [text]);

  return (
    <span className={`whitespace-pre-line break-words ${className}`}>
      {rendered.map((item) => {
        if (item.type === 'text') {
          return <span key={item.key}>{item.content}</span>;
        }
        if (item.type === 'display') {
          return (
            <span
              key={item.key}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: item.html }}
            />
          );
        }
        return (
          <span
            key={item.key}
            className="inline px-0.5"
            dangerouslySetInnerHTML={{ __html: item.html }}
          />
        );
      })}
    </span>
  );
}
