# GitHub Remote einrichten & initialen Push

## What & Why
Das Projekt soll vollständig in das GitHub-Repository `beneebraun/FOODLOOP26` gepusht werden, damit alle Fortschritte dort gesichert sind. Da das Git-Panel in Replit nicht sichtbar ist, wird dies über Shell-Befehle erledigt.

## Done looks like
- Remote `origin` zeigt auf `https://github.com/beneebraun/FOODLOOP26.git`
- Alle Projektdateien sind committed und auf GitHub unter `beneebraun/FOODLOOP26` sichtbar
- Zukünftige Commits können per "Commit & Push" im Replit Git-Panel oder per `git push` in der Shell gepusht werden

## Out of scope
- Änderungen am Code oder den Projektdateien
- CI/CD-Pipeline-Erweiterungen
- Branch-Schutzregeln

## Steps
1. **Remote prüfen und setzen** — Prüfe via `git remote -v`, ob `origin` bereits gesetzt ist. Falls ja, aktualisiere sie auf `https://github.com/beneebraun/FOODLOOP26.git` via `git remote set-url origin`. Falls nein, füge sie per `git remote add origin` hinzu.

2. **Initialen Commit erstellen** — Stelle sicher, dass alle Dateien gestaged sind (`git add -A`) und erstelle einen Commit mit der Nachricht `Initial commit – FoodLoop full project`, falls noch kein Commit existiert. Falls bereits Commits existieren, stage und committe nur die ungestagten Änderungen.

3. **Zu GitHub pushen** — Führe `git push -u origin main` (oder `master` falls `main` nicht existiert) aus, um alles hochzuladen. Da GitHub über das Replit-Git-Panel bereits verbunden wurde, sollten die Credentials bereits hinterlegt sein.

## Relevant files
- `.github/workflows/eas-preview-build.yml`
