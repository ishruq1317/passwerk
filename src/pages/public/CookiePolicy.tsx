import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CATEGORIES, consent, REVISION, STORAGE_ITEMS } from '@/lib/consent'
import { TemplateNote } from './Legal'
import { PublicShell } from './PublicShell'

/** Generated from the same config as the banner, so the two can never disagree. */
export default function CookiePolicy() {
  const { t } = useTranslation()
  useEffect(() => { document.title = `${t('legal.cookies')} · Passwerk` }, [t])
  return (
    <PublicShell>
      <article className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">{t('legal.cookies')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('cookiePolicy.version', { version: REVISION })}</p>
        <div className="mt-6"><TemplateNote /></div>
        <p className="mt-6 leading-relaxed">{t('cookiePolicy.intro')}</p>
        <p className="mt-2 leading-relaxed">{t('cookiePolicy.noThirdParty')}</p>
        <Button variant="outline" className="mt-4 h-11" onClick={() => consent.showPreferences()}>{t('footer.cookieSettings')}</Button>
        {CATEGORIES.map((c) => (
          <section key={c} className="mt-10">
            <h2 className="text-lg font-bold">{t(`consent.categories.${c}.title`)}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t(`consent.categories.${c}.description`)}</p>
            <div className="mt-3 overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('consent.table.name')}</TableHead>
                    <TableHead>{t('consent.table.type')}</TableHead>
                    <TableHead>{t('consent.table.purpose')}</TableHead>
                    <TableHead>{t('consent.table.provider')}</TableHead>
                    <TableHead>{t('consent.table.lifetime')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {STORAGE_ITEMS.filter((i) => i.category === c).map((i) => (
                    <TableRow key={i.name}>
                      <TableCell className="font-mono text-xs">{i.name}</TableCell>
                      <TableCell>{t(`consent.kind.${i.kind}`)}</TableCell>
                      <TableCell className="min-w-56 whitespace-normal">{t(`consent.items.${i.id}.purpose`)}</TableCell>
                      <TableCell>{i.provider}</TableCell>
                      <TableCell>{t(`consent.items.${i.id}.lifetime`)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        ))}
      </article>
    </PublicShell>
  )
}
