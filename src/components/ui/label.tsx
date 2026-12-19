import { Label as LabelPrimitive } from 'radix-ui'
import * as React from 'react'
import { cn } from '@/utils/cn'

function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn('flex items-center gap-1.5 text-[13px] font-medium leading-none text-foreground select-none', className)}
      {...props}
    />
  )
}

export { Label }
