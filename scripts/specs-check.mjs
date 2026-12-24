import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const openspecDir = fileURLToPath(new URL('../openspec/', import.meta.url))
const specsDir = join(openspecDir, 'specs')
const errors = []
const banned = '\u00b7'

const readText = (path, label) => {
  const text = readFileSync(path, 'utf8')
  if (text.includes(banned)) errors.push(`${label}: contains banned U+00B7`)
  return text
}

const configPath = join(openspecDir, 'config.yaml')
if (!existsSync(configPath)) {
  errors.push('openspec/config.yaml is missing')
} else {
  const config = readText(configPath, 'openspec/config.yaml')
  if (!/^schema:\s*spec-driven\s*$/m.test(config)) errors.push('openspec/config.yaml: schema must be spec-driven')
}

if (!existsSync(specsDir)) {
  errors.push('openspec/specs/ is missing')
} else {
  const directories = readdirSync(specsDir)
    .filter((entry) => statSync(join(specsDir, entry)).isDirectory())
    .sort()
  let requirementsCount = 0
  let scenariosCount = 0

  if (directories.length === 0) errors.push('openspec/specs/ has no capabilities')

  for (const name of directories) {
    const label = `openspec/specs/${name}/spec.md`
    if (!/^[a-z0-9-]+$/.test(name)) errors.push(`${label}: capability directory must use lowercase letters, digits and hyphens`)
    const specPath = join(specsDir, name, 'spec.md')
    if (!existsSync(specPath)) {
      errors.push(`${label}: spec.md is missing`)
      continue
    }
    const text = readText(specPath, label)
    if (!text.startsWith(`# ${name} Specification\n`)) errors.push(`${label}: must start with "# ${name} Specification"`)
    if (!/^## Purpose$/m.test(text)) errors.push(`${label}: missing "## Purpose"`)
    if (!/^## Requirements$/m.test(text)) errors.push(`${label}: missing "## Requirements"`)

    const matches = [...text.matchAll(/^### Requirement: (.+)$/gm)]
    if (matches.length === 0) errors.push(`${label}: no requirements found`)
    for (let index = 0; index < matches.length; index += 1) {
      const match = matches[index]
      const start = match.index ?? 0
      const end = index + 1 < matches.length ? (matches[index + 1].index ?? text.length) : text.length
      const block = text.slice(start, end)
      const title = match[1].trim()
      const where = `${label} (${title})`
      requirementsCount += 1
      if (!/\bSHALL\b/.test(block)) errors.push(`${where}: requirement must use SHALL`)
      const scenarioMatches = [...block.matchAll(/^#### Scenario: (.+)$/gm)]
      if (scenarioMatches.length === 0) {
        errors.push(`${where}: requirement needs at least one "#### Scenario:"`)
        continue
      }
      for (let s = 0; s < scenarioMatches.length; s += 1) {
        const scenarioStart = scenarioMatches[s].index ?? 0
        const scenarioEnd = s + 1 < scenarioMatches.length ? (scenarioMatches[s + 1].index ?? block.length) : block.length
        const scenario = block.slice(scenarioStart, scenarioEnd)
        scenariosCount += 1
        if (!/- \*\*WHEN\*\*/.test(scenario)) errors.push(`${where} (${scenarioMatches[s][1].trim()}): missing WHEN`)
        if (!/- \*\*THEN\*\*/.test(scenario)) errors.push(`${where} (${scenarioMatches[s][1].trim()}): missing THEN`)
      }
    }
  }

  if (errors.length === 0) {
    console.log(`specs ok: ${directories.length} capabilities, ${requirementsCount} requirements, ${scenariosCount} scenarios`)
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(error)
  process.exit(1)
}
