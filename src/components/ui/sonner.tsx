import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      // Lift the stack clear of the Android navigation bar. A toast is
      // `position: fixed`, so unlike page content it can never be scrolled into
      // view — at sonner's default 16px it renders *behind* the system bar on a
      // phone, so saving looks like it did nothing. `--safe-bottom` is 0 on
      // desktop and in a browser, making this a no-op there. Both props are
      // needed: sonner writes `--offset-*` above 600px and `--mobile-offset-*`
      // below it, and the narrow layout is in the second bucket.
      offset={{ bottom: "calc(1rem + var(--safe-bottom))" }}
      mobileOffset={{ bottom: "calc(1rem + var(--safe-bottom))" }}
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
