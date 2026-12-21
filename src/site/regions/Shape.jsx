/** Flat preview of a claim. Coordinates are block columns, y grows south so it matches the map. */
export function RegionShape({ shape, color = '#15994a', className = 'region-shape' }) {
  if (!shape?.length) return null
  const xs = shape.map((point) => point.x)
  const zs = shape.map((point) => point.z)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minZ = Math.min(...zs)
  const maxZ = Math.max(...zs)
  const span = Math.max(maxX - minX, maxZ - minZ, 1)
  const pad = span * 0.08
  const points = shape.map((point) => `${point.x},${point.z}`).join(' ')
  return (
    <svg className={className} viewBox={`${minX - pad} ${minZ - pad} ${span + pad * 2} ${span + pad * 2}`} role="img" aria-label="Контур региона">
      <polygon points={points} fill={color} fillOpacity="0.28" stroke={color} strokeWidth={span / 48} />
    </svg>
  )
}
