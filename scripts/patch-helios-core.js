/**
 * Helios Core 2.3.0 vanilla compatibility patch.
 *
 * The stock FullRepair pipeline always invokes DistributionIndexProcessor.postDownload(),
 * which assumes a Forge/Fabric loader exists. Vanilla distributions intentionally have
 * no loader modules, so make that post-download step a no-op for vanilla clients.
 */
const fs = require('fs')
const path = require('path')

const dlEntry = require.resolve('helios-core/dl')
const distributionProcessorPath = path.join(
    path.dirname(dlEntry),
    'dl',
    'distribution',
    'DistributionIndexProcessor.js'
)

if (!fs.existsSync(distributionProcessorPath)) {
    throw new Error('Unable to locate Helios DistributionIndexProcessor: ' + distributionProcessorPath)
}

const source = fs.readFileSync(distributionProcessorPath, 'utf8')
const original = /async postDownload\(\)\s*\{\s*await this\.loadModLoaderVersionJson\(\);?\s*\}/
const replacement = `async postDownload() {
        const server = this.distribution.getServerById(this.serverId)
        const hasModLoader = server != null && server.modules.some(({ rawModule: { type } }) =>
            type === 'ForgeHosted' || type === 'Forge' || type === 'Fabric'
        )
        if (hasModLoader) {
            await this.loadModLoaderVersionJson()
        }
    }`

if (source.includes('const hasModLoader = server != null && server.modules.some')) {
    console.log('Helios vanilla compatibility patch already applied.')
} else if (original.test(source)) {
    fs.writeFileSync(distributionProcessorPath, source.replace(original, replacement), 'utf8')
    console.log('Applied Helios vanilla compatibility patch.')
} else {
    throw new Error('Unexpected Helios Core 2.3.0 DistributionIndexProcessor.postDownload implementation. No files changed.')
}
