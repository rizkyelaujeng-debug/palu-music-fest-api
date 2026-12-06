const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { DATA_DIR, buatError, bacaBody, kirimJSON, kirimError } = require("./utils");

const KEY_FILE = path.join(DATA_DIR, "api-keys.json");
const USER_FILE = path.join(DATA_DIR, "users.json");
const MASA_TOKEN = 3600; // 1 jam

function getSecret() {
  const secret = process.env.TOKEN_SECRET;
  if (!secret) {
    throw new Error("TOKEN_SECRET belum diatur di .env");
  }
  return secret;
}

function samaAman(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function passwordCocok(password, user) {
  const hash = crypto.scryptSync(password, user.salt, 32).toString("hex");
  return samaAman(hash, user.passwordHash);
}

function keBase64Url(data) {
  return Buffer.from(JSON.stringify(data)).toString("base64url");
}

function tandaTangan(teks) {
  return crypto
    .createHmac("sha256", getSecret())
    .update(teks)
    .digest("base64url");
}

function buatToken(user) {
  const header = keBase64Url({ alg: "HS256", typ: "JWT" });
  const payload = keBase64Url({
    sub: String(user.id),
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + MASA_TOKEN
  });
  const ttd = tandaTangan(`${header}.${payload}`);
  return `${header}.${payload}.${ttd}`;
}

function bacaToken(token) {
  const bagian = token.split(".");
  if (bagian.length !== 3) {
    throw buatError(401, "Format token tidak valid");
  }

  const [header, payload, ttd] = bagian;
  if (!samaAman(ttd, tandaTangan(`${header}.${payload}`))) {
    throw buatError(401, "Tanda tangan token tidak cocok");
  }

  const isi = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (isi.exp < Math.floor(Date.now() / 1000)) {
    throw buatError(401, "Token sudah kedaluwarsa, silakan login kembali");
  }

  return isi;
}

async function periksaApiKey(req) {
  const kunci = req.headers["x-api-key"];
  if (!kunci) {
    throw buatError(401, "API key tidak disertakan. Kirim melalui header x-api-key");
  }

  const isi = await fs.readFile(KEY_FILE, "utf8");
  const pemilik = JSON.parse(isi).find((k) => k.key === kunci);
  if (!pemilik) {
    throw buatError(401, "API key tidak dikenal");
  }
  return pemilik;
}

function bacaPengguna(req) {
  const nilai = req.headers["authorization"];
  if (!nilai || !nilai.startsWith("Bearer ")) {
    return null;
  }
  return bacaToken(nilai.slice(7));
}

function wajibLogin(pengguna) {
  if (!pengguna) {
    throw buatError(401, "Anda belum login. Kirim token melalui header Authorization: Bearer <token>");
  }
  return pengguna;
}

function wajibRole(pengguna, roleYangBoleh) {
  wajibLogin(pengguna);
  if (!roleYangBoleh.includes(pengguna.role)) {
    throw buatError(403, `Role '${pengguna.role}' tidak berhak melakukan tindakan ini`);
  }
  return pengguna;
}

async function tanganiLogin(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return kirimError(res, 405, "Endpoint /login hanya menerima method POST");
  }

  const body = await bacaBody(req);
  if (!body || typeof body.username !== "string" || typeof body.password !== "string") {
    return kirimError(res, 400, "Body wajib memuat username dan password");
  }

  const isi = await fs.readFile(USER_FILE, "utf8");
  const users = JSON.parse(isi);
  const user = users.find((u) => u.username === body.username.trim());

  if (!user || !passwordCocok(body.password, user)) {
    return kirimError(res, 401, "Username atau password salah");
  }

  const token = buatToken(user);
  kirimJSON(res, 200, {
    token,
    tokenType: "Bearer",
    expiresIn: MASA_TOKEN,
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role
    }
  });
}

function tanganiProfilSaya(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return kirimError(res, 405, "Endpoint /me hanya menerima method GET");
  }

  const pengguna = wajibLogin(bacaPengguna(req));
  kirimJSON(res, 200, {
    id: Number(pengguna.sub),
    username: pengguna.username,
    fullName: pengguna.fullName,
    role: pengguna.role
  });
}

module.exports = {
  periksaApiKey,
  bacaPengguna,
  wajibLogin,
  wajibRole,
  tanganiLogin,
  tanganiProfilSaya
};
