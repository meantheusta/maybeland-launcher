/* Движение сайта: только transform и opacity, один раз при появлении.
   prefers-reduced-motion выключает сдвиги — MotionConfig reducedMotion="user" в Shell. */
import { animate, motion, useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'

export const EASE_OUT = [0.22, 1, 0.36, 1]

const reveal = {
  hidden: { opacity: 0, y: 14 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.42, ease: EASE_OUT } },
}

/* Блок проявляется, когда доходит до экрана. */
export function Reveal({ as = 'div', children, delay = 0, className, style, ...rest }) {
  const Tag = motion[as] || motion.div
  return (
    <Tag
      className={className}
      style={style}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount: 0.15 }}
      variants={reveal}
      transition={{ delay }}
      {...rest}
    >
      {children}
    </Tag>
  )
}

/* Список с поочерёдным появлением детей (<Item>). Состояние «показан» держится в animate, а не в whileInView,
   поэтому дети, добавленные после появления списка (новый игрок, новая плашка), тоже проявляются. */
export function Stagger({ as = 'div', children, className, style, gap = 0.05, ...rest }) {
  const Tag = motion[as] || motion.div
  const ref = useRef(null)
  const seen = useInView(ref, { once: true, amount: 0.1 })
  return (
    <Tag
      ref={ref}
      className={className}
      style={style}
      initial="hidden"
      animate={seen ? 'shown' : 'hidden'}
      variants={{ hidden: {}, shown: { transition: { staggerChildren: gap } } }}
      {...rest}
    >
      {children}
    </Tag>
  )
}

export function Item({ as = 'div', children, ...rest }) {
  const Tag = motion[as] || motion.div
  return (
    <Tag variants={reveal} {...rest}>
      {children}
    </Tag>
  )
}

/* Число докручивается от нуля, когда видно. Пишем прямо в textContent — без ререндеров. */
const intFormat = (n) => Math.round(n).toLocaleString('ru-RU')

export function Counter({ value, format = intFormat, duration = 0.9 }) {
  const ref = useRef(null)
  const fmt = useRef(format)
  fmt.current = format
  const seen = useInView(ref, { once: true })
  const reduce = useReducedMotion()
  const from = useRef(0)

  useEffect(() => {
    const node = ref.current
    if (!node || value == null || Number.isNaN(Number(value))) return undefined
    if (!seen || reduce) {
      node.textContent = fmt.current(seen || reduce ? value : from.current)
      if (seen || reduce) from.current = value
      return undefined
    }
    const controls = animate(from.current, Number(value), {
      duration,
      ease: EASE_OUT,
      onUpdate: (n) => {
        node.textContent = fmt.current(n)
      },
    })
    from.current = Number(value)
    return () => controls.stop()
  }, [value, seen, reduce, duration])

  return (
    <span ref={ref} className="num counter">
      {format(0)}
    </span>
  )
}

/* Нажимаемый блок: лёгкий подъём при наведении и прижим при нажатии. */
export const press = {
  whileHover: { y: -2 },
  whileTap: { y: 1, scale: 0.985 },
  transition: { type: 'spring', stiffness: 520, damping: 32, mass: 0.6 },
}

export { motion }
