import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import { Color } from '@tiptap/extension-color'
import { TextStyle } from '@tiptap/extension-text-style'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import {GifPanel,useGifConfig} from '../chat/Gifs'
import { api } from '../lib/api'
import { isEmptyRich, renderRich, toEditableHtml } from '../lib/rich.js'
import './editor.css'
import { Select } from './Select.jsx'

function btn(editor, action, active, label, title, onClick) {
  return (
    <button
      type="button"
      className={active ? 'ed-btn is-on' : 'ed-btn'}
      title={title}
      aria-pressed={active || undefined}
      disabled={!editor}
      onMouseDown={(event) => {
        event.preventDefault()
        onClick?.()
      }}
    >
      {label}
    </button>
  )
}

export function RichText({ value, onChange, placeholder = '', minHeight = 160 }) {
  const gifs=useGifConfig()
  const [gifOpen,show]=useState(false)
  const [preview, setPreview] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [href, setHref] = useState('')
  const fileRef = useRef(null)
  const last = useRef(value)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      TextStyle,
      Color,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Link.configure({ openOnClick: false, autolink: true, defaultProtocol: 'https' }),
      Image.configure({ inline: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: toEditableHtml(value),
    editorProps: { attributes: { class: 'ed-area prose' } },
    onUpdate: ({ editor: current }) => {
      const html = current.getHTML()
      last.current = html
      onChange?.(isEmptyRich(html) ? '' : html)
    },
  })

  useEffect(() => {
    if (!editor) return
    if (value === last.current) return
    last.current = value
    editor.commands.setContent(toEditableHtml(value), false)
  }, [editor, value])

  const applyLink = () => {
    const url = href.trim()
    if (url) editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
    else editor.chain().focus().unsetLink().run()
    setLinkOpen(false)
  }

  const uploadImage = async (file) => {
    if (!file || !editor) return
    const uploaded = await api.upload([file])
    const url = uploaded.attachments?.[0]?.url
    if (url) editor.chain().focus().setImage({ src: url, alt: file.name.replace(/\.[^.]+$/, '') }).run()
  }

  if (!editor) return <div className="ed" style={{ minHeight }} />

  return (
    <div className="ed">
      <div style={{position:'relative'}}>{gifOpen&&<GifPanel config={gifs} onClose={()=>show(false)} onPick={g=>{editor.chain().focus().setImage({src:g.url}).run();show(false)}}/>}</div>
      <div className="ed-bar" role="toolbar" aria-label="Оформление текста">
        <Select
          className="ed-select"
          aria-label="Заголовок"
          value={editor.isActive('heading', { level: 1 }) ? '1' : editor.isActive('heading', { level: 2 }) ? '2' : editor.isActive('heading', { level: 3 }) ? '3' : 'p'}
          onChange={(event) => {
            const level = Number(event.target.value)
            const chain = editor.chain().focus()
            if (level) chain.toggleHeading({ level }).run()
            else chain.setParagraph().run()
          }}
        >
          <option value="p">Текст</option>
          <option value="1">Заголовок 1</option>
          <option value="2">Заголовок 2</option>
          <option value="3">Заголовок 3</option>
        </Select>
        {btn(editor, 'b', editor.isActive('bold'), 'Ж', 'Жирный, Ctrl+B', () => editor.chain().focus().toggleBold().run())}
        {btn(editor, 'i', editor.isActive('italic'), 'К', 'Курсив, Ctrl+I', () => editor.chain().focus().toggleItalic().run())}
        {btn(editor, 'u', editor.isActive('underline'), 'Ч', 'Подчёркнутый, Ctrl+U', () => editor.chain().focus().toggleUnderline().run())}
        {btn(editor, 's', editor.isActive('strike'), 'З', 'Зачёркнутый, Ctrl+Shift+S', () => editor.chain().focus().toggleStrike().run())}
        <label className="ed-color" title="Цвет">
          <input
            type="color"
            aria-label="Цвет текста"
            value={editor.getAttributes('textStyle').color || '#8ad45a'}
            onInput={(event) => editor.chain().focus().setColor(event.target.value).run()}
          />
        </label>
        {btn(editor, 'ul', editor.isActive('bulletList'), '•', 'Маркированный список', () => editor.chain().focus().toggleBulletList().run())}
        {btn(editor, 'ol', editor.isActive('orderedList'), '1.', 'Нумерованный список', () => editor.chain().focus().toggleOrderedList().run())}
        {btn(editor, 'q', editor.isActive('blockquote'), '«»', 'Цитата', () => editor.chain().focus().toggleBlockquote().run())}
        {btn(editor, 'code', editor.isActive('codeBlock'), '</>', 'Блок кода', () => editor.chain().focus().toggleCodeBlock().run())}
        {btn(editor, 'hr', false, '—', 'Разделитель', () => editor.chain().focus().setHorizontalRule().run())}
        {btn(editor, 'al', editor.isActive({ textAlign: 'left' }), '⟸', 'По левому краю', () => editor.chain().focus().setTextAlign('left').run())}
        {btn(editor, 'ac', editor.isActive({ textAlign: 'center' }), '⇔', 'По центру', () => editor.chain().focus().setTextAlign('center').run())}
        {btn(editor, 'ar', editor.isActive({ textAlign: 'right' }), '⟹', 'По правому краю', () => editor.chain().focus().setTextAlign('right').run())}
        {btn(editor, 'link', editor.isActive('link'), 'URL', 'Ссылка, Ctrl+K', () => {
          setHref(editor.getAttributes('link').href || '')
          setLinkOpen((open) => !open)
        })}
        {gifs?.enabled&&<button type="button" className="ed-btn cm-gif-btn" onClick={()=>show(!gifOpen)}>GIF</button>}
        {btn(editor, 'img', false, '🖼', 'Картинка', () => fileRef.current?.click())}
        {btn(editor, 'undo', false, '↶', 'Отменить, Ctrl+Z', () => editor.chain().focus().undo().run())}
        {btn(editor, 'redo', false, '↷', 'Повторить, Ctrl+Shift+Z', () => editor.chain().focus().redo().run())}
        <span className="ed-spacer" />
        {btn(editor, 'prev', preview, preview ? 'Редактор' : 'Просмотр', 'Предпросмотр', () => setPreview((v) => !v))}
      </div>
      {linkOpen ? (
        <div className="ed-link">
          <input
            className="input"
            value={href}
            placeholder="https:// или /страница"
            onChange={(event) => setHref(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                applyLink()
              }
              if (event.key === 'Escape') setLinkOpen(false)
            }}
          />
          <button type="button" className="btn sm go" onClick={applyLink}>
            Ок
          </button>
          <button
            type="button"
            className="btn sm quiet"
            onClick={() => {
              editor.chain().focus().unsetLink().run()
              setLinkOpen(false)
            }}
          >
            Снять
          </button>
        </div>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          uploadImage(file).catch(() => {})
        }}
      />
      {preview ? (
        <div className="ed-preview prose" style={{ minHeight }} dangerouslySetInnerHTML={{ __html: renderRich(editor.getHTML()) }} />
      ) : (
        <EditorContent editor={editor} style={{ minHeight }} />
      )}
      <p className="ed-hint">
        Ctrl+B жирный · Ctrl+I курсив · Ctrl+U подчёркнутый · Ctrl+Z отмена · Ctrl+Shift+Z повтор
      </p>
    </div>
  )
}

export { isEmptyRich }
