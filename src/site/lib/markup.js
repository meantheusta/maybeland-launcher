// Forum BBCode: [b] [i] [u] [code] [img] [url=…]. Everything is escaped first.
const escape = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export function renderMarkup(value) {
  return escape(value || '')
    .replace(
      /\[project\](\/uploads\/[\w-]+\.(schem|litematic|bbmodel|bdengine))\[\/project\]/gi,
      '<a href="$1" download>↓ Скачать .$2</a>',
    )
    .replace(
      /\[video\](\/uploads\/[\w-]+\.(?:mp4|webm|mov))\[\/video\]/gi,
      '<video controls preload="metadata" src="$1"></video>',
    )
    .replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, '<blockquote>$1</blockquote>')
    .replace(/\[spoiler\]([\s\S]*?)\[\/spoiler\]/gi, '<details><summary>Спойлер</summary>$1</details>')
    .replace(/(^|\s)@([a-z0-9_]{3,16})\b/gi, '$1<a href="/players/$2">@$2</a>')
    .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
    .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
    .replace(/\[code\]([\s\S]*?)\[\/code\]/gi, '<code>$1</code>')
    .replace(/\[img\]((?:https?:\/\/|\/uploads\/)[^\s[\]"]+)\[\/img\]/gi, '<img src="$1" alt="" loading="lazy" />')
    .replace(
      /\[url=(https?:\/\/[^\]\s"]+)\]([\s\S]*?)\[\/url\]/gi,
      '<a href="$1" target="_blank" rel="noopener noreferrer nofollow">$2</a>',
    )
    .replace(/\n/g, '<br />')
}

export const MARKUP_TAGS = [
  { label: 'Спойлер', title: 'Скрыть текст', open: '[spoiler]', close: '[/spoiler]' },
  { label: 'Ж', title: 'Жирный', open: '[b]', close: '[/b]' },
  { label: 'К', title: 'Курсив', open: '[i]', close: '[/i]' },
  { label: 'П', title: 'Подчёркнутый', open: '[u]', close: '[/u]' },
  { label: '</>', title: 'Код', open: '[code]', close: '[/code]' },
  { label: 'Ссылка', title: 'Ссылка', open: '[url=https://]', close: '[/url]' },
  { label: 'Картинка', title: 'Картинка по ссылке', open: '[img]', close: '[/img]' },
]
