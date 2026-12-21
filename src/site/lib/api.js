import { deviceHeaders } from './device.js'
// Same-origin JSON client: the API lives on the same port as the page.
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data || null
  }
}

async function request(method, path, body) {
  // no-store: не брать прошлый ответ из кэша браузера (теги, роли, кланы меняются без перезагрузки).
  const init = { method, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json', ...deviceHeaders() } }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch(`/api${path}`, init)
  } catch (error) {
    // Запрос оборвался до ответа (например, мёртвое keep-alive/HTTP2-соединение). Для безопасности
    // аккаунта один раз повторяем: повтор безвреден, а если первый запрос всё же дошёл, страница
    // сверяет результат с сервером. Отмену (AbortError) не повторяем.
    const retryable = path.startsWith('/security') || path.startsWith('/passkeys/') || path === '/session/2fa'
    if (!retryable || error?.name === 'AbortError') throw new ApiError('Нет связи с сайтом. Проверьте интернет.', 0)
    await new Promise((resolve) => setTimeout(resolve, 400))
    try {
      response = await fetch(`/api${path}`, init)
    } catch {
      throw new ApiError('Нет связи с сайтом. Проверьте интернет.', 0)
    }
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(data?.error || `Ошибка ${response.status}`, response.status, data)
  return data
}

const enc = encodeURIComponent

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  patch: (path, body = {}) => request('PATCH', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  del: (path, body) => request('DELETE', path, body),
  upload(files,project=false) {
    const form = new FormData()
    for (const file of files) form.append('files', file)
    return request('POST', project?'/project-file':'/uploads', form)
  },
  enc,
}
