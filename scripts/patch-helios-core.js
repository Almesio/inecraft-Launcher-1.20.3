/**
 * Helios Core 2.3.0 compatibility patches.
 *
 * - Vanilla distributions have no mod loader, so postDownload is a no-op.
 * - Fabric artifacts may have unknown sizes (size: 0). Skip size mismatch
 *   checks for those files and keep progress calculations finite.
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
        pattern: /async postDownload\s*\(\s*\)\s*\{\s*await this\.loadModLoaderVersionJson\(\)\s*;?\s*\}/,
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
        pattern: /if\s*\(\s*asset\.size\s*!==\s*receivedEach\[asset\.id\]\s*\)/,
        replacement: 'if(asset.size > 0 && asset.size !== receivedEach[asset.id])'
    },
    {
        applied: 'if(expectedTotalSize > 0) {',
        pattern: /const\s+nextPercent\s*=\s*Math\.trunc\(\s*\(\s*received\s*\/\s*expectedTotalSize\s*\)\s*\*\s*100\s*\)\s*;?\s*if\s*\(\s*currentPercent\s*!==\s*nextPercent\s*\)\s*\{\s*currentPercent\s*=\s*nextPercent\s*;?\s*process\.send!?\s*\(\s*\{\s*response:\s*['"]downloadProgress['"],\s*percent:\s*currentPercent\s*\}(?:\s+as\s+DownloadProgressReply)?\s*\)\s*;?\s*\}/,
        replacement: `if(expectedTotalSize > 0) {
                const nextPercent = Math.min(100, Math.trunc((received/expectedTotalSize)*100))
                if(currentPercent !== nextPercent) {
                    currentPercent = nextPercent
                    process.send({ response: 'downloadProgress', percent: currentPercent })
                }
            }`
    }
], 'Helios unknown-size artifact')
