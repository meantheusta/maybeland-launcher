import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { bakeBlock, blockTexture, displayMatrix, loadBlockPack } from './blocks.js'

// BDEngine "plane" heads are stretched to 19K+ along one axis: the editor hides the
// stretched head and shows only the picture on the outer face of the hat.
const STRETCHED_SCALE = 19000

function isAir(part) {
  const id = String(part.block || '')
  return part.kind === 'block_display' && (id === 'minecraft:air' || id === 'air' || id === '')
}

function isPlayerHead(part) {
  return part.kind === 'item_display' && /(^|:)player_head$/.test(String(part.item || ''))
}

// Vanilla items/player_head.json: special model with transformation
// translation [0.5, 0, 0.5] and left rotation 180 degrees around X; display "none"
// adds nothing. The skull model spans x,z -4..4 and y -8..0 pixels, the hat is
// inflated by 0.25 px.
// Item displays are turned 180 degrees around Y by the renderer; BDEngine stores the
// head centred on the entity origin, so only that turn is applied here.
const HEAD_ITEM_MATRIX = new THREE.Matrix4().makeRotationY(Math.PI)

// Skin layout of a head cube with texture offset (u, v), 64x64 texture.
function headFaces(u, v) {
  const d = 8, w = 8, h = 8
  const u0 = u, u1 = u + d, u2 = u + d + w, u22 = u + d + w + w, u3 = u + d + w + d, u4 = u + d + w + d + w
  const v0 = v, v1 = v + d, v2 = v + d + h
  // corners: t* at z=minZ, l* at z=maxZ; minY is the top of the head (model Y points down)
  return [
    { name: 'top', verts: [[1, 0, 1], [0, 0, 1], [0, 0, 0], [1, 0, 0]], uv: [[u2, v1], [u1, v1], [u1, v0], [u2, v0]], normal: [0, -1, 0] },
    { name: 'bottom', verts: [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], uv: [[u22, v0], [u2, v0], [u2, v1], [u22, v1]], normal: [0, 1, 0] },
    { name: 'west', verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: [[u1, v1], [u0, v1], [u0, v2], [u1, v2]], normal: [-1, 0, 0] },
    { name: 'north', verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: [[u2, v1], [u1, v1], [u1, v2], [u2, v2]], normal: [0, 0, -1] },
    { name: 'east', verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: [[u3, v1], [u2, v1], [u2, v2], [u3, v2]], normal: [1, 0, 0] },
    { name: 'south', verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: [[u4, v1], [u3, v1], [u3, v2], [u4, v2]], normal: [0, 0, 1] },
  ]
}

function headLayerGeometry(grow, u, v, onlyFace = null) {
  const positions = []
  const normals = []
  const uvs = []
  const lo = [-4 - grow, -8 - grow, -4 - grow]
  const hi = [4 + grow, 0 + grow, 4 + grow]
  for (const face of headFaces(u, v)) {
    if (onlyFace && face.name !== onlyFace) continue
    const pts = face.verts.map(([x, y, z]) => [lo[0] + (hi[0] - lo[0]) * x, lo[1] + (hi[1] - lo[1]) * y, lo[2] + (hi[2] - lo[2]) * z].map((n) => n / 16))
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...pts[i])
      normals.push(...face.normal)
      uvs.push(face.uv[i][0] / 64, face.uv[i][1] / 64)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return geometry
}

function skinUrl(part) {
  try {
    const raw = String(part.profileValue || '')
    if (!raw) return ''
    const json = JSON.parse(decodeURIComponent(escape(atob(raw.replace(/-/g, '+').replace(/_/g, '/')))))
    const url = String(json?.textures?.SKIN?.url || '')
    const m = url.match(/\/texture\/([0-9a-f]+)/i)
    return m ? `https://textures.minecraft.net/texture/${m[1]}` : ''
  } catch {
    return ''
  }
}

