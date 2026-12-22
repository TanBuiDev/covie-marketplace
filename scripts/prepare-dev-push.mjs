import {generateKeyPairSync} from 'node:crypto'
import {mkdirSync,existsSync,writeFileSync} from 'node:fs'
const dir = new URL('../infra/secrets/dev/',import.meta.url)
const file = new URL('push.jwk',dir)
if (!existsSync(file)) {
  mkdirSync(dir,{recursive:true})
  const {privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'})
  writeFileSync(file,JSON.stringify(privateKey.export({format:'jwk'})),{mode:0o600,flag:'wx'})
}
