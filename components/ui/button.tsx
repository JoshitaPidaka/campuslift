import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-full border border-transparent font-semibold tracking-[-0.01em] whitespace-nowrap outline-none select-none transition-[transform,background-color,border-color,color] duration-200 ease-out-strong active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:stroke-[2.25] [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /* Mauve: the one action colour */
        default: "bg-mauve text-navy hover:bg-mauve-deep",
        secondary: "bg-espresso text-porcelain hover:bg-espresso-2",
        outline: "border-porcelain/25 text-porcelain hover:border-porcelain/60 hover:bg-porcelain/5",
        ghost: "text-foreground hover:bg-navy-2 aria-expanded:bg-navy-2",
        destructive: "bg-destructive text-navy hover:bg-destructive/90",
        link: "px-0 text-foreground underline underline-offset-4 decoration-2 decoration-mauve hover:decoration-foreground",
      },
      size: {
        default: "h-11 gap-2 px-5 text-[0.95rem]",
        sm: "h-9 gap-1.5 px-4 text-sm [&_svg:not([class*='size-'])]:size-4",
        xs: "h-8 gap-1 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-13 gap-2.5 px-7 text-base",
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
