import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

/** Destructive actions confirm and name the thing they act on. */
export function Confirm({ trigger, title, description, action, onConfirm, destructive = true }: {
  trigger: ReactNode; title: string; description: string; action: string; onConfirm: () => void | Promise<void>; destructive?: boolean
}) {
  const { t } = useTranslation()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction className={destructive ? 'h-11 bg-destructive text-white hover:bg-destructive/90' : 'h-11'} onClick={() => void onConfirm()}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
