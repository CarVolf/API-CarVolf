"use client"

import * as React from "react"

/*
 * Where floating lists render while a modal (Radix Dialog or Sheet) is open.
 *
 * A Radix modal makes everything outside it inert to the mouse (pointer-events: none on the
 * body) and blocks wheel scrolling outside it. A Base UI popup portaled to <body> (the
 * combobox list) then ignores clicks and can't scroll, though the keyboard still works. Modals
 * provide their own content element here, and popups portal into it instead.
 */
const PortalContainerContext = React.createContext<HTMLElement | null>(null)

export function usePortalContainer(): HTMLElement | null {
  return React.useContext(PortalContainerContext)
}

/** Wraps a modal's content: gives popups inside it the content element to render into. */
export function PortalContainerProvider({ node, children }: { node: HTMLElement | null; children: React.ReactNode }) {
  return <PortalContainerContext.Provider value={node}>{children}</PortalContainerContext.Provider>
}
