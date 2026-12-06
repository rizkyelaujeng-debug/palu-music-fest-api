console.log("==========================================");
console.log("  PALU MUSIC & YOUTH FEST API — KELOMPOK 8");
console.log("==========================================");
console.log("  1. Adhysti Putri                  (F5512510017)");
console.log("  2. Mohammad Rizky Laudjeng        (F5512510019)");
console.log("  3. Teodorus Dwi Putra Sarungu     (F5512510029)");
console.log("  4. Retno Resya Dharma Putri M.    (F5512520038)");
console.log("  5. Fardan Yudhistira              (F5512520080)");
console.log("==========================================");

const http = require("http");
const { kirimError } = require("./src/utils");
const { periksaApiKey, tanganiLogin, tanganiProfilSaya } = require("./src/auth");
const { tanganiEvents, tanganiTickets } = require("./src/restHandler");
const { tanganiGraphQL } = require("./src/graphqlHandler");

const PORT = Number(process.env.PORT) || 3000;
const V1_SUNSET = "2027-06-30T00:00:00Z";

if (!process.env.TOKEN_SECRET) {
  console.error("TOKEN_SECRET belum diatur. Jalankan: node --env-file=.env server.js");
  process.exit(1);
}

async function router(req, res) {
  const url = new URL(req.url, "http://localhost");
  const segmen = url.pathname.split("/").filter(Boolean);

  // Semua request wajib menyertakan API key
  await periksaApiKey(req);

  if (segmen[0] === "login" && segmen.length === 1) {
    return tanganiLogin(req, res);
  }

  if (segmen[0] === "me" && segmen.length === 1) {
    return tanganiProfilSaya(req, res);
  }

  if (segmen[0] === "graphql" && segmen.length === 1) {
    return tanganiGraphQL(req, res);
  }

  // Versioning via URI (/v1/... atau /v2/...)
  const versi = segmen[0];
  if (versi !== "v1" && versi !== "v2") {
    return kirimError(
      res,
      404,
      "Endpoint tidak ditemukan. Gunakan awalan /v1 atau /v2 (misal /v2/events)"
    );
  }

  if (versi === "v1") {
    res.setHeader("Sunset", new Date(V1_SUNSET).toUTCString());
  }

  const alamat = segmen.slice(1);
  if (alamat[0] === "events" && alamat.length >= 1 && alamat.length <= 2) {
    return tanganiEvents(req, res, url, alamat, versi);
  }

  if (versi === "v2" && alamat[0] === "tickets" && alamat.length >= 1 && alamat.length <= 2) {
    return tanganiTickets(req, res, alamat);
  }

  return kirimError(res, 404, "Endpoint tidak ditemukan");
}

const server = http.createServer(async (req, res) => {
  console.log(`${new Date().toISOString()}  ${req.method} ${req.url}`);

  try {
    await router(req, res);
  } catch (err) {
    if (err.statusCode) {
      return kirimError(res, err.statusCode, err.message);
    }
    console.error("Internal error:", err);
    return kirimError(res, 500, "Terjadi kesalahan pada server");
  }
});

server.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
