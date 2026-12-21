// Upload with progress. fetch cannot report upload progress, XMLHttpRequest can.

export class UploadError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.status = status
  }
}

export function explainUpload(status, serverMessage, limitBytes) {
  const mb = limitBytes ? `${Math.round(limitBytes / 1024 / 1024).toLocaleString('ru-RU')} МБ` : ''
  if (status === 0) return 'Связь оборвалась, файл не дошёл. Проверьте интернет и повторите.'
  if (status === 401) return 'Сессия закончилась. Войдите заново и повторите.'
  if (status === 403) return 'Нет прав на загрузку.'
  if (status === 413) return serverMessage || `Файл слишком большой${mb ? ` (потолок ${mb})` : ''}.`
  if (status === 408 || status === 504) return 'Сервер не дождался окончания загрузки. Повторите.'
  if (status === 502 || status === 503) return 'Сайт сейчас перезапускается. Повторите через минуту.'
  return serverMessage || `Не получилось загрузить (ошибка ${status}).`
}

/* POST multipart: one file per request. onProgress({ loaded, total }). */
export function uploadFile(path, file, { onProgress, signal, field = 'files', limitBytes } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const form = new FormData()
    form.append(field, file, file.name)
    xhr.open('POST', `/api${path}`)
    xhr.withCredentials = true
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.({ loaded: event.loaded, total: event.total })
    }
    xhr.onerror = () => reject(new UploadError(explainUpload(0), 0))
    xhr.ontimeout = () => reject(new UploadError(explainUpload(504), 504))
    xhr.onabort = () => reject(new UploadError('Загрузка отменена.', -1))
    xhr.onload = () => {
      let data = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        data = null
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else reject(new UploadError(explainUpload(xhr.status, data?.error, limitBytes), xhr.status))
    }
    if (signal) {
      if (signal.aborted) {
        reject(new UploadError('Загрузка отменена.', -1))
        return
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(form)
  })
}
