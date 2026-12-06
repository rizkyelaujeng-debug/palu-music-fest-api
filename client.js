const readline = require("readline/promises");
const { stdin: input, stdout: output } = require("process");

const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;
const API_KEY = "console-palufest-2026";
let authToken = null;
let currentUser = null;

async function panggilAPI(path, method = "GET", body = null) {
  const headers = {
    "x-api-key": API_KEY
  };

  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  return { status: res.status, headers: res.headers, data };
}

async function bacaInputEvent(rl) {
  const title = await rl.question("Judul Konser: ");
  const category = await rl.question("Kategori (misal Musik Indie/Akustik): ");
  const date = await rl.question("Tanggal (YYYY-MM-DD): ");
  const price = Number(await rl.question("Harga Tiket (Rp): "));
  const quota = Number(await rl.question("Kuota Total: "));
  const venueName = await rl.question("Nama Venue (misal Taman GOR Palu): ");
  const address = await rl.question("Alamat Venue: ");

  return {
    title,
    category,
    date,
    price,
    quota,
    location: { venueName, address }
  };
}

async function main() {
  const rl = readline.createInterface({ input, output });
  console.log("=== CLIENT CONSOLE: PALU MUSIC & YOUTH FEST API ===");

  try {
    let jalan = true;
    while (jalan) {
      console.log("\nStatus Login:", currentUser ? `${currentUser.username} (${currentUser.role})` : "Belum login");
      console.log("1. Login");
      console.log("2. Lihat Daftar Konser (/v2/events)");
      console.log("3. Lihat Detail Konser + Lokasi & Cuaca (/v2/events/:id)");
      console.log("4. Lihat Daftar Konser Versi Lama (/v1/events)");
      console.log("5. Pesan Tiket (/v2/tickets)");
      console.log("6. Lihat Tiket Saya (/v2/tickets)");
      console.log("7. Query GraphQL Events + Tickets");
      console.log("8. [Admin] Tambah Konser Baru (/v2/events)");
      console.log("9. [Admin] Ubah Konser (/v2/events/:id)");
      console.log("10. [Admin] Hapus Konser (/v2/events/:id)");
      console.log("11. Batalkan Tiket (/v2/tickets/:id)");
      console.log("0. Keluar");

      const pilih = (await rl.question("Pilih menu: ")).trim();

      if (pilih === "1") {
        const username = await rl.question("Username: ");
        const password = await rl.question("Password: ");
        const res = await panggilAPI("/login", "POST", { username, password });
        if (res.status === 200 && res.data?.token) {
          authToken = res.data.token;
          currentUser = res.data.user;
          console.log("Login berhasil! Token tersimpan.");
        } else {
          console.log(`Login gagal (${res.status}):`, res.data);
        }
      } else if (pilih === "2") {
        const res = await panggilAPI("/v2/events");
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "3") {
        const id = await rl.question("Masukkan ID konser: ");
        const res = await panggilAPI(`/v2/events/${id}`);
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "4") {
        const res = await panggilAPI("/v1/events");
        console.log(`Status ${res.status} | Sunset: ${res.headers.get("sunset")}`);
        console.log(JSON.stringify(res.data, null, 2));
      } else if (pilih === "5") {
        const eventId = Number(await rl.question("ID Konser: "));
        const buyerName = await rl.question("Nama Pembeli: ");
        const quantity = Number(await rl.question("Jumlah Tiket: "));
        const res = await panggilAPI("/v2/tickets", "POST", { eventId, buyerName, quantity });
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "6") {
        const res = await panggilAPI("/v2/tickets");
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "7") {
        const query = `
          query {
            events {
              id
              title
              availableQuota
              tickets {
                id
                buyerName
                quantity
              }
            }
          }
        `;
        const res = await panggilAPI("/graphql", "POST", { query });
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "8") {
        const body = await bacaInputEvent(rl);
        const res = await panggilAPI("/v2/events", "POST", body);
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "9") {
        const id = await rl.question("ID Konser yang akan diubah: ");
        const body = await bacaInputEvent(rl);
        const res = await panggilAPI(`/v2/events/${id}`, "PUT", body);
        console.log(`Status ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === "10") {
        const id = await rl.question("ID Konser yang akan dihapus: ");
        const res = await panggilAPI(`/v2/events/${id}`, "DELETE");
        console.log(`Status ${res.status}:`, res.data ?? "Konser berhasil dihapus (204 No Content)");
      } else if (pilih === "11") {
        const id = await rl.question("ID Tiket yang akan dibatalkan: ");
        const res = await panggilAPI(`/v2/tickets/${id}`, "DELETE");
        console.log(`Status ${res.status}:`, res.data ?? "Tiket berhasil dibatalkan & kuota dikembalikan (204 No Content)");
      } else if (pilih === "0") {
        jalan = false;
      } else {
        console.log("Menu tidak dikenal.");
      }
    }
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("Client error:", err.message);
});
