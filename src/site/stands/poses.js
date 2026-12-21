// Angles match maybeland-server armor_stand_rules::preset_pose.
// Commands are the ones the game already accepts while the player looks at a stand.

const angles = (pitch = 0, yaw = 0, roll = 0) => ({ pitch, yaw, roll })

export function emptyPose() {
  return {
    head: angles(),
    body: angles(),
    rightArm: angles(),
    leftArm: angles(),
    rightLeg: angles(),
    leftLeg: angles(),
  }
}

function pose(partial) {
  return { ...emptyPose(), ...partial }
}

export const PRESETS = [
  { id: 'reset', label: 'Сброс', command: '/armorstand reset', pose: emptyPose() },
  {
    id: 'wave',
    label: 'Приветствие',
    command: '/armorstand preset wave',
    pose: pose({ head: angles(-10, 0, 0), rightArm: angles(-160, 0, 10) }),
  },
  {
    id: 'point',
    label: 'Указываю',
    command: '/armorstand preset point',
    pose: pose({ head: angles(0, -15, 0), rightArm: angles(-90, 0, 0) }),
  },
  {
    id: 'block',
    label: 'Блок',
    command: '/armorstand preset block',
    pose: pose({ rightArm: angles(-80, 20, 0), leftArm: angles(-80, -20, 0) }),
  },
  {
    id: 'sit',
    label: 'Сидит',
    command: '/armorstand preset sit',
    pose: pose({
      body: angles(10, 0, 0),
      rightArm: angles(-20, 0, 10),
      leftArm: angles(-20, 0, -10),
      rightLeg: angles(-90, 12, 0),
      leftLeg: angles(-90, -12, 0),
    }),
  },
  {
    id: 'hands',
    label: 'Руки вверх',
    command: '/armorstand preset up',
    pose: pose({ rightArm: angles(-180, 0, 10), leftArm: angles(-180, 0, -10) }),
  },
  {
    id: 'dance',
    label: 'Танец',
    command: '/armorstand preset dance',
    pose: pose({
      head: angles(0, 20, 0),
      body: angles(0, 15, 0),
      rightArm: angles(-140, 0, 30),
      leftArm: angles(-40, 0, -30),
      rightLeg: angles(-30, 0, 0),
      leftLeg: angles(30, 0, 0),
    }),
  },
  {
    id: 'relaxed',
    label: 'Расслабленная',
    command: '/armorstand preset relaxed',
    pose: pose({
      head: angles(15, 10, 0),
      rightArm: angles(-30, 0, 15),
      leftArm: angles(-20, 0, -15),
      rightLeg: angles(5, 0, 2),
      leftLeg: angles(-5, 0, -2),
    }),
  },
]

export const PARTS = [
  ['head', 'Голова'],
  ['body', 'Тело'],
  ['rightArm', 'Правая рука'],
  ['leftArm', 'Левая рука'],
  ['rightLeg', 'Правая нога'],
  ['leftLeg', 'Левая нога'],
]

function sameAngle(a, b) {
  return a.pitch === b.pitch && a.yaw === b.yaw && a.roll === b.roll
}

export function matchingPreset(pose) {
  return PRESETS.find((preset) => PARTS.every(([key]) => sameAngle(pose[key], preset.pose[key]))) || null
}

function num(value) {
  const n = Number(value) || 0
  return Math.round(n * 1000) / 1000
}

/** Command the game applies as-is: every slider and every flag, not a preset name. */
export function applyCommand(pose, flags) {
  const triple = (part) => `${num(part.pitch)},${num(part.yaw)},${num(part.roll)}`
  const bit = (value) => (value ? 1 : 0)
  return [
    '/armorstand apply',
    `h=${triple(pose.head)}`,
    `b=${triple(pose.body)}`,
    `ra=${triple(pose.rightArm)}`,
    `la=${triple(pose.leftArm)}`,
    `rl=${triple(pose.rightLeg)}`,
    `ll=${triple(pose.leftLeg)}`,
    `arms=${bit(flags.arms)}`,
    `plate=${bit(flags.plate)}`,
    `small=${bit(flags.small)}`,
    `invis=${bit(flags.invisible)}`,
  ].join(' ')
}

/** Vanilla `Pose` compound: each limb is `[pitch, yaw, roll]` in degrees. */
export function poseNbt(pose) {
  const list = (part) => `[${num(part.pitch)}f,${num(part.yaw)}f,${num(part.roll)}f]`
  return `Pose:{Head:${list(pose.head)},Body:${list(pose.body)},LeftArm:${list(pose.leftArm)},RightArm:${list(pose.rightArm)},LeftLeg:${list(pose.leftLeg)},RightLeg:${list(pose.rightLeg)}}`
}

export function cleanStandName(raw) {
  const name = String(raw || '')
    .trim()
    .replace(/[\u0000-\u001f<>]/g, '')
    .slice(0, 48)
  return name
}
