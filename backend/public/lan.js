// Drop-in helper: reports this computer's network address so QR codes work for phones on the same Wi-Fi.
// CommonJS. Use it in your server file:
//
//   const { mountLan } = require('./lan');            // adjust the path
//   mountLan(app, PORT);                              // before app.listen
//   server.listen(PORT, '0.0.0.0', () => { ... });   // listen on every network interface
//
const os = require('os');

function lanAddress() {
  const found = [];
  Object.values(os.networkInterfaces()).forEach((list) => {
    (list || []).forEach((item) => {
      if (item.family === 'IPv4' && !item.internal) found.push(item.address);
    });
  });
  // Prefer the usual home / office ranges over virtual adapters (Docker, WSL, VPN).
  return found.find((a) => a.startsWith('192.168.')) || found.find((a) => a.startsWith('10.')) || found[0] || null;
}

function mountLan(app, port) {
  app.get('/api/public/lan', (req, res) => {
    const ip = lanAddress();
    if (!ip) return res.status(404).json({ success: false, error: { code: 'NO_NETWORK', message: 'No network address found.' } });
    return res.json({ success: true, data: { ip, url: `http://${ip}:${port}` } });
  });
  const ip = lanAddress();
  if (ip) console.log(`Players on your Wi-Fi can join at http://${ip}:${port}/join/<CODE>`);
}

module.exports = { lanAddress, mountLan };
