import {readFileSync} from 'node:fs'
const {packages} = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)))
for (const name of ['esbuild', 'typescript']) {
  const pkg = packages['node_modules/' + name]
  const deps = Object.entries(pkg.optionalDependencies)
  for (const [dep, version] of deps) {
    const binary = packages['node_modules/' + dep]
    if (binary?.version !== version || !binary.integrity)
      throw Error('Missing or inconsistent optional binary: ' + dep + '@' + version)
  }
}
