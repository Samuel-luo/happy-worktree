const { execFileSync } = require('child_process')
const { readdirSync } = require('fs')
const { join } = require('path')
const { adHocSignAfterPack } = require('electron-sparkle-updater/builder')

module.exports = async function afterPack(context) {
  if (context.electronPlatformName === 'darwin') {
    const appName = readdirSync(context.appOutDir).find((entry) => entry.endsWith('.app'))
    if (!appName) {
      throw new Error('afterPack: no .app bundle found')
    }

    const plistPath = join(context.appOutDir, appName, 'Contents', 'Info.plist')
    const publicKey = execFileSync(
      'plutil',
      ['-extract', 'SUPublicEDKey', 'raw', '-o', '-', plistPath],
      {
        encoding: 'utf8'
      }
    ).trim()

    if (!publicKey || publicKey === 'SPARKLE_ED_PUBLIC_KEY_PLACEHOLDER') {
      throw new Error('Set SUPublicEDKey in electron-builder.yml before packaging the macOS app')
    }
  }

  await adHocSignAfterPack(context)
}
