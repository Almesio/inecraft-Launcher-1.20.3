<p align="center"><img src="./app/assets/images/SealCircle.png" width="150" height="150" alt="Helios Launcher icon"></p>

<h1 align="center">Minecraft Launcher 1.20.3</h1>

<p align="center">A vanilla Minecraft Java Edition 1.20.3 launcher based on the original Helios Launcher.</p>

This fork keeps the original Helios Launcher interface and Electron application structure while adapting the game distribution and launch path for a standard single-player Minecraft Java 1.20.3 installation.

## Current target

- Minecraft Java Edition 1.20.3 (Vanilla).
- Single-player worlds; no server auto-connect.
- Microsoft account authentication through the official Microsoft/Xbox/Minecraft sign-in flow.
- Java 17 runtime validation and installation through Helios Core.
- Windows x64 NSIS installer.
- Original Helios Launcher interface retained.

## Build on Windows

Requirements:
- Node.js 22
- npm

```powershell
git clone --branch setup/minecraft-java-1.20.3 https://github.com/Almesio/inecraft-Launcher-1.20.3.git
cd inecraft-Launcher-1.20.3
npm ci
npm start
```

Create the Windows installer:

```powershell
npm run dist:win
```

The installer is written to `dist/`. The GitHub Actions workflow also builds the Windows installer and uploads it as an artifact.

## Microsoft authentication setup

The Microsoft OAuth client ID in `app/assets/js/ipcconstants.js` is a placeholder for third-party forks. Before distributing a working launcher, register your own application in Microsoft Entra and replace that ID.

Follow the upstream Helios instructions:
https://github.com/dscalzi/HeliosLauncher/blob/master/docs/MicrosoftAuth.md

Minecraft Java Edition ownership is still required. This launcher does not bypass Microsoft or Minecraft account licensing.

## Vanilla compatibility

Helios Core normally expects a Forge or Fabric loader during its distribution post-download stage. This fork includes `scripts/patch-helios-core.js`, an idempotent compatibility patch that skips that loader step for a distribution with no mod-loader modules.

The Windows CI workflow checks JavaScript syntax and the distribution JSON before packaging. A successful installer build does not by itself prove a successful in-game launch; Microsoft sign-in and first-launch testing are still required.

## Upstream project and attribution

This project is a fork of [Helios Launcher](https://github.com/dscalzi/HeliosLauncher) by Daniel Scalzi. The original interface and substantial portions of the launcher code remain from that project. Please review the upstream license and the licenses of all dependencies before redistributing binaries.
