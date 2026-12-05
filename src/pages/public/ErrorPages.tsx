import { CircleAlert, MapPinOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'
import { PublicShell } from './PublicShell'

const lang = () => (location.pathname.split('/')[1] || 'en').slice(0, 2)

export function NotFound({ inApp }: { inApp?: boolean }) {
  const { t } = useTranslation()
  const body = (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
      <MapPinOff className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-bold">{t('errors.notFoundTitle')}</h1>
      <p className="text-muted-foreground">{t('errors.notFoundText')}</p>
      <Button asChild className="mt-2 h-11"><Link to={inApp ? `/${lang()}/app` : `/${lang()}`}>{t('errors.goHome')}</Link></Button>
    </div>
  )
  return inApp ? body : <PublicShell>{body}</PublicShell>
}

/** No raw error text ever reaches a user; details go to the console only. */
export function ErrorPage() {
  const error = useRouteError()
  const { t } = useTranslation()
  console.error(error)
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <CircleAlert className="size-10 text-destructive" aria-hidden />
      <h1 className="text-2xl font-bold">{t('errors.crashTitle')}</h1>
      <p className="text-muted-foreground">{t('errors.crashText')}</p>
      <div className="mt-2 flex gap-2">
        <Button className="h-11" onClick={() => location.reload()}>{t('errors.reload')}</Button>
        <Button variant="outline" className="h-11" asChild><a href={`/${lang()}`}>{t('errors.goHome')}</a></Button>
      </div>
    </div>
  )
}
