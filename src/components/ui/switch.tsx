import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // Recessed track (same bevel as .rack-inset) that lights up like an
        // LED once on, so it reads as hardware rather than a borrowed iOS
        // toggle.
        "peer inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border bg-inset shadow-[inset_0_1px_2px_0_var(--panel-shadow)] transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40 data-[checked]:border-transparent data-[checked]:bg-primary",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-3.5 translate-x-1 rounded-full bg-foreground shadow-[0_1px_1px_0_var(--panel-shadow)] transition-transform data-[checked]:translate-x-[1.125rem] data-[checked]:bg-primary-foreground"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
