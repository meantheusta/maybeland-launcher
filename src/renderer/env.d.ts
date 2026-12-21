/// <reference types="vite/client" />
import type { MaybeLandBridge } from '../main/preload'

declare global {
  interface Window {
    maybeland: MaybeLandBridge
  }
}
