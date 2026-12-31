# Changelog

## [0.4.1] - 2026-12-31

### Changed
- **Archive**: when a release is published again under the same tag, CentralHub downloads it again. The old copy stays next to it as `<tag>-YYYY-MM-DD` (the day it was archived); only *Keep N versions* removes old copies.

### Fixed
- **False "release was altered" error** after such a republish: the file list of a release whose tag is not a version number is no longer reused from memory.
- **Window opening with no repositories**: the list now waits until the configuration has been read.

## [0.4.0] - 2026-12-29

### Added
- **"•••" button on every card**: it opens the secondary actions (Check, Open repo, What's new, Folder, Follow, Uninstall, Edit, Remove). Esc closes them.

### Changed
- **New look**: views, log, *Add repository* and tags are now in a side bar; new colours and a new icon.
- **View name**: the *Update* view is now called *Aggiornamenti* in Italian, *Updates* in English and *Actualizaciones* in Spanish.

### Fixed
- **Cards during a download**: buttons stay in place while the progress changes, so a click is no longer lost.

### Security
- **Settings files**: the configuration, its `.bak` copy and the state files are written through a private temporary file, then swapped in one step.

[0.4.1]: https://github.com/TrismegistoOpenSource/CentralHub/releases/tag/v0.4.1
