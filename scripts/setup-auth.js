const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "..", "data");

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { salt, passwordHash };
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  const users = [
    {
      id: 1,
      username: "admin",
      fullName: "Panitia Palu Fest",
      role: "admin",
      ...hashPassword("panitia2026")
    },
    {
      id: 2,
      username: "pengunjung",
      fullName: "Adhysti Putri",
      role: "user",
      ...hashPassword("palufest2026")
    }
  ];

  const apiKeys = [
    {
      client: "Postman-Test-Client",
      key: "palufest-key-2026"
    },
    {
      client: "Console-Client-App",
      key: "console-palufest-2026"
    }
  ];

  await fs.writeFile(path.join(DATA_DIR, "users.json"), JSON.stringify(users, null, 2));
  await fs.writeFile(path.join(DATA_DIR, "api-keys.json"), JSON.stringify(apiKeys, null, 2));

  console.log("Berhasil membuat data/users.json dan data/api-keys.json.");
  console.log("Akun uji:");
  console.log("  - admin      / panitia2026  (role: admin)");
  console.log("  - pengunjung / palufest2026 (role: user)");
  console.log("API Key uji:");
  console.log("  - palufest-key-2026");
  console.log("  - console-palufest-2026");
}

main().catch((err) => {
  console.error("Gagal setup auth:", err);
  process.exit(1);
});
