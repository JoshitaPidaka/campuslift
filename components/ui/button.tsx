import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button sign relative inline-flex shrink-0 items-center justify-center rounded-md border-2 border-asphalt whitespace-nowrap outline-none select-none transition-[transform,background-color,box-shadow,color] duration-150 ease-out-strong active:not-aria-[haspopup]:translate-y-px active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[2.5] [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /* Yellow nameboard plate with black lettering */
        default:
          "bg-sign text-asphalt shadow-[0_3px_0_var(--color-asphalt)] hover:-translate-y-0.5 hover:shadow-[0_5px_0_var(--color-asphalt)] active:shadow-[0_1px_0_var(--color-asphalt)]",
        /* Black plate */
        secondary:
          "bg-asphalt text-stone hover:-translate-y-0.5 hover:bg-asphalt-2",
        outline:
          "bg-stone text-asphalt hover:-translate-y-0.5 hover:bg-sign",
        ghost:
          "border-transparent text-foreground hover:bg-accent aria-expanded:bg-accent",
        destructive:
          "border-stop bg-stop text-white hover:bg-stop/90",
        link: "border-transparent px-0 text-foreground underline underline-offset-4 decoration-2 decoration-sign hover:decoration-foreground",
      },
      size: {
        default: "h-12 gap-2 px-5 text-lg",
        sm: "h-10 gap-1.5 px-4 text-base [&_svg:not([class*='size-'])]:size-4",
        xs: "h-8 gap-1 px-3 text-sm [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-14 gap-2.5 px-7 text-xl",
        icon: "size-11",
        "icon-xs": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-10 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-14",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
