/** Текст, почему действие сейчас недоступно (мут, мут голоса или забранное право), или null. */
export function restrictionText(user, ability) {
  return user?.restrictions?.find((r) => r.ability === ability)?.text || null
}

export const hasRestriction = (user, ability) => Boolean(restrictionText(user, ability))
