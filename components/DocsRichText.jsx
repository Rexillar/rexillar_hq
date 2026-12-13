'use client';

import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Code, Heading2, List } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function DocsRichText({ content, setContent }) {
  const editor = useEditor({
    extensions: [StarterKit],
    immediatelyRender: false,
    content: '<pre>' + content.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</pre>',
    editorProps: { attributes: { class: 'prose prose-invert max-w-none min-h-[380px] p-4 text-sm text-zinc-200 focus:outline-none' } },
    onUpdate: ({ editor }) => setContent(editor.getText()),
  });
  return <>
    {editor && (
      <div className="flex items-center gap-1 border-b border-white/[0.06] bg-[#101216] px-3 py-1.5">
        <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleBold().run()} aria-label="Bold">
          <Bold size={13} />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} aria-label="Heading">
          <Heading2 size={13} />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleBulletList().run()} aria-label="Bullet list">
          <List size={13} />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => editor.chain().focus().toggleCodeBlock().run()} aria-label="Code block">
          <Code size={13} />
        </Button>
      </div>
    )}

    <EditorContent editor={editor}/>
  </>;
}
