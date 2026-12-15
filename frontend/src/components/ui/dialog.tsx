"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { XIcon, type LucideIcon } from "lucide-react"
import { PHONE_SHEET, SIDE_SHEET, SheetHandle } from "@/components/dashboard/shared/phone-sheet"
import { useT } from "@/lib/i18n"

/*
 * Two looks, same parts:
 *
 *   <DialogContent>                    centred card (confirmations, photos, QR…)
 *   <DialogContent variant="drawer">   side drawer on tablets/desktop, bottom sheet on phones
 *     <DialogHeader icon={Building2} tone="sky">   sticks to the top, holds the close button
 *       <DialogTitle /> <DialogDescription />
 *     </DialogHeader>
 *     <form>…fields… <DialogFooter>…buttons…</DialogFooter></form>   footer sticks to the bottom
 *   </DialogContent>
 *
 * A drawer is one scroll area: the header and footer are `sticky`, so a
 * <form> wrapping both the fields and the footer (the usual pattern) still
 * works. The header, title and footer read the variant from DrawerContext.
 */
const DrawerContext = React.createContext(false)

/** Soft tint for the header's icon tile (soft, not solid: it is a repeated element). */
const TONE = {
  brand: "bg-brand/10 text-brand ring-brand/20",
  sky: "bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400",
  violet: "bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:text-violet-400",
  indigo: "bg-indigo-500/10 text-indigo-600 ring-indigo-500/20 dark:text-indigo-400",
  emerald: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400",
  amber: "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400",
  rose: "bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400",
  slate: "bg-slate-500/10 text-slate-600 ring-slate-500/20 dark:text-slate-400",
} as const

type DialogTone = keyof typeof TONE

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  variant = "dialog",
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  // "drawer": slides in from the right (bottom sheet on phones). See the note at the top.
  variant?: "dialog" | "drawer"
}) {
  const t = useT()

  if (variant === "drawer") {
    return (
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Popup
          data-slot="dialog-content"
          data-variant="drawer"
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col bg-popover text-sm text-popover-foreground shadow-2xl ring-1 ring-foreground/10 outline-none",
            "data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards",
            PHONE_SHEET,
            SIDE_SHEET,
            // One scroll area; side padding here, so header and footer bleed to the edges with -mx-5.
            "overflow-y-auto overscroll-contain px-5 sm:max-w-md",
            // A form around fields + footer fills the drawer, so the footer sits at the bottom.
            "[&>form]:flex [&>form]:flex-1 [&>form]:flex-col",
            className
          )}
          {...props}
        >
          <DrawerContext.Provider value={true}>
            <div className="-mx-5">
              <SheetHandle />
            </div>
            {children}
          </DrawerContext.Provider>
        </DialogPrimitive.Popup>
      </DialogPortal>
    )
  }

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          // Closing: `fill-mode-forwards` holds the exit animation's last frame (faded out,
          // slid away) until the dialog is removed. Without it the popup and backdrop snap
          // back to fully visible for a moment once their animation ends: a flash.
          // Never taller than the screen (dvh shrinks when a phone's keyboard opens):
          // long forms scroll inside. A dialog's own max-h / overflow class wins.
          "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] overflow-y-auto -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-5 text-sm text-popover-foreground shadow-2xl ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-closed:fill-mode-forwards",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2"
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">{t("common.action.close")}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({
  className,
  icon: Icon,
  tone = "brand",
  children,
  ...props
}: React.ComponentProps<"div"> & {
  // Optional tinted icon tile beside the title: what this drawer is about.
  icon?: LucideIcon
  tone?: DialogTone
}) {
  const t = useT()
  const drawer = React.useContext(DrawerContext)

  if (!drawer && !Icon) {
    return (
      <div data-slot="dialog-header" className={cn("flex flex-col gap-2", className)} {...props}>
        {children}
      </div>
    )
  }

  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex items-start gap-3",
        // Drawer: sticks to the top edge while the fields scroll under it.
        drawer && "sticky top-0 z-10 -mx-5 mb-5 border-b bg-popover/95 px-5 pt-3 pb-4 backdrop-blur sm:pt-5",
        className
      )}
      {...props}
    >
      {Icon && (
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl ring-1", TONE[tone])}>
          <Icon className="size-5" />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">{children}</div>
      {/* The drawer's close lives here, not on the popup: the popup scrolls, the header doesn't. */}
      {drawer && (
        <DialogPrimitive.Close
          data-slot="dialog-close"
          render={<Button variant="ghost" size="icon-sm" className="-mt-0.5 -mr-1.5 shrink-0 rounded-full" />}
        >
          <XIcon />
          <span className="sr-only">{t("common.action.close")}</span>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  const t = useT()
  const drawer = React.useContext(DrawerContext)

  if (drawer) {
    return (
      // Sticks to the bottom edge. mt-auto keeps it at the bottom of a short form; the
      // transparent strip above the bar (pt-5) fades the fields out as they scroll under it.
      <div
        data-slot="dialog-footer"
        className="pointer-events-none sticky bottom-0 z-10 -mx-5 mt-auto bg-linear-to-t from-popover via-popover/90 to-transparent pt-5"
      >
        <div
          className={cn(
            "pointer-events-auto flex flex-wrap items-center justify-end gap-2 border-t bg-popover px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
            // Phones: buttons (and links styled as buttons) share the width and are
            // thumb-sized; anything else, like a hint line, takes a row of its own.
            "max-sm:[&>a]:h-11 max-sm:[&>a]:flex-1 max-sm:[&>button]:h-11 max-sm:[&>button]:flex-1 max-sm:[&>:not(a,button)]:basis-full",
            className
          )}
          {...props}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close render={<Button variant="outline" />}>
              {t("common.action.close")}
            </DialogPrimitive.Close>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-5 -mb-5 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-5 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          {t("common.action.close")}
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  const drawer = React.useContext(DrawerContext)
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-base leading-none font-medium",
        // Drawer titles can be long ("Edit Phnom Penh Central"): let them wrap.
        drawer && "leading-snug font-semibold",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  type DialogTone,
}
