const { ipcRenderer, app } = require('electron')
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

// Yuck!
// TODO Fix this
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
 * Copy the installer-bundled distribution into the user's cache when it is
 * missing or older. Startup therefore never depends on GitHub being reachable.
 */
async function seedBundledDistribution() {
    const bundledPath = app.isPackaged
        ? path.join(process.resourcesPath, 'distribution.json')
        : path.resolve(__dirname, '../../../distribution.json')
    const cachedPath = path.join(ConfigManager.getLauncherDirectory(), 'distribution.json')

    if(!await fs.pathExists(bundledPath)) {
        throw new Error('Bundled distribution manifest is missing: ' + bundledPath)
    }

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
        logger.info('Seeded local distribution cache from bundled manifest.')
    }
}

/**
 * Load the bundled/local manifest first. Refresh it from the network in the
 * background, but never block the launcher UI on a remote CDN request.
 */
async function loadDistributionAtStartup() {
    try {
        await seedBundledDistribution()
        const localDistro = await DistroAPI.getDistributionLocalLoadOnly()
        logger.info('Loaded bundled/local distribution index.')
        onDistroLoad(localDistro)

        DistroAPI.refreshDistributionOrFallback()
            .then(() => logger.info('Background distribution refresh completed.'))
            .catch(err => logger.warn('Background distribution refresh failed; continuing with local manifest.', err))
    } catch(err) {
        logger.error('Unable to load bundled or local distribution index.', err)
        onDistroLoad(null)
    }
}

loadDistributionAtStartup()

// Clean up temp dir incase previous launches ended unexpectedly.
fs.remove(path.join(os.tmpdir(), ConfigManager.getTempNativeFolder()), (err) => {
    if(err){
        logger.warn('Error while cleaning natives directory', err)
    } else {
        logger.info('Cleaned natives directory.')
    }
})
