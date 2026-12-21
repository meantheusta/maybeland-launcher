import { useBrowserLayoutEffect } from '../lib/layout'
import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './select.css'

const textOf = (node) => {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement(node)) return textOf(node.props.children)
  return ''
}

/** Пункты из дочерних <option> (и <optgroup>), как у нативного <select>. */
function readOptions(children, group = '') {
  const out = []
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === Fragment) out.push(...readOptions(child.props.children, group))
    else if (child.type === 'optgroup') out.push(...readOptions(child.props.children, child.props.label || ''))
    else if (child.type === 'option') {
      const label = textOf(child.props.children)
      out.push({
        value: child.props.value !== undefined ? String(child.props.value) : label,
        label,
        disabled: Boolean(child.props.disabled),
        group,
      })
    }
  })
  return out
}

/**
 * Выпадающий список в стиле сайта вместо нативного <select>.
 * Принимает то же, что <select>: value, onChange(event) с event.target.value, <option> внутри,
 * disabled, className, style, id, name, aria-label / aria-labelledby.
 * Клавиатура: Enter, Пробел, ↓/↑ открывают; ↓/↑, Home/End, PageUp/PageDown двигают;
 * Enter/Пробел выбирают; Esc и Tab закрывают; набор букв переходит к пункту.
 */
