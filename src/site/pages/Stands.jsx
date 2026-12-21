import { useRef, useState } from 'react'
import { useTitle, useToast } from '../lib/state'
import { StandView } from '../stands/Figure.jsx'
import { PARTS, PRESETS, applyCommand, cleanStandName, emptyPose, matchingPreset, poseNbt } from '../stands/poses.js'
import { Checkbox, Range, Segmented } from '../ui/controls'
import { Command, Icon, Steps } from '../ui/kit'
import './Tools.css'
import { Select } from '../ui/Select.jsx'

const PRESET_ITEMS = PRESETS.filter((item) => item.id !== 'reset').map((item) => [item.id, item.label])
const PART_LABEL = Object.fromEntries(PARTS)
const AXES = [
  ['pitch', 'Наклон'],
  ['yaw', 'Поворот'],
  ['roll', 'Крен'],
]

/* ===========================================================================
   Стойки: сцена, готовые позы, ползунки, команды
   ========================================================================= */

export function StandsPage() {
  useTitle('Стойки')
  const toast = useToast()
  const [pose, setPose] = useState(emptyPose)
  const [arms, setArms] = useState(true)
  const [plate, setPlate] = useState(true)
  const [small, setSmall] = useState(false)
  const [invisible, setInvisible] = useState(false)
  const [name, setName] = useState('')
  const [part, setPart] = useState('rightArm')
  const [locked, setLocked] = useState(false)
  const view = useRef(null)

  const cleaned = cleanStandName(name)
  const command = applyCommand(pose, { arms, plate, small, invisible })
  const nbt = poseNbt(pose)
  const preset = matchingPreset(pose)
  const presetLabel = preset && preset.id !== 'reset' ? preset.label : 'своя поза'
  const lockCommand = locked ? '/armorstand lock' : '/armorstand unlock'

  const copy = async (text, done = 'Команда скопирована. В игре смотрите на стойку.') => {
    try {
      await navigator.clipboard.writeText(text)
      toast.ok(done)
    } catch {
      toast.error('Не удалось скопировать — выделите команду вручную')
    }
  }

  const setAngle = (axis, value) => {
    const next = Number(value)
    setPose((current) => ({ ...current, [part]: { ...current[part], [axis]: Number.isFinite(next) ? next : 0 } }))
  }

  const takePreset = (id) => {
    const found = PRESETS.find((item) => item.id === id)
    if (found) setPose(structuredClone(found.pose))
  }

  const flags = [
    arms ? 'руки' : 'без рук',
    plate ? 'плита' : 'без плиты',
    small ? 'маленькая' : 'обычная',
    invisible ? 'невидимая' : 'видимая',
  ]

  return (
    <div className="stack">

      <div className="cols" style={{ alignItems: 'start' }}>
        {/* Сцена первой: на телефоне панель уходит под неё */}
        <section className="c5 panel flush stack scene-pin" style={{ gap: 0 }}>
          <h2 className="title">
            Стойка
            <span className="aside">{presetLabel}</span>
          </h2>
          <div className="body stack" style={{ gap: 8 }}>
            <div className="orbit stands-stage">
              <StandView ref={view} pose={pose} arms={arms} plate={plate} small={small} invisible={invisible} />
              <button
                type="button"
                className="btn quiet sm stage-reset"
                aria-label="Сбросить камеру"
                onClick={() => view.current?.reset()}
              >
                Сброс
              </button>
              <p className="orbit-caption">{flags.join(' · ')}</p>
            </div>
            
          </div>
        </section>

        <div className="c7 stack">
          <section className="panel stack">
            <h2 className="title">Поза</h2>

            <div className="stands-presets" role="group" aria-label="Готовые позы">
              {PRESET_ITEMS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="stands-preset"
                  aria-pressed={preset?.id === id}
                  onClick={() => takePreset(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="field">
              <span className="label">Часть для ползунков</span>
              <Select className="select" value={part} onChange={(event) => setPart(event.target.value)}>
                {PARTS.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>

            <div className="stack" style={{ gap: 8 }}>
              {AXES.map(([axis, label]) => (
                <Range
                  key={axis}
                  label={`${label} · ${PART_LABEL[part]}`}
                  min={-180}
                  max={180}
                  step={5}
                  value={pose[part][axis]}
                  reset={0}
                  unit="°"
                  onChange={(value) => setAngle(axis, value)}
                />
              ))}
            </div>

            <div className="row between" style={{ gap: 8 }}>
              <button type="button" className="btn quiet sm" onClick={() => setPose(emptyPose())}>
                Сбросить позу
              </button>
              <span className="mono faint" style={{ fontSize: '0.72rem' }}>
                {preset && preset.id !== 'reset' ? preset.command : 'своя поза'}
              </span>
            </div>

            <div className="stack" style={{ gap: 6 }}>
              <Checkbox checked={arms} onChange={setArms} label="Руки видны" />
              <Checkbox checked={plate} onChange={setPlate} label="Каменная плита" />
              <Checkbox checked={small} onChange={setSmall} label="Маленькая" />
              <Checkbox checked={invisible} onChange={setInvisible} label="Невидима, поза остаётся" />
            </div>
          </section>

          <section className="panel stack">
            <h2 className="title">Команды</h2>

            <Steps
              items={[
                { title: 'Соберите позу', text: 'Пресет или ползунки — сцена показывает результат.' },
                { title: 'Скопируйте команду', text: 'В ней уже все углы, части тела и галочки.' },
                { title: 'В игре посмотрите на стойку', text: 'Вставьте команду в чат и нажмите Enter.' },
              ]}
            />

            <button
              type="button"
              className="btn go wide"
              onClick={() => copy(command, 'Команда позы скопирована. В игре смотрите на стойку.')}
            >
              Скопировать команду позы <Icon name="copy" size={14} />
            </button>

            <Command hint="Та же команда, что выше — можно выделить и скопировать вручную.">{command}</Command>

            <Command label="Скопировать NBT" hint="Голый NBT позы: для /data merge или своих команд.">
              {nbt}
            </Command>

            
          </section>

          <section className="panel stack">
            <h2 className="title">Имя и замок</h2>

            <label className="field">
              <span className="label">Имя над стойкой</span>
              <input
                className="input"
                maxLength={48}
                value={name}
                placeholder="Хранитель"
                onChange={(event) => setName(event.target.value)}
              />
              
            </label>

            <Command label="Скопировать имя" hint={cleaned ? undefined : 'Введите имя, чтобы скопировать команду.'}>
              {cleaned ? `/armorstand name ${cleaned}` : '/armorstand name …'}
            </Command>

            <Command label="Скопировать очистку">/armorstand name clear</Command>

            <div className="field">
              <span className="label">Замок</span>
              <Segmented
                label="Замок стойки"
                value={locked ? 'lock' : 'unlock'}
                onChange={(value) => setLocked(value === 'lock')}
                items={[
                  ['lock', 'Запереть'],
                  ['unlock', 'Отпереть'],
                ]}
              />
              
            </div>

            <Command label="Скопировать команду замка">{lockCommand}</Command>
          </section>
        </div>
      </div>
    </div>
  )
}
