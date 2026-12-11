// Panel oturumu işler arasında saklanır: panele her seferinde yeniden giriş yapılmaz.
// Dosya (tools/.oturum) panel şifresinden türetilen anahtarla kilitlidir; depoya girmez.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const file = path.join(__dirname, '.oturum');
const key = (pass, salt) => crypto.pbkdf2Sync(pass, salt, 200000, 32, 'sha256');
function load(pass) {
  try {
    const b = fs.readFileSync(file), d = crypto.createDecipheriv('aes-256-gcm', key(pass, b.subarray(0, 16)), b.subarray(16, 28));
    d.setAuthTag(b.subarray(-16));
    return Buffer.concat([d.update(b.subarray(28, -16)), d.final()]).toString('utf8');
  } catch { return ''; }
}
function save(cookie, pass) {
  if (!cookie) return;
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(pass, salt), iv);
  fs.writeFileSync(file, Buffer.concat([salt, iv, c.update(cookie, 'utf8'), c.final(), c.getAuthTag()]));
}
module.exports = { load, save };