export function Select({ value, defaultValue, onChange, children, className = '', style, disabled = false, id, name, title, onBlur, onFocus, ...rest }) {
  const options = readOptions(children)
  const [inner, setInner] = useState(defaultValue !== undefined ? String(defaultValue) : undefined)
  const current = value !== undefined ? String(value) : inner !== undefined ? inner : options[0]?.value ?? ''
  const selected = options.findIndex((o) => o.value === current)
  const shown = selected >= 0 ? options[selected] : null

  const uid = useId()
  const listId = uid + '-list'
  const btn = useRef(null)
  const pop = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState(null)
  const typed = useRef({ text: '', at: 0 })

  const aria = {}
  for (const key of Object.keys(rest)) if (key.startsWith('aria-') || key.startsWith('data-')) aria[key] = rest[key]

  const place = useCallback(() => {
    const el = btn.current
    const list = pop.current
    if (!el || !list) return
    const r = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const margin = 6
    const below = vh - r.bottom - margin
    const above = r.top - margin
    const want = Math.min(list.scrollHeight + 2, 320)
    const up = below < want && above > below
    const maxHeight = Math.max(96, Math.min(320, up ? above : below))
    const width = Math.min(Math.max(r.width, Math.min(list.scrollWidth + 2, 360)), vw - margin * 2)
    const left = Math.max(margin, Math.min(r.left, vw - width - margin))
    const height = Math.min(list.scrollHeight + 2, maxHeight)
    const top = up ? Math.max(margin, r.top - 4 - height) : r.bottom + 4
    setPos({ left, top, width, maxHeight, up, minWidth: r.width })
  }, [])

  useBrowserLayoutEffect(() => {
    if (open) place()
  }, [open, place, options.length])

  useEffect(() => {
    if (!open) return
    const away = (event) => {
      if (btn.current?.contains(event.target) || pop.current?.contains(event.target)) return
      setOpen(false)
    }
    const move = (event) => {
      if (pop.current?.contains(event.target)) return
      place()
    }
    document.addEventListener('pointerdown', away, true)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', move, true)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', move, true)
    }
  }, [open, place])

  useEffect(() => {
    if (!open || active < 0) return
    pop.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const firstEnabled = (from, step) => {
    for (let i = from; i >= 0 && i < options.length; i += step) if (!options[i].disabled) return i
    return -1
  }

  const openList = (to) => {
    if (disabled) return
    const start = selected >= 0 && !options[selected].disabled ? selected : firstEnabled(0, 1)
    setActive(to !== undefined ? to : start)
    setPos(null)
    setOpen(true)
  }

  const choose = (index) => {
    const option = options[index]
    if (!option || option.disabled) return
    setOpen(false)
    btn.current?.focus()
    if (value === undefined) setInner(option.value)
    if (onChange) {
      const target = { value: option.value, name: name || '' }
      onChange({ target, currentTarget: target, type: 'change', preventDefault() {}, stopPropagation() {} })
    }
  }

  const moveActive = (step) => {
    const from = active < 0 ? (step > 0 ? -1 : options.length) : active
    const next = firstEnabled(from + step, step)
    if (next >= 0) setActive(next)
  }

  const typeahead = (char) => {
    const now = Date.now()
    const text = (now - typed.current.at < 700 ? typed.current.text : '') + char.toLowerCase()
    typed.current = { text, at: now }
    const start = open ? active : selected
    for (let k = 1; k <= options.length; k++) {
      const i = (Math.max(start, 0) + (text.length > 1 ? k - 1 : k)) % options.length
      if (!options[i].disabled && options[i].label.trim().toLowerCase().startsWith(text)) {
        if (open) setActive(i)
        else choose(i)
        return
      }
    }
  }

  const onKeyDown = (event) => {
    const key = event.key
    if (disabled) return
    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
        event.preventDefault()
        openList()
      } else if (key === 'Home' || key === 'End') {
        event.preventDefault()
        openList(key === 'Home' ? firstEnabled(0, 1) : firstEnabled(options.length - 1, -1))
      } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typeahead(key)
      }
      return
    }
    if (key === 'ArrowDown') moveActive(1)
    else if (key === 'ArrowUp') moveActive(-1)
    else if (key === 'Home') setActive(firstEnabled(0, 1))
    else if (key === 'End') setActive(firstEnabled(options.length - 1, -1))
    else if (key === 'PageDown') {
      for (let k = 0; k < 8; k++) moveActive(1)
    } else if (key === 'PageUp') {
      for (let k = 0; k < 8; k++) moveActive(-1)
    } else if (key === 'Enter' || key === ' ') {
      choose(active)
    } else if (key === 'Escape') {
      setOpen(false)
    } else if (key === 'Tab') {
      if (active >= 0 && options[active] && options[active].value !== current) choose(active)
      setOpen(false)
      return
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeahead(key)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        id={id}
        title={title}
        style={style}
        className={'dd' + (className ? ' ' + className : '') + (open ? ' is-open' : '')}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${uid}-o${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        onFocus={onFocus}
        {...aria}
      >
        <span className="dd-value">{shown ? shown.label : ''}</span>
        <svg className="dd-arrow" viewBox="0 0 10 6" width="10" height="6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {name ? <input type="hidden" name={name} value={current} disabled={disabled} /> : null}
      {open
        ? createPortal(
            <div
              ref={pop}
              id={listId}
              role="listbox"
              className={'dd-pop' + (pos?.up ? ' is-up' : '')}
              aria-label={aria['aria-label']}
              style={pos ? { left: pos.left, top: pos.top, minWidth: pos.minWidth, width: 'max-content', maxWidth: pos.width > pos.minWidth ? pos.width : undefined, maxHeight: pos.maxHeight } : { left: -9999, top: -9999, visibility: 'hidden' }}
              onMouseDown={(event) => event.preventDefault()}
            >
              {options.map((option, index) => {
                const head = option.group && option.group !== options[index - 1]?.group ? <div className="dd-group" role="presentation">{option.group}</div> : null
                return (
                  <Fragment key={index}>
                    {head}
                    <div
                      id={`${uid}-o${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={index === selected}
                      aria-disabled={option.disabled || undefined}
                      className={'dd-opt' + (index === active ? ' is-active' : '') + (index === selected ? ' is-selected' : '') + (option.disabled ? ' is-off' : '')}
                      onPointerEnter={() => !option.disabled && setActive(index)}
                      onClick={() => choose(index)}
                    >
                      <span className="dd-opt-text">{option.label}</span>
                      {index === selected ? (
                        <svg className="dd-check" viewBox="0 0 12 10" width="12" height="10" aria-hidden="true">
                          <path d="M1 5l3.5 3.5L11 1" fill="none" stroke="currentColor" strokeWidth="1.8" />
                        </svg>
                      ) : null}
                    </div>
                  </Fragment>
                )
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

export default Select
