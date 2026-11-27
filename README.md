# Blush

Bibliothèque de films perso pour Windows, façon Netflix, en rose.

- Lit un dossier de films local et se met à jour tout seul
- Lecteur intégré : reprise de lecture, son AC3/DTS décodé à la volée, choix VF/VO, sous-titres (.srt et intégrés)
- Affiches, infos, sagas et genres via TMDB
- Profils, aperçu au survol, partage sur le Wi-Fi (télé, téléphone)
- Mises à jour automatiques depuis les Releases de ce dépôt

## Installer
Télécharge `Blush-Setup-x.y.z.exe` dans la dernière [Release](https://github.com/StarsBrand/blush/releases/latest).

## Construire
1. `npm install`
2. Copier `secrets.example.json` en `secrets.json` avec un jeton TMDB
3. Placer `ffmpeg.exe` et `ffprobe.exe` (Windows x64) dans `bin/`
4. `npx electron-builder --win dir --x64` puis `makensis build/installer.nsi`

Publier une mise à jour : créer une Release `vX.Y.Z` avec l'installeur en pièce jointe et une ligne `sha256: <hash>` dans la description. Blush la télécharge, vérifie l'empreinte et propose l'installation.

## Publier une version
Ajouter le secret `TMDB_TOKEN` dans Settings > Secrets and variables > Actions, puis changer `version` (et `releaseNotes`) dans package.json et pousser sur main : GitHub Actions construit l'installeur et crée la Release `vX.Y.Z`.
