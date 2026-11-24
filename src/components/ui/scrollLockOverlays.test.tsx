// @vitest-environment jsdom
import { Component, useEffect, type ReactElement, type ReactNode } from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InboxPanel } from '@/components/inbox/InboxPanel'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { Drawer } from '@/components/ui/Drawer'
import { Modal } from '@/components/ui/Modal'
import { useScrollLock } from '@/hooks/useScrollLock'
import { getScrollLockState, resetScrollLocks } from '@/lib/scrollLock'

declare global {
  // React's act() environment flag, set once for this suite.
  var IS_REACT_ACT_ENVIRONMENT: boolean
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true

vi.mock('@/hooks/useProjects', () => ({
  useProjects: () => ({
    projects: [],
    activeProject: null,
    activeProjectId: null,
    setActiveProjectId: () => {},
    loading: false,
  }),
}))

vi.mock('@/hooks/useWorkspace', () => ({
  useWorkspace: () => ({ workspace: null }),
}))

interface Mounted {
  rerender: (next: ReactElement) => Promise<void>
  unmount: () => Promise<void>
}

const cleanups: Array<() => Promise<void>> = []

async function mount(element: ReactElement): Promise<Mounted> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)

  await act(async () => {
    root.render(element)
  })

  const mounted: Mounted = {
    rerender: async (next) => {
      await act(async () => {
        root.render(next)
      })
    },
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }

  cleanups.push(mounted.unmount)
  return mounted
}

beforeEach(() => {
  resetScrollLocks()
  document.documentElement.removeAttribute('style')
  document.body.removeAttribute('style')
})

afterEach(async () => {
  while (cleanups.length > 0) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
  resetScrollLocks()
  document.documentElement.removeAttribute('style')
  document.body.removeAttribute('style')
})

describe('overlays restore the page after closing', () => {
  it('locks for a modal and restores when it closes', async () => {
    const view = await mount(
      <Modal open onClose={() => {}} title="Test dialog">
        content
      </Modal>,
    )
    expect(document.body.style.overflow).toBe('hidden')
    expect(getScrollLockState().count).toBe(1)

    await view.rerender(
      <Modal open={false} onClose={() => {}} title="Test dialog">
        content
      </Modal>,
    )
    expect(document.body.style.overflow).toBe('')
    expect(document.documentElement.style.overflow).toBe('')
    expect(getScrollLockState().count).toBe(0)
  })

  it('locks for a drawer and restores when it closes', async () => {
    const view = await mount(
      <Drawer open onClose={() => {}} title="Test drawer">
        content
      </Drawer>,
    )
    expect(document.body.style.overflow).toBe('hidden')

    await view.rerender(
      <Drawer open={false} onClose={() => {}} title="Test drawer">
        content
      </Drawer>,
    )
    expect(document.body.style.overflow).toBe('')
    expect(getScrollLockState().count).toBe(0)
  })

  it('restores exactly once for nested modal and drawer', async () => {
    const view = await mount(
      <>
        <Modal open onClose={() => {}} title="First">
          content
        </Modal>
        <Drawer open onClose={() => {}} title="Second">
          content
        </Drawer>
      </>,
    )
    expect(getScrollLockState().count).toBe(2)

    // Close the first-opened overlay while the second is still open: the page
    // must stay locked, and the final close must restore it.
    await view.rerender(
      <>
        <Modal open={false} onClose={() => {}} title="First">
          content
        </Modal>
        <Drawer open onClose={() => {}} title="Second">
          content
        </Drawer>
      </>,
    )
    expect(document.body.style.overflow).toBe('hidden')

    await view.rerender(
      <>
        <Modal open={false} onClose={() => {}} title="First">
          content
        </Modal>
        <Drawer open={false} onClose={() => {}} title="Second">
          content
        </Drawer>
      </>,
    )
    expect(document.body.style.overflow).toBe('')
  })

  it('restores after the command palette closes', async () => {
    const view = await mount(
      <MemoryRouter>
        <CommandPalette open onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(document.body.style.overflow).toBe('hidden')

    await view.rerender(
      <MemoryRouter>
        <CommandPalette open={false} onClose={() => {}} />
      </MemoryRouter>,
    )
    expect(document.body.style.overflow).toBe('')
  })

  it('leaves the page scrollable for the non-modal inbox panel', async () => {
    const view = await mount(<InboxPanel items={[]} seen={new Set()} />)
    expect(document.body.style.overflow).toBe('')

    await view.unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('restores on unmount while an overlay is still open', async () => {
    const view = await mount(
      <Drawer open onClose={() => {}} title="Open drawer">
        content
      </Drawer>,
    )
    expect(document.body.style.overflow).toBe('hidden')

    await view.unmount()
    expect(document.body.style.overflow).toBe('')
    expect(getScrollLockState().count).toBe(0)
  })
})

describe('scroll lock safety', () => {
  it('releases when an error boundary unmounts an open overlay', async () => {
    class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false }

      static getDerivedStateFromError(): { failed: boolean } {
        return { failed: true }
      }

      componentDidCatch(): void {
        // The suite asserts the lock is released, so the error is expected.
      }

      render(): ReactNode {
        return this.state.failed ? null : this.props.children
      }
    }

    function Explodes(): null {
      useEffect(() => {
        throw new Error('overlay failed')
      }, [])
      return null
    }

    function LockedOverlay(): ReactElement {
      useScrollLock(true, 'error-case')
      return <Explodes />
    }

    const consoleError = console.error
    console.error = () => {}

    try {
      await mount(
        <Boundary>
          <LockedOverlay />
        </Boundary>,
      )
    } catch {
      // React rethrows effect errors out of act(); the boundary still cleaned up.
    } finally {
      console.error = consoleError
    }

    expect(document.body.style.overflow).toBe('')
    expect(getScrollLockState().count).toBe(0)
  })
})
