# Agent instructions

Read [CLAUDE.md](CLAUDE.md) first and follow it: it is the single guide for every AI tool in this
repository (where the old CodeCash web app is, what you may change, how to port a screen).

Rule number one: reuse the old CodeCash screens as fully as possible. Port a screen by copying it
(layout, components, CSS modules, every column, tab, filter, chart and panel) and change only the API
calls, money handling, permissions, texts and project names. Do not redesign, simplify or rewrite a
screen that already exists in `../codecash/apps/web/src/`. If the backend lacks data for a part, keep
that part of the UI with an empty state and say so in the PR. Section 4a of CLAUDE.md lists what is
allowed, what is forbidden and the evidence every porting PR must carry.
