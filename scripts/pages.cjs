// Only the deployment artifact contains analytics. Never modify the tracked site.
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const channels = ['brawl-hub', 'mtg-fr', 'reddit']

function build(source, output, token = '') {
  const key = token.trim()
  if (key && !/^[0-9a-f]{32}$/i.test(key)) throw Error('Expected a Cloudflare Web Analytics site token (32 hex characters)')
  if (fs.existsSync(output)) throw Error('Use a fresh output directory')
  let html = fs.readFileSync(path.join(source, 'index.html'), 'utf8')
  if (!html.includes('</footer>') || !html.includes('</html>') || !html.includes('<style>') ||
      /<base\b|data-cf-beacon/i.test(html)) throw Error('Check the Pages HTML template')
  // Use the same content-based URLs for the homepage and all campaign links.
  html = html.replace(/(<script\b[^>]*?\bsrc=["'])([\w.-]+\.js)(?=["'])/gi, (_, prefix, file) => {
    const hash = createHash('sha256').update(fs.readFileSync(path.join(source, file))).digest('hex')
    return prefix + file + '?v=' + hash.slice(0, 16)
  })
  if (key) {
    const notice = '<small><a href="https://www.cloudflare.com/web-analytics/" rel="noopener noreferrer">Cloudflare Web Analytics</a> · Statistiques sans cookies / Cookie-free traffic statistics</small>'
    const beacon = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${key}"}'></script>`
    html = html.replace('</footer>', notice+'</footer>').replace('</html>', beacon+'</html>')
  }
  fs.cpSync(source,output,{recursive:true})
  fs.writeFileSync(path.join(output,'index.html'),html)
  for (const channel of channels) {
    const folder = path.join(output,'go',channel)
    fs.mkdirSync(folder,{recursive:true})
    const alias = html.replace('<style>', '<base href="../../"><meta name="robots" content="noindex"><style>')
    fs.writeFileSync(path.join(folder,'index.html'),alias)
  }
}
if (require.main === module) {
  build('dist','_site',process.env.CF_WEB_ANALYTICS_TOKEN)
  console.log(process.env.CF_WEB_ANALYTICS_TOKEN?.trim() ? 'Cloudflare beacon included' : 'Analytics disabled')
}
module.exports=build
