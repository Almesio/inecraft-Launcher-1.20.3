const {ipcRenderer}  = require('electron')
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

// Ensure the distribution is loaded, but never leave the startup spinner running forever.
// If the remote manifest is slow/unreachable, try the last known local copy.
let distroTimeout
const distroLoad = Promise.race([
    DistroAPI.getDistribution(),
    new Promise((resolve, reject) => {
        distroTimeout = setTimeout(() => reject(new Error('Timed out while loading the game distribution.')), 20000)
    })
]).finally(() => clearTimeout(distroTimeout))

distroLoad
    .then(heliosDistro => {
        logger.info('Loaded distribution index.')
        onDistroLoad(heliosDistro)
    })
    .catch(async err => {
        logger.warn('Remote distribution load failed or timed out. Trying cached distribution.', err)
        try {
            const cachedDistro = await DistroAPI.getDistributionLocalLoadOnly()
            logger.info('Loaded cached distribution index.')
            onDistroLoad(cachedDistro)
        } catch(localErr) {
            logger.error('Unable to load remote or cached distribution index.', localErr)
            onDistroLoad(null)
        }
    })

// Clean up temp dir incase previous launches ended unexpectedly. 
fs.remove(path.join(os.tmpdir(), ConfigManager.getTempNativeFolder()), (err) => {
    if(err){
        logger.warn('Error while cleaning natives directory', err)
    } else {
        logger.info('Cleaned natives directory.')
    }
})