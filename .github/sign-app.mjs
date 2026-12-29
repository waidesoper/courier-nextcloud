// Signs a staged Nextcloud app folder and writes appinfo/signature.json.
// This copies the server's integrity:sign-app: SHA-512 hashes of every file,
// sorted by path, signed with RSA-PSS (SHA-1, MGF1-SHA512, salt length 0).
//
// Usage: bun .github/sign-app.mjs <appDir> <privateKeyPath> <certificatePath>
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const [appDir, keyPath, certPath] = process.argv.slice(2)
if (!appDir || !keyPath || !certPath) {
  console.error('Usage: bun .github/sign-app.mjs <appDir> <privateKeyPath> <certificatePath>')
  process.exit(1)
}

const files = []
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else files.push(relative(appDir, path))
  }
}
walk(appDir)

const hashes = {}
for (const file of files.sort()) {
  if (file === 'appinfo/signature.json' || file === 'core/signature.json') continue
  hashes[file] = createHash('sha512').update(readFileSync(join(appDir, file))).digest('hex')
}

// PHP json_encode() escapes slashes, and Nextcloud signs that exact text.
const sorted = {}
for (const key of Object.keys(hashes).sort()) sorted[key] = hashes[key]
const payload = Buffer.from(JSON.stringify(sorted).replace(/\//g, '\\/'), 'utf8')

const signature = execFileSync(
  'openssl',
  [
    'dgst',
    '-sha1',
    '-sigopt',
    'rsa_padding_mode:pss',
    '-sigopt',
    'rsa_mgf1_md:sha512',
    '-sigopt',
    'rsa_pss_saltlen:0',
    '-sign',
    keyPath
  ],
  { input: payload }
)

// Nextcloud stores the certificate with Windows line endings and no trailing newline.
const certificate = readFileSync(certPath, 'utf8').trim().replace(/\r?\n/g, '\r\n')

const data = {
  hashes: sorted,
  signature: signature.toString('base64'),
  certificate
}
writeFileSync(join(appDir, 'appinfo', 'signature.json'), JSON.stringify(data, null, 4))
console.log(`Signed ${appDir}: ${Object.keys(sorted).length} files`)
