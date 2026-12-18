/**
 * Helios Core 2.3.0 compatibility patches.
 *
 * - Vanilla distributions have no mod loader, so postDownload is a no-op.
 * - Fabric artifacts served by Fabric Meta/Maven do not publish stable sizes
 *   in the distribution index. A size of 0 means unknown; downloads still
 *   validate by file existence and the progress UI avoids division by zero.
 */
const fs = require('fs')
const path = require('path')

const dlEntry = require.resolve('helios-core/dl')
const dlRoot = path.join(path.dirname(dlEntry), 'dl')
const distributionProcessorPath = path.join(
    dlRoot,
    'distribution',
    'DistributionIndexProcessor.js'
)
const fullRepairReceiverPath = path.join(
    dlRoot,
    'receivers',
    'FullRepairReceiver.js'
)

function patchFile(filePath, patches, label) {
    if (!fs.existsSync(filePath)) {
        throw new Error('Unable to locate Helios Core file: ' + filePath)
    }

    let source = fs.readFileSync(filePath, 'utf8')
    let changed = false

    for (const patch of patches) {
        if (source.includes(patch.applied)) {
            continue
        }
        if (!patch.pattern.test(source)) {
            throw new Error('Unexpected Helios Core implementation in ' + label + '. No files changed.')
        }
        source = source.replace(patch.pattern, patch.replacement)
        changed = true
    }

    if (changed) {
        fs.writeFileSync(filePath, source, 'utf8')
        console.log('Applied ' + label + ' compatibility patch.')
    } else {
        console.log(label + ' compatibility patch already applied.')
    }
}

patchFile(distributionProcessorPath, [
    {
        applied: 'const hasModLoader = server != null && server.modules.some',
        pattern: /async postDownload\(\)\s*\{\s*await this\.loadModLoaderVersionJson\(\);?\s*\}/,
        replacement: `async postDownload() {
        const server = this.distribution.getServerById(this.serverId)
        const hasModLoader = server != null && server.modules.some(({ rawModule: { type } }) =>
            type === 'ForgeHosted' || type === 'Forge' || type === 'Fabric'
        )
        if (hasModLoader) {
            await this.loadModLoaderVersionJson()
        }
    }`
    }
], 'Helios vanilla')

patchFile(fullRepairReceiverPath, [
    {
        applied: 'if(asset.size > 0 && asset.size !== receivedEach[asset.id])',
        pattern: /if\(asset\.size !== receivedEach\[asset\.id\]\)/,
        replacement: 'if(asset.size > 0 && asset.size !== receivedEach[asset.id])'
    },
    {
        applied: 'if(expectedTotalSize > 0) {',
        pattern: /const nextPercent = Math\\.trunc\\(\\(received\\/expectedTotalSize\\)\\*100\\)\\s*if\\(currentPercent !== nextPercent\\)\\s*\\{\\s*currentPercent = nextPercent\\s*process\\.send!?\\(\\{ response: 'downloadProgress', percent: currentPercent \\}(?: as DownloadCompleteReply)?\\)\\s*\\}/,
        replacement: `if(expectedTotalSize > 0) {
                const nextPercent = Math.trunc((received/expectedTotalSize)*100)
                if(currentPercent !== nextPercent) {
                    currentPercent = nextPercent
                    process.send({ response: 'downloadProgress', percent: currentPercent })
                }
            }`
    }
], 'Helios unknown-size artifact')
