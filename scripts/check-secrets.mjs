// Fails if a built site contains a server secret: a Supabase JWT whose role is not "anon",
// a new-style secret key (sb_secret_…), or the literal value of SUPABASE_SERVICE_ROLE_KEY.
// Usage: node scripts/check-secrets.mjs [dir=dist]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? 'dist'
const literal = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_KEY
const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]))
const problems = []

for (const file of files(dir)) {
  if (!/\.(js|mjs|html|css|json|map|txt|webmanifest)$/.test(file)) continue
  const text = readFileSync(file, 'utf8')
  for (const [jwt] of text.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g)) {
    try {
      const role = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).role
      if (role !== 'anon') problems.push(`${file}: JWT with role "${role}"`)
    } catch { /* not a JWT */ }
  }
  if (/sb_secret_[\w-]{16,}/.test(text)) problems.push(`${file}: sb_secret_ key`)
  if (literal && text.includes(literal)) problems.push(`${file}: SUPABASE_SERVICE_ROLE_KEY value`)
}

if (problems.length) { console.error('Secrets found in the build:\n' + problems.join('\n')); process.exit(1) }
console.log(`No server secrets in ${dir}.`)