const skins = new Map()
function skinTexture(url, onLoad) {
  if (!url) return null
  if (skins.has(url)) return skins.get(url)
  const image = new Image()
  image.crossOrigin = 'anonymous'
  const texture = new THREE.Texture(image)
  image.onload = () => {
    texture.needsUpdate = true
    onLoad?.()
  }
  image.src = url
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  skins.set(url, texture)
  return texture
}

const sprites = new Map()
function spriteTexture(pack, atlas, sprite, onLoad) {
  const a = String(atlas || 'minecraft:blocks').replace(/^minecraft:/, '')
  const s = String(sprite || '').replace(/^minecraft:/, '')
  const key = `${a}/${s}`
  if (sprites.has(key)) return sprites.get(key)
  let texture
  if (a === 'particles') {
    texture = new THREE.TextureLoader().load(`/mc/particle/${s}.png`, () => onLoad?.())
  } else {
    texture = blockTexture(pack, s)
  }
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  sprites.set(key, texture)
  return texture
}

function spriteInfo(part) {
  const text = String(part.text || '')
  if (!text.startsWith('{')) return null
  try {
    const json = JSON.parse(text)
    if (json && json.object === 'atlas' && json.sprite) return json
  } catch {
    return null
  }
  return null
}

function stretchedAxis(part) {
  const scale = (part.scale || [1, 1, 1]).map((n) => Math.abs(Number(n) || 0))
  const axis = scale.indexOf(Math.max(...scale))
  return scale[axis] >= STRETCHED_SCALE ? axis : -1
}

function buildHead(part, onLoad) {
  const group = new THREE.Group()
  const map = skinTexture(skinUrl(part), onLoad)
  const axis = stretchedAxis(part)
  if (axis === 1) {
    // Only the outer hat face at the near end of the stretched axis is visible.
    const material = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(headLayerGeometry(0.25, 32, 0, 'top').translate(0, 8.5 / 16, 0), material)
    mesh.applyMatrix4(HEAD_ITEM_MATRIX)
    group.add(mesh)
    return { group, materials: [material] }
  }
  const base = new THREE.MeshLambertMaterial({ map, side: THREE.FrontSide })
  const hat = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide })
  const inner = new THREE.Mesh(headLayerGeometry(0, 0, 0), base)
  const outer = new THREE.Mesh(headLayerGeometry(0.25, 32, 0), hat)
  inner.applyMatrix4(HEAD_ITEM_MATRIX)
  outer.applyMatrix4(HEAD_ITEM_MATRIX)
  group.add(inner, outer)
  return { group, materials: [base, hat] }
}

