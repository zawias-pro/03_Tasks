# Requirements (OpenSpec)

Live behaviour requirements for 03_Tasks live in `openspec/specs/<capability>/spec.md`.
The format follows OpenTodo's OpenSpec convention:

- every capability has a flat directory under `openspec/specs/`;
- every requirement starts with `### Requirement:` and uses `SHALL`;
- every requirement has at least one `#### Scenario:` with `WHEN` and `THEN`;
- user-visible text and these files must not contain the middle dot character (U+00B7).

A change that alters user-visible behaviour, the HTTP API, the sync behaviour, the data model or an audit event shape should start as a change under `openspec/changes/<name>/` with a proposal, spec deltas, design and tasks, then be archived into the live specs when it ships. The project context and rules are in `openspec/config.yaml`.

Validate the live specs with:

```sh
npm run specs:check
```
