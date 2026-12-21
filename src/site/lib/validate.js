export const isNickname = (value) => /^[A-Za-z0-9_]{3,16}$/.test(value || '')
