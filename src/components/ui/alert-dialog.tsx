import { AlertDialog as P } from 'radix-ui'
import * as React from 'react'
import { cn } from '@/utils/cn'
import { buttonVariants } from './button'

const AlertDialog = P.Root

function AlertDialogContent({ className, ...props }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Overlay className="fixed inset-0 z-50 bg-[#0f1f16]/45 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <P.Content
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-[calc(100%-2rem)] max-w-md translate-x-[-50%] translate-y-[-50%] gap-4 rounded-xl border bg-card p-6 shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
          className,
        )}
        {...props}
      />
    </P.Portal>
  )
}

const AlertDialogTitle = ({ className, ...props }: React.ComponentProps<typeof P.Title>) => (
  <P.Title className={cn('text-base font-semibold', className)} {...props} />
)
const AlertDialogDescription = ({ className, ...props }: React.ComponentProps<typeof P.Description>) => (
  <P.Description className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />
)
const AlertDialogAction = ({ className, ...props }: React.ComponentProps<typeof P.Action>) => (
  <P.Action className={cn(buttonVariants(), className)} {...props} />
)
const AlertDialogCancel = ({ className, ...props }: React.ComponentProps<typeof P.Cancel>) => (
  <P.Cancel className={cn(buttonVariants({ variant: 'outline' }), className)} {...props} />
)

export { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle }
