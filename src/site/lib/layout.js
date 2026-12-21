import { useEffect, useLayoutEffect } from 'react'

// DOM measurements must run before paint in the browser, never during SSR.
export const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
