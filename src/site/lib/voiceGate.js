// Решение «говорю или нет» для голоса из браузера: чистая логика, без браузерных API.
// Кадр — 20 мс. Активация голосом: порог в дБ (вручную или по уровню шума) и хвост после речи;
// Push-to-talk: клавиша и задержка отпускания.

export const FRAME_MS = 20
export const HANGOVER_FRAMES = 15 // ~300 мс хвоста после речи
export const SILENCE_DB = -100

export const dbOf = (rms) => (rms > 1e-5 ? 20 * Math.log10(rms) : SILENCE_DB)

export function createGate() {
  return { floor: -60, hang: 0, release: 0, open: false }
}

/**
 * Один кадр. prefs — настройки голоса, rms — громкость кадра (0..1), pttDown — зажата ли клавиша.
 * Возвращает { open, db, threshold }.
 */
export function gateStep(gate, prefs, rms, pttDown) {
  const db = dbOf(rms)
  let threshold = prefs.threshold
  if (prefs.mode === 'ptt') {
    if (pttDown) gate.release = Math.ceil(prefs.pttRelease / FRAME_MS) + 1
    else if (gate.release > 0) gate.release -= 1
    gate.open = pttDown || gate.release > 0
    gate.hang = 0
    return { open: gate.open, db, threshold }
  }
  if (prefs.auto) {
    // Уровень шума: быстро вниз, медленно вверх, и только пока говорящего нет.
    if (db < gate.floor) gate.floor += (db - gate.floor) * 0.2
    else if (!gate.open) gate.floor += 0.03
    gate.floor = Math.min(-30, Math.max(-85, gate.floor))
    threshold = Math.round(Math.min(-25, Math.max(-60, gate.floor + 12)))
  }
  if (db > threshold) gate.hang = HANGOVER_FRAMES
  else if (gate.hang > 0) gate.hang -= 1
  gate.open = gate.hang > 0
  return { open: gate.open, db, threshold }
}
