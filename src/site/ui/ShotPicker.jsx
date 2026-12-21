/** Выбор снимков в том же виде, что в оформлении профиля. */
export function ShotPicker({ shots, selected, max = 6, onChange }) {
  return (
    <div className="prof-shots">
      {shots.map((shot) => {
        const on = selected.includes(shot.id)
        return (
          <button
            key={shot.id}
            type="button"
            className="prof-shot"
            aria-pressed={on}
            disabled={!on && selected.length >= max}
            onClick={() => onChange(on ? selected.filter((id) => id !== shot.id) : [...selected, shot.id])}
            title={shot.title}
          >
            <img src={shot.imageUrl} alt={shot.title || ''} loading="lazy" />
            {on ? <b className="num">{selected.indexOf(shot.id) + 1}</b> : null}
          </button>
        )
      })}
    </div>
  )
}
