import { execFileSync } from 'node:child_process'

import pkg from '../package.json' with { type: 'json' }

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const run = (command, ...args) =>
  execFileSync(command, args, { stdio: 'inherit' })

/** @type {string[]} */
const [bump, ...extra] = process.argv.slice(2)
const index = ['major', 'minor', 'patch'].indexOf(bump)
if (index === -1 || extra.length > 0) {
  throw new Error('Usage: pnpm release <patch|minor|major>')
}
if (
  git('branch', '--show-current') !== 'main' ||
  git('status', '--porcelain')
) {
  throw new Error('Release from a clean main branch.')
}

if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) {
  throw new Error('Expected a stable major.minor.patch version.')
}
const parts = pkg.version.split('.').map(Number)
parts[index]++
parts.fill(0, index + 1)
const version = parts.join('.')
const tag = `v${version}`
const tagRef = `refs/tags/${tag}`
const main = 'refs/heads/main'
const remote = git('ls-remote', '--refs', 'origin', main, tagRef).split('\n')
if (!remote.includes(`${git('rev-parse', 'HEAD')}\t${main}`)) {
  throw new Error('Sync main with origin/main before releasing.')
}
if (
  git('tag', '--list', tag) ||
  remote.some(ref => ref.endsWith(`\t${tagRef}`))
) {
  throw new Error(`${tag} already exists.`)
}

console.log(`Preparing ${tag}…`)
run('pnpm', 'check')
run('pnpm', 'version', version, '--message', 'Release %s')
run('git', 'push', '--atomic', 'origin', `HEAD:${main}`, tagRef)
console.log(`Pushed ${tag}. Follow the GitHub release in Actions.`)
try {
  run('pnpm', 'pub')
} catch {
  console.error(
    `Already pushed ${tag}. Check npm for ${pkg.name}@${version}. If missing, retry with pnpm pub. Running pnpm release again bumps the version.`
  )
  process.exitCode = 1
}
