/** BlueMap deep link. `y` falls back to 80 when only X and Z are known. */
export function mapLink(mapPublicUrl, point) {
  if (!point || point.x === null || point.x === undefined || point.z === null || point.z === undefined) return ''
  const base = String(mapPublicUrl || 'https://map.maybe-land.ru').replace(/\/+$/, '')
  const y = point.y === null || point.y === undefined ? 80 : point.y
  const world = point.world || 'world'
  return `${base}/#${world}:${point.x}:${y}:${point.z}:80:0:0:0:0:perspective`
}
