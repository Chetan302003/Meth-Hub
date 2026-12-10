import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Custom remark plugin to support <u>...</u>, <ins>...</ins>, and ++...++ underline syntax
function remarkUnderline() {
  return (tree: any) => {
    function walk(node: any) {
      if (!node || !node.children) return;
      const newChildren: any[] = [];
      let inUnderline = false;
      let underlineNodes: any[] = [];

      for (const child of node.children) {
        if (
          child.type === 'html' &&
          (child.value.trim() === '<u>' || child.value.trim() === '<ins>')
        ) {
          inUnderline = true;
          underlineNodes = [];
          continue;
        }
        if (
          child.type === 'html' &&
          (child.value.trim() === '</u>' || child.value.trim() === '</ins>')
        ) {
          inUnderline = false;
          for (const uChild of underlineNodes) walk(uChild);
          newChildren.push({
            type: 'underline',
            data: {
              hName: 'u',
              hProperties: { className: 'underline underline-offset-4 decoration-primary/70 font-medium' },
            },
            children: underlineNodes,
          });
          underlineNodes = [];
          continue;
        }

        if (inUnderline) {
          underlineNodes.push(child);
        } else {
          walk(child);
          newChildren.push(child);
        }
      }

      if (inUnderline) {
        newChildren.push(...underlineNodes);
      }
      node.children = newChildren;
    }
    walk(tree);
  };
}

interface MarkdownViewProps {
  content: string;
  className?: string;
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({ content, className = '' }) => {
  if (!content) return null;

  // Preprocess any ++underlined++ into <u>underlined</u>
  const processedContent = content.replace(/\+\+([^\+\n]+?)\+\+/g, '<u>$1</u>');

  return (
    <div
      className={`prose prose-invert prose-sm max-w-none text-muted-foreground prose-p:leading-relaxed prose-headings:text-foreground prose-headings:font-bold prose-strong:text-white prose-strong:font-bold prose-em:italic prose-em:text-gray-200 prose-a:text-primary hover:prose-a:underline prose-code:text-primary prose-code:bg-white/5 prose-code:px-1 prose-code:py-0.5 prose-code:rounded custom-scrollbar ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkUnderline]}
        components={{
          u: ({ children, className: uClass, ...props }: any) => (
            <u className={uClass || 'underline underline-offset-4 decoration-primary/70 font-medium'} {...props}>
              {children}
            </u>
          ),
          strong: ({ children, ...props }: any) => (
            <strong className="font-bold text-white tracking-wide" {...props}>
              {children}
            </strong>
          ),
          em: ({ children, ...props }: any) => (
            <em className="italic text-gray-200" {...props}>
              {children}
            </em>
          ),
          p: ({ children, ...props }: any) => (
            <p className="my-1.5 leading-relaxed text-gray-300" {...props}>
              {children}
            </p>
          ),
          ul: ({ children, ...props }: any) => (
            <ul className="list-disc list-inside my-2 space-y-1 text-gray-300" {...props}>
              {children}
            </ul>
          ),
          ol: ({ children, ...props }: any) => (
            <ol className="list-decimal list-inside my-2 space-y-1 text-gray-300" {...props}>
              {children}
            </ol>
          ),
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
};