export function ModelPreview({ parts, hat = false, hatOffset = 0 }) {
  const host = useRef(null)
  const controls = useRef(null)
  const home = useRef(null)
  const latest = useRef({ parts, hat, hatOffset })
  const [failed, setFailed] = useState('')
  latest.current = { parts, hat, hatOffset }

  useEffect(() => {
    const el = host.current
    let alive = true
    let frame = 0
    let cleanup = () => {}
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xfff6ea, 0x241e18, 1.2))
    const sun = new THREE.DirectionalLight(0xffffff, 0.85)
    sun.position.set(4, 8, 3)
    scene.add(sun)
    const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 40), new THREE.MeshLambertMaterial({ color: 0x3a342c }))
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)
    const holder = new THREE.Group()
    scene.add(holder)
    const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 80)
    camera.position.set(2.4, 1.6, 2.6)
    const orbit = new OrbitControls(camera, renderer.domElement)
    orbit.target.set(0.4, 0.4, 0.4)
    orbit.enableDamping = true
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
    const built = { pack: null, key: '' }
    const reload = () => {
      built.key = ''
    }
    home.current = { position: camera.position.clone(), target: orbit.target.clone() }
    const place = (object, part) => {
      object.matrixAutoUpdate = false
      object.matrix.copy(displayMatrix(part))
      holder.add(object)
    }
    const rebuild = () => {
      if (!built.pack) return
      const state = latest.current
      const key = JSON.stringify({ parts: state.parts, hat: state.hat, hatOffset: state.hatOffset })
      if (key === built.key) return
      built.key = key
      holder.traverse((node) => {
        node.geometry?.dispose()
        node.material?.dispose()
      })
      holder.clear()
      holder.position.y = state.hat ? state.hatOffset || 0 : 0
      const visible = (state.parts || []).filter((part) => part && !isAir(part))
      if (!visible.length) return
      const materials = []
      for (const part of visible) {
        if (isPlayerHead(part)) {
          const head = buildHead(part, reload)
          materials.push(...head.materials)
          place(head.group, part)
          continue
        }
        if (part.kind === 'text_display') {
          const sprite = spriteInfo(part)
          if (sprite) {
            let color = new THREE.Color('#ffffff')
            try { if (typeof sprite.color === 'string') color = new THREE.Color(sprite.color) } catch { color = new THREE.Color('#ffffff') }
            const opacityByte = Number.isFinite(part.textOpacity) ? part.textOpacity : -1
            const opacity = ((opacityByte < 0 ? opacityByte + 256 : opacityByte) || 255) / 255
            const material = new THREE.MeshBasicMaterial({
              map: spriteTexture(built.pack, sprite.atlas, sprite.sprite, reload),
              color,
              transparent: true,
              alphaTest: 0.05,
              opacity,
              side: THREE.DoubleSide,
            })
            materials.push(material)
            // Atlas sprite glyph: 1x1 square centred on the entity origin after the sprite export scale.
            place(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), material), part)
          }
          continue
        }
        if (part.kind !== 'block_display') {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshLambertMaterial({ color: 0xc4a574 }))
          materials.push(mesh.material)
          place(mesh, part)
          continue
        }
        const baked = bakeBlock(built.pack, part.block, part.properties || {})
        const group = new THREE.Group()
        for (const piece of baked) {
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(piece.positions, 3))
          geometry.setAttribute('normal', new THREE.Float32BufferAttribute(piece.normals, 3))
          geometry.setAttribute('uv', new THREE.Float32BufferAttribute(piece.uvs, 2))
          const material = new THREE.MeshLambertMaterial({ map: blockTexture(built.pack, piece.texture), alphaTest: 0.1, side: THREE.DoubleSide })
          materials.push(material)
          group.add(new THREE.Mesh(geometry, material))
        }
        place(group, part)
      }
      holder.userData.materials = materials
      const box = new THREE.Box3().setFromObject(holder)
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3()).length() || 1
        orbit.target.copy(center)
        camera.position.copy(center).add(new THREE.Vector3(size * 0.9, size * 0.55, size * 0.9))
        camera.near = Math.max(0.01, size / 200)
        camera.far = Math.max(40, size * 12)
        camera.updateProjectionMatrix()
        orbit.update()
        home.current = { position: camera.position.clone(), target: orbit.target.clone() }
      }
    }
    loadBlockPack()
      .then((pack) => {
        if (!alive) return
        built.pack = pack
        setFailed('')
        rebuild()
      })
      .catch(() => {
        if (alive) setFailed('Модели блоков не загрузились.')
      })
    const loop = () => {
      rebuild()
      orbit.update()
      renderer.render(scene, camera)
      frame = requestAnimationFrame(loop)
    }
    loop()
    cleanup = () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      orbit.dispose()
      holder.traverse((node) => node.geometry?.dispose())
      for (const material of holder.userData.materials || []) material.dispose()
      ground.geometry.dispose()
      ground.material.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
    return () => {
      alive = false
      cleanup()
      controls.current = null
    }
  }, [])

  return (
    <div className="orbit model-stage">
      <div className="model-view" ref={host} />
      <button
        type="button"
        className="btn quiet sm stage-reset"
        onClick={() => {
          const orbit = controls.current
          const saved = home.current
          if (!orbit || !saved) return
          orbit.object.position.copy(saved.position)
          orbit.target.copy(saved.target)
          orbit.update()
        }}
      >
        Сбросить камеру
      </button>
      {failed ? <p className="orbit-caption">{failed}</p> : null}
    </div>
  )
}
