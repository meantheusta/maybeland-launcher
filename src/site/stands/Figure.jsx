import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// Cuboids and pivots are ArmorStandModel.createBodyLayer from vanilla 26.3.
// Model space has Y growing downward; the root applies the client's scale(-1,-1,1) and the 1.501 lift.
const TEX = 64

const POSED = [
  { name: 'head', pivot: [0, 1, 0], boxes: [[0, 0, -1, -7, -1, 2, 7, 2]] },
  { name: 'rightArm', pivot: [-5, 2, 0], boxes: [[24, 0, -2, -2, -1, 2, 12, 2]] },
  { name: 'leftArm', pivot: [5, 2, 0], boxes: [[32, 16, 0, -2, -1, 2, 12, 2, true]] },
  { name: 'rightLeg', pivot: [-1.9, 12, 0], boxes: [[8, 0, -1, 0, -1, 2, 11, 2]] },
  { name: 'leftLeg', pivot: [1.9, 12, 0], boxes: [[40, 16, -1, 0, -1, 2, 11, 2, true]] },
]

const BODY = [
  [0, 26, -6, 0, -1.5, 12, 3, 3],
  [16, 0, -3, 3, -1, 2, 7, 2],
  [48, 16, 1, 3, -1, 2, 7, 2],
  [0, 48, -4, 10, -1, 8, 2, 2],
]

function cuboidGeometry(u, v, x, y, z, w, h, d, mirror = false) {
  let x0 = x
  let x1 = x + w
  if (mirror) [x0, x1] = [x1, x0]
  const y0 = y
  const y1 = y + h
  const z0 = z
  const z1 = z + d
  const ud = u + d
  const udw = ud + w
  const udww = udw + w
  const udwd = udw + d
  const udwdw = udwd + w
  const vd = v + d
  const vdh = vd + h
  const faces = [
    { verts: [[x1, y0, z1], [x0, y0, z1], [x0, y0, z0], [x1, y0, z0]], uv: [ud, v, udw, vd], n: [0, -1, 0] },
    { verts: [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], uv: [udw, vd, udww, v], n: [0, 1, 0] },
    { verts: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], uv: [u, vd, ud, vdh], n: [-1, 0, 0] },
    { verts: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], uv: [ud, vd, udw, vdh], n: [0, 0, -1] },
    { verts: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], uv: [udw, vd, udwd, vdh], n: [1, 0, 0] },
    { verts: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], uv: [udwd, vd, udwdw, vdh], n: [0, 0, 1] },
  ]
  const positions = []
  const uvs = []
  const normals = []
  for (const face of faces) {
    const [ua, va, ub, vb] = face.uv
    let corners = [
      { p: face.verts[0], uv: [ub / TEX, va / TEX] },
      { p: face.verts[1], uv: [ua / TEX, va / TEX] },
      { p: face.verts[2], uv: [ua / TEX, vb / TEX] },
      { p: face.verts[3], uv: [ub / TEX, vb / TEX] },
    ]
    if (mirror) corners = [corners[3], corners[2], corners[1], corners[0]]
    for (const index of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[index].p)
      uvs.push(...corners[index].uv)
      normals.push(...face.n)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

function woodMaterial(texture) {
  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.flipY = false
  texture.needsUpdate = true
  return material
}

function buildStand(texture) {
  const root = new THREE.Group()
  root.scale.set(-1 / 16, -1 / 16, 1 / 16)
  root.position.y = 1.501
  const material = woodMaterial(texture)
  const add = (parent, spec) => {
    const [u, v, x, y, z, w, h, d, mirror] = spec
    parent.add(new THREE.Mesh(cuboidGeometry(u, v, x, y, z, w, h, d, Boolean(mirror)), material))
  }
  for (const part of POSED) {
    const pivot = new THREE.Group()
    pivot.name = part.name
    pivot.position.set(...part.pivot)
    pivot.rotation.order = 'XYZ'
    for (const box of part.boxes) add(pivot, box)
    root.add(pivot)
  }
  const body = new THREE.Group()
  body.name = 'body'
  body.rotation.order = 'XYZ'
  for (const box of BODY) add(body, box)
  root.add(body)
  const plate = new THREE.Group()
  plate.name = 'plate'
  plate.position.set(0, 12, 0)
  add(plate, [0, 32, -6, 11, -6, 12, 1, 12])
  root.add(plate)
  root.userData.material = material
  return root
}

export const StandView = forwardRef(function StandView({ pose, arms, plate, small, invisible }, ref) {
  const host = useRef(null)
  const controls = useRef(null)
  const latest = useRef({})
  latest.current = { pose, arms, plate, small, invisible }

  useImperativeHandle(ref, () => ({
    reset() {
      const orbit = controls.current
      if (!orbit) return
      orbit.object.position.set(2.15, 1.45, -3.35)
      orbit.target.set(0, 0.95, 0)
      orbit.update()
    },
  }))

  useEffect(() => {
    const el = host.current
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xfff6ea, 0x3a3228, 1.35))
    const sun = new THREE.DirectionalLight(0xffffff, 0.85)
    sun.position.set(-2, 5, -3)
    scene.add(sun)
    const ground = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshLambertMaterial({ color: 0x3a342c }))
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)
    const texture = new THREE.TextureLoader().load('/mc/entity/armorstand/wood.png')
    const stand = buildStand(texture)
    const holder = new THREE.Group()
    holder.add(stand)
    scene.add(holder)
    const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 40)
    camera.position.set(2.15, 1.45, -3.35)
    const orbit = new OrbitControls(camera, renderer.domElement)
    orbit.target.set(0, 0.95, 0)
    orbit.enableDamping = true
    orbit.update()
    controls.current = orbit
    const resize = () => {
      const width = el.clientWidth || 1
      const height = el.clientHeight || 1
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    let frame = 0
    const loop = () => {
      const state = latest.current
      holder.scale.setScalar(state.small ? 0.5 : 1)
      for (const child of stand.children) {
        if (child.name === 'plate') {
          child.visible = state.plate
          continue
        }
        if (child.name === 'rightArm' || child.name === 'leftArm') child.visible = state.arms
        const angles = state.pose?.[child.name]
        if (!angles) continue
        child.rotation.set(
          THREE.MathUtils.degToRad(angles.pitch || 0),
          THREE.MathUtils.degToRad(angles.yaw || 0),
          THREE.MathUtils.degToRad(angles.roll || 0),
        )
      }
      stand.userData.material.opacity = state.invisible ? 0.28 : 1
      stand.userData.material.transparent = Boolean(state.invisible)
      orbit.update()
      renderer.render(scene, camera)
      frame = requestAnimationFrame(loop)
    }
    loop()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      orbit.dispose()
      renderer.dispose()
      stand.traverse((node) => node.geometry?.dispose())
      stand.userData.material.dispose()
      texture.dispose()
      ground.geometry.dispose()
      ground.material.dispose()
      renderer.domElement.remove()
      controls.current = null
    }
  }, [])

  return <div className="stand-view" ref={host} />
})
