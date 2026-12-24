import type { ReactNode } from 'react';

const BLOCK = /^(#{1,3} |> |```|[-*] |\d+\. )/;

/**
 * Shows the headings, lists, quotes and code blocks that authors write in Markdown.
 * Everything is rendered as text, so an article cannot add HTML or scripts.
 */
export function Article({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  const take = (matches: (line: string) => boolean, from: number) => {
    let end = from;
    while (end < lines.length && matches(lines[end])) end += 1;
    return lines.slice(from, end);
  };

  for (let index = 0; index < lines.length; ) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
    } else if (line.startsWith('```')) {
      const code = take((item) => !item.trim().startsWith('```'), index + 1);
      blocks.push(
        <pre key={index} dir="ltr" className="overflow-x-auto rounded-lg border border-line bg-raised p-4 text-sm">
          <code>{code.join('\n')}</code>
        </pre>,
      );
      index += code.length + 2;
    } else if (/^#{1,3} /.test(line)) {
      const heading = line.replace(/^#+ /, '');
      blocks.push(
        line.startsWith('### ') ? (
          <h3 key={index} className="pt-3 text-lg font-bold">{heading}</h3>
        ) : (
          <h2 key={index} className="pt-4 text-2xl font-bold">{heading}</h2>
        ),
      );
      index += 1;
    } else if (line.startsWith('> ')) {
      const quote = take((item) => item.trim().startsWith('> '), index);
      blocks.push(
        <blockquote key={index} className="border-s-4 border-line-strong ps-4 text-ink-2">
          {quote.map((item) => item.trim().slice(2)).join(' ')}
        </blockquote>,
      );
      index += quote.length;
    } else if (/^([-*]|\d+\.) /.test(line)) {
      const pattern = /^\d/.test(line) ? /^\d+\. / : /^[-*] /;
      const items = take((item) => pattern.test(item.trim()), index);
      const List = /^\d/.test(line) ? 'ol' : 'ul';
      blocks.push(
        <List key={index} className={`space-y-1 ps-6 ${List === 'ol' ? 'list-decimal' : 'list-disc'}`}>
          {items.map((item, position) => (
            <li key={position}>{item.trim().replace(pattern, '')}</li>
          ))}
        </List>,
      );
      index += items.length;
    } else {
      const paragraph = take((item) => Boolean(item.trim()) && !BLOCK.test(item.trim()), index);
      blocks.push(<p key={index}>{paragraph.join(' ')}</p>);
      index += Math.max(1, paragraph.length);
    }
  }

  return <div dir="auto" className="max-w-prose space-y-4 text-lg leading-relaxed">{blocks}</div>;
}
