import os from 'node:os'
import type { ConsoleLine, LauncherState } from '../shared/types'

/**
 * Redacts tokens, cookies, and auth secrets before copying logs or diagnostics.
 */
export function redactSensitive(text: string): string {
  if (!text) return ''
  return text
    .replace(/(Authorization\s*[:=]\s*Bearer\s+)[^\s'",;]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/g, '$1[REDACTED]')
    .replace(/(--accessToken\s+)[^\s]+/gi, '$1[REDACTED]')
    .replace(/("(?:accessToken|refreshToken|siteToken|token|password|cookie)"\s*:\s*")[^"]+(")/gi, '$1[REDACTED]$2')
    .replace(/(ml_session=)[^;\s]+/gi, '$1[REDACTED]')
}

/**
 * Maps raw technical errors from Node/fetch/XMCL/OS into clear, actionable Russian messages.
 */
export function humanizeLauncherError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Неизвестная ошибка')
  const msg = redactSensitive(raw).trim()
  const lower = msg.toLowerCase()

  // Already a clean Russian error from our own code
  if (/[а-яё]{4,}/i.test(msg) && !/fetch failed|enotfound|etimedout|econnrefused|ebusy|enospc|eperm|eacces/i.test(lower)) {
    return msg
  }

  if (lower.includes('enotfound') || lower.includes('eai_again') || lower.includes('networkerror') || lower.includes('fetch failed')) {
    return 'Нет соединения с сервером. Проверьте интернет или VPN и повторите попытку.'
  }
  if (lower.includes('etimedout') || lower.includes('aborted') || lower.includes('timeout')) {
    return 'Превышено время ожидания ответа сервера. Проверьте сеть и попробуйте снова.'
  }
  if (lower.includes('econnrefused') || lower.includes('econnreset') || lower.includes('socket hang up')) {
    return 'Соединение прервано сервером. Повторите попытку через пару секунд.'
  }
  if (lower.includes('enospc') || lower.includes('no space left')) {
    return 'Недостаточно свободного места на диске для загрузки файлов игры.'
  }
  if (lower.includes('ebusy') || lower.includes('etxtbsy') || lower.includes('resource busy')) {
    return 'Файл занят другим процессом. Закройте запущенный Minecraft и попробуйте снова.'
  }
  if (lower.includes('eperm') || lower.includes('eacces') || lower.includes('permission denied')) {
    return 'Нет прав на запись в папку игры. Проверьте права доступа или антивирус.'
  }
  if (lower.includes('sha-256') || lower.includes('sha256') || lower.includes('checksum') || lower.includes('unexpected end of') || lower.includes('invalid zip') || lower.includes('corrupt')) {
    return 'Файл сборки повреждён при загрузке. Повторите установку — повреждённый архив удалён.'
  }
  if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('invalid_grant') || lower.includes('expired')) {
    return 'Сессия авторизации истекла. Войдите в аккаунт повторно.'
  }
  if (lower.includes('403') || lower.includes('forbidden')) {
    return 'Доступ отклонён сервером (HTTP 403). Проверьте авторизацию.'
  }
  if (lower.includes('502') || lower.includes('503') || lower.includes('504')) {
    return 'Сервер временно недоступен. Попробуйте снова через минуту.'
  }
  if (lower.includes('spawn') && lower.includes('enoent')) {
    return 'Не найден исполняемый файл Java. Нажмите «Найти» в разделе Настройки → Java или очистите путь для автоустановки.'
  }

  return msg || 'Произошла неизвестная ошибка. Скопируйте диагностику в разделе «Консоль».'
}

/**
 * Inspects recent Minecraft log lines to produce a concise Russian crash hint.
 */
export function diagnoseCrash(exitCode: number | null, tailLines: string[]): string {
  const joined = tailLines.join('\n')
  if (/OutOfMemoryError|Java heap space/i.test(joined)) {
    return 'Не хватило оперативной памяти (OutOfMemoryError). Увеличьте лимит ОЗУ в Настройках.'
  }
  if (/UnsupportedClassVersionError|has been compiled by a more recent version/i.test(joined)) {
    return 'Неподходящая версия Java. Удалите свой путь к Java в Настройках, чтобы лаунчер использовал нужную версию.'
  }
  if (/ModResolutionException|Incompatible mods found|requires version/i.test(joined)) {
    return 'Конфликт модов в сборке. Переустановите сборку или отключите лишние моды в разделе «Сборки».'
  }
  if (/GLFW error|Pixel format not accelerated|WGL:|OpenGL/i.test(joined)) {
    return 'Ошибка графического драйвера (OpenGL/GLFW). Обновите драйвер видеокарты.'
  }
  if (/Address already in use|BindException/i.test(joined)) {
    return 'Сетевой порт занят другим процессом.'
  }
  return 'Игра завершилась с ошибкой (код ' + String(exitCode ?? 'неизвестно') + '). Откройте консоль или скопируйте диагностику.'
}

export function buildDiagnosticReport(params: {
  appVersion: string
  state: LauncherState
  logs: ConsoleLine[]
}): string {
  const { appVersion, state, logs } = params
  const { settings, detectedJava, manifest, installed, status, lastCrash } = state
  const selectedInst = installed[settings.selectedPackId]
  const header = [
    '=== MaybeLand Launcher Diagnostics ===',
    'Date: ' + new Date().toISOString(),
    'Launcher: v' + appVersion,
    'OS: ' + os.platform() + ' ' + os.release() + ' (' + os.arch() + ')',
    'System RAM: ' + state.systemMemoryMb + ' MB',
    'Allocated RAM: ' + settings.minMemoryMb + '-' + settings.maxMemoryMb + ' MB',
    'Auth Mode: ' + settings.authMode + (state.siteUser ? ' (site: ' + state.siteUser.nickname + ')' : ' (site: guest)'),
    'Server: ' + (status.serverAddress || 'maybe-land.ru') + ' (' + (status.online ? 'online, ' + status.onlineCount + ' players' : 'offline') + ')',
    'MC Version: ' + (manifest?.mcVersion || '26.4'),
    'Selected Pack: ' + settings.selectedPackId + (selectedInst ? ' [installed, ' + selectedInst.loader + ', sha=' + (selectedInst.sha256?.slice(0, 8) || 'none') + ']' : ' [not installed]'),
    'Java: ' + (detectedJava ? 'v' + detectedJava.version + ' (major ' + detectedJava.major + ') @ ' + detectedJava.path : 'not detected') + (settings.javaPath ? ' [custom: ' + settings.javaPath + ']' : ''),
    'JVM Args: ' + (settings.jvmArgs || '(default)'),
    'Resolution: ' + (settings.fullscreen ? 'fullscreen' : settings.width + 'x' + settings.height),
    ...(lastCrash ? ['Last Crash: code=' + String(lastCrash.exitCode) + ' | ' + lastCrash.summary] : []),
    '',
    '=== Console Log (last ' + Math.min(logs.length, 150) + ' lines) ===',
  ]
  const tail = logs.slice(-150).map((l) => {
    const t = new Date(l.ts).toISOString().slice(11, 23)
    return '[' + t + ' ' + l.stream.toUpperCase() + '] ' + redactSensitive(l.text)
  })
  return header.concat(tail.length ? tail : ['(консоль пуста)']).join('\n')
}
