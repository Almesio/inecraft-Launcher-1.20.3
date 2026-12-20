const { ipcRenderer } = require('electron')
const fs             = require('fs-extra')
const os             = require('os')
const path           = require('path')

const ConfigManager  = require('./configmanager')
const { DistroAPI }  = require('./distromanager')
const LangLoader     = require('./langloader')
const { LoggerUtil } = require('helios-core')
// eslint-disable-next-line no-unused-vars
const { HeliosDistribution } = require('helios-core/common')

const logger = LoggerUtil.getLogger('Preloader')

logger.info('Loading..')

// Load ConfigManager
ConfigManager.load()

// Inject the game directories into Helios Core.
DistroAPI['commonDir'] = ConfigManager.getCommonDirectory()
DistroAPI['instanceDir'] = ConfigManager.getInstanceDirectory()

// Load Strings
LangLoader.setupLanguage()

/**
 *
 * @param {HeliosDistribution} data
 */
function onDistroLoad(data){
    if(data != null){
        // Resolve the selected server if its value has yet to be set.
        if(ConfigManager.getSelectedServer() == null || data.getServerById(ConfigManager.getSelectedServer()) == null){
            logger.info('Determining default selected server..')
            ConfigManager.setSelectedServer(data.getMainServer().rawServer.id)
            ConfigManager.save()
        }
    }
    ipcRenderer.send('distributionIndexDone', data != null)
}

/**
 * Locate the manifest bundled by electron-builder. In a packaged app it is
 * copied to process.resourcesPath; in development it remains in the project root.
 */
async function seedBundledDistribution() {
    const candidates = [
        process.resourcesPath ? path.join(process.resourcesPath, 'distribution.json') : null,
        path.resolve(__dirname, '../../../distribution.json')
    ].filter(Boolean)

    let bundledPath = null
    for(const candidate of candidates) {
        if(await fs.pathExists(candidate)) {
            bundledPath = candidate
            break
        }
    }

    if(bundledPath == null) {
        throw new Error('Bundled distribution.json was not found. Checked: ' + candidates.join(' | '))
    }

    const cachedPath = path.join(ConfigManager.getLauncherDirectory(), 'distribution.json')
    let shouldCopy = !await fs.pathExists(cachedPath)

    if(!shouldCopy) {
        try {
            const bundled = await fs.readJson(bundledPath)
            const cached = await fs.readJson(cachedPath)
            shouldCopy = cached.version !== bundled.version
        } catch(err) {
            logger.warn('Cached distribution manifest is unreadable; replacing it from the installer.', err)
            shouldCopy = true
        }
    }

    if(shouldCopy) {
        await fs.ensureDir(path.dirname(cachedPath))
        await fs.copyFile(bundledPath, cachedPath)
        logger.info('Seeded local distribution cache from: ' + bundledPath)
    } else {
        logger.info('Local distribution cache is already current.')
    }
}

/**
 * Load local data before contacting the network. The IPC notification is only
 * sent after the renderer has installed its listener (DOMContentLoaded).
 */
async function loadDistributionAtStartup() {
    let distro = null

    try {
        await seedBundledDistribution()
        distro = await DistroAPI.getDistributionLocalLoadOnly()
        logger.info('Loaded bundled/local distribution index.')
    } catch(localError) {
        logger.warn('Unable to load bundled/local distribution; trying remote manifest.', localError)
        try {
            distro = await DistroAPI.getDistribution()
            logger.info('Loaded distribution index from remote server.')
        } catch(remoteError) {
            logger.error('Unable to load remote or local distribution index.', remoteError)
        }
    }

    onDistroLoad(distro)

    // Refresh in the background only after the local manifest has already
    // unblocked the UI. A CDN outage cannot prevent startup.
    if(distro != null) {
        setTimeout(() => {
            DistroAPI.refreshDistributionOrFallback()
                .then(() => logger.info('Background distribution refresh completed.'))
                .catch(err => logger.warn('Background distribution refresh failed; continuing with local manifest.', err))
        }, 5000)
    }
}

// Wait until app.ejs scripts (including uibinder's IPC listener) are registered.
// Without this, a fast local file read can send distributionIndexDone too early.
function beginDistributionLoad() {
    loadDistributionAtStartup().catch(err => {
        logger.error('Unexpected startup error while loading distribution.', err)
        onDistroLoad(null)
    })
}

if(document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', beginDistributionLoad, { once: true })
} else {
    setImmediate(beginDistributionLoad)
}

// Clean up temp dir incase previous launches ended unexpectedly.
fs.remove(path.join(os.tmpdir(), ConfigManager.getTempNativeFolder()), (err) => {
    if(err){
        logger.warn('Error while cleaning natives directory', err)
    } else {
        logger.info('Cleaned natives directory.')
    }
})
