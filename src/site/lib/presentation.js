// Field labels and the checks the editor runs before it asks the server to save.
// The server repeats them; this only keeps the form from sending something it will reject.

export const AUTH_FIELDS = [
  ['registrationRequired', 'Нужна регистрация'],
  ['loginRequired', 'Нужен вход'],
  ['autoLoginSuccess', 'Автовход удался'],
  ['alreadyAuthenticated', 'Уже в игре'],
  ['alreadyRegistered', 'Уже зарегистрирован'],
  ['notRegistered', 'Ещё не зарегистрирован'],
  ['registerUsage', 'Как писать /register'],
  ['loginUsage', 'Как писать /login'],
  ['passwordTooShort', 'Короткий пароль'],
  ['passwordsDoNotMatch', 'Пароли не совпали'],
  ['registerSuccess', 'Регистрация прошла'],
  ['loginSuccess', 'Вход прошёл'],
  ['wrongPassword', 'Неверный пароль'],
  ['commandBlocked', 'Команда закрыта до входа'],
  ['interactionBlocked', 'Действие закрыто до входа'],
  ['loginTemporarilyBlocked', 'Слишком много попыток'],
  ['consoleNotAllowed', 'Команда только для игрока'],
  ['notApproved', 'Заявка ещё не одобрена'],
  ['siteUnavailable', 'Сайт не ответил'],
  ['registrationWindow', 'Вход с IP регистрации'],
  ['kickTimeout', 'Время на вход истекло'],
]

export const END_FIELDS = [
  ['portalDenied', 'Портал закрыт'],
  ['opened', 'Энд открыли'],
  ['closed', 'Энд закрыли'],
  ['ejected', 'Игрока вынесло из Энда'],
  ['statusOpen', 'Статус: открыт'],
  ['statusClosed', 'Статус: закрыт'],
  ['alreadyOpen', 'Уже открыт'],
  ['alreadyClosed', 'Уже закрыт'],
  ['usage', 'Как писать /end'],
]

const HEX = /^#?[0-9a-fA-F]{6}$/

function textError(value, max, label) {
  if (typeof value !== 'string') return `${label}: ожидалась строка.`
  if ([...value].length > max) return `${label}: длиннее ${max} символов.`
  if ([...value].some((ch) => ch !== '\n' && ch !== '\t' && ch.charCodeAt(0) < 32)) return `${label}: в тексте есть управляющий символ.`
  return ''
}

function linesError(lines, max, label) {
  if (!Array.isArray(lines)) return `${label}: ожидался список строк.`
  if (lines.length > max) return `${label}: не больше ${max} строк.`
  for (let i = 0; i < lines.length; i += 1) {
    const error = textError(lines[i], 400, `${label}, строка ${i + 1}`)
    if (error) return error
  }
  return ''
}

export function validateSection(id, value) {
  if (!value || typeof value !== 'object') return `${id}: ожидался объект.`
  if (id === 'tab') {
    if (value.refreshTicks != null && (!Number.isInteger(value.refreshTicks) || value.refreshTicks < 5 || value.refreshTicks > 200)) {
      return 'Интервал обновления таба — от 5 до 200 тиков.'
    }
    return linesError(value.headerLines || [], 8, 'Шапка таба') || linesError(value.footerLines || [], 8, 'Подвал таба') || textError(value.playerLineFormat || '', 400, 'Строка игрока')
  }
  if (id === 'chat') {
    const fields = [
      ['globalPrefix', 500, 'Префикс глобального чата'],
      ['localPrefix', 500, 'Префикс локального чата'],
      ['webSuffix', 500, 'Пометка сообщений с сайта'],
      ['globalFormat', 500, 'Формат глобального чата'],
      ['localFormat', 500, 'Формат локального чата'],
      ['unauthenticatedMessage', 500, 'Сообщение до входа'],
      ['nicknameHover', 2000, 'Подсказка при наведении на ник'],
      ['profilePath', 200, 'Путь профиля'],
    ]
    for (const [key, max, label] of fields) {
      if (value[key] == null) continue
      const error = textError(value[key], max, label)
      if (error) return error
    }
    const url = value.profileBaseUrl || ''
    if (url && (!/^https?:\/\//.test(url) || url.includes(' '))) return 'Адрес сайта начинается с https:// или http:// и без пробелов. Пустая строка отключает клик по нику.'
    const path = value.profilePath || ''
    if (path && !path.startsWith('/') && !path.includes('%nickname%') && !path.includes('%player%')) return 'Путь профиля начинается с / или содержит %nickname%.'
    return ''
  }
  if (id === 'messages') {
    return (
      linesError(value.firstJoinWelcome || [], 8, 'Приветствие новичка') ||
      linesError(value.regularWelcome || [], 8, 'Приветствие') ||
      textError(value.joinMessage || '', 400, 'Сообщение о входе') ||
      textError(value.quitMessage || '', 400, 'Сообщение о выходе')
    )
  }
  if (id === 'dimensions') {
    if (value.defaultHexColor && !HEX.test(value.defaultHexColor)) return 'Цвет по умолчанию: цвет в виде #RRGGBB.'
    for (const [key, color] of Object.entries(value.dimensionColors || {})) {
      if (!HEX.test(color)) return `Цвет ${key}: цвет в виде #RRGGBB.`
    }
    return ''
  }
  if (id === 'authText') {
    const reminder = textError(value.actionBarReminder || '', 400, 'Надпись над хотбаром')
    if (reminder) return reminder
    for (const [key, label] of AUTH_FIELDS) {
      const error = textError(value.messages?.[key] || '', 400, label)
      if (error) return error
    }
    return ''
  }
  if (id === 'serverlist') {
    const icon = value.favicon || ''
    if (icon && !icon.startsWith('data:image/png;base64,')) return 'Иконка: нужен PNG.'
    if (icon.length > 200000) return 'Иконка: файл слишком большой.'
    if (value.maxPlayers != null && (!Number.isInteger(value.maxPlayers) || value.maxPlayers < 0)) return 'Слоты: целое число от 0.'
    return (
      textError(value.motd || '', 1000, 'MOTD') ||
      linesError(value.playerHover || [], 100, 'Список при наведении на онлайн') ||
      textError(value.versionText || '', 400, 'Текст вместо пинга')
    )
  }
  if (id === 'end') {
    for (const [key, label] of END_FIELDS) {
      const error = textError(value.messages?.[key] || '', 400, label)
      if (error) return error
    }
    return ''
  }
  return ''
}

export const SECTIONS = [
  { id: 'tab', label: 'Таб' },
  { id: 'chat', label: 'Чат' },
  { id: 'messages', label: 'Вход и выход' },
  { id: 'dimensions', label: 'Миры' },
  { id: 'authText', label: 'Авторизация' },
  { id: 'end', label: 'Энд' },
]
