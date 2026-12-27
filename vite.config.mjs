import { existsSync } from 'node:fs'

const peyda = ['Regular', 'Bold'].every(weight =>
  existsSync(`public/noise/fonts/Peyda-${weight}.woff2`),
)
const font = text => text.replaceAll('/noise/fonts/Vazirmatn-', '/noise/fonts/Peyda-')

export default {
  build: { copyPublicDir: false },
  plugins: peyda ? [{
    name: 'local-persian-font',
    enforce: 'pre',
    transformIndexHtml: { order: 'pre', handler: font },
    transform(code, id) {
      if (id.endsWith('/src/style.css')) return font(code)
    },
  }] : [],
}
