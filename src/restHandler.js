const {
  buatError,
  kirimJSON,
  kirimError,
  bacaBody,
  bacaEvents,
  simpanEvents,
  bacaTickets,
  simpanTickets
} = require("./utils");
const { bacaPengguna, wajibLogin, wajibRole } = require("./auth");
const { perkayaInfoVenue } = require("./publicApi");

// ---------- helper format versi ----------
function formatEventV1(item) {
  return {
    id: item.id,
    title: item.title,
    venue: item.location ? item.location.venueName : "Kota Palu",
    date: item.date,
    price: item.price
  };
}

// ---------- validasi & logika bersama (REST + GraphQL) ----------
function validasiEventInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw buatError(400, "Data event harus berupa object");
  }

  const wajibString = ["title", "category", "date"];
  for (const field of wajibString) {
    if (typeof input[field] !== "string" || input[field].trim() === "") {
      throw buatError(400, `Field wajib belum diisi atau tidak valid: ${field}`);
    }
  }

  const price = Number(input.price);
  const quota = Number(input.quota);
  if (!Number.isFinite(price) || price < 0) {
    throw buatError(400, "price harus berupa angka >= 0");
  }
  if (!Number.isInteger(quota) || quota < 1) {
    throw buatError(400, "quota harus berupa bilangan bulat >= 1");
  }

  if (
    !input.location ||
    typeof input.location !== "object" ||
    typeof input.location.venueName !== "string" ||
    input.location.venueName.trim() === ""
  ) {
    throw buatError(400, "location.venueName wajib diisi");
  }

  return {
    title: input.title.trim(),
    category: input.category.trim(),
    date: input.date.trim(),
    price,
    quota,
    location: {
      venueName: input.location.venueName.trim(),
      address:
        typeof input.location.address === "string" && input.location.address.trim() !== ""
          ? input.location.address.trim()
          : `${input.location.venueName.trim()}, Kota Palu, Sulawesi Tengah`
    }
  };
}

async function buatEvent(input) {
  const bersih = validasiEventInput(input);
  const events = await bacaEvents();
  const idBaru = events.length === 0 ? 1 : Math.max(...events.map((e) => e.id)) + 1;

  const item = {
    id: idBaru,
    title: bersih.title,
    category: bersih.category,
    date: bersih.date,
    price: bersih.price,
    quota: bersih.quota,
    availableQuota: bersih.quota,
    location: bersih.location
  };

  events.push(item);
  await simpanEvents(events);
  return item;
}

async function pesanTiket(input, pengguna) {
  wajibLogin(pengguna);

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw buatError(400, "Data pemesanan tiket harus berupa object");
  }

  const eventId = Number(input.eventId);
  const quantity = Number(input.quantity);

  if (!Number.isInteger(eventId) || eventId < 1) {
    throw buatError(400, "eventId harus berupa bilangan bulat positif");
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw buatError(400, "quantity minimal 1");
  }
  if (typeof input.buyerName !== "string" || input.buyerName.trim() === "") {
    throw buatError(400, "buyerName wajib diisi");
  }

  const events = await bacaEvents();
  const eventIndex = events.findIndex((e) => e.id === eventId);
  if (eventIndex === -1) {
    throw buatError(404, `Event dengan id ${eventId} tidak ditemukan`);
  }

  const targetEvent = events[eventIndex];
  if (targetEvent.availableQuota < quantity) {
    throw buatError(
      400,
      `Kuota tiket tidak mencukupi. Tersisa ${targetEvent.availableQuota} tiket`
    );
  }

  // Kurangi kuota tersedia
  targetEvent.availableQuota -= quantity;
  await simpanEvents(events);

  const tickets = await bacaTickets();
  const idBaru = tickets.length === 0 ? 1 : Math.max(...tickets.map((t) => t.id)) + 1;

  const tiketBaru = {
    id: idBaru,
    eventId,
    userId: Number(pengguna.sub),
    buyerName: input.buyerName.trim(),
    quantity,
    totalPrice: targetEvent.price * quantity,
    status: "CONFIRMED",
    createdAt: new Date().toISOString()
  };

  tickets.push(tiketBaru);
  await simpanTickets(tickets);
  return tiketBaru;
}

// ---------- handler REST: events ----------
async function tanganiEvents(req, res, url, alamat, versi) {
  // Koleksi: /v1/events atau /v2/events
  if (alamat.length === 1) {
    if (req.method === "GET") {
      let events = await bacaEvents();

      if (versi === "v2") {
        const kategori = url.searchParams.get("category");
        if (kategori) {
          events = events.filter(
            (e) => e.category.toLowerCase() === kategori.toLowerCase()
          );
        }
        return kirimJSON(res, 200, events);
      }

      return kirimJSON(res, 200, events.map(formatEventV1));
    }

    if (req.method === "POST") {
      if (versi === "v1") {
        return kirimError(
          res,
          400,
          "Versi v1 sudah deprecated dan hanya melayani GET. Gunakan /v2/events"
        );
      }

      wajibRole(bacaPengguna(req), ["admin"]);
      const body = await bacaBody(req);
      const item = await buatEvent(body);
      res.setHeader("Location", `/v2/events/${item.id}`);
      return kirimJSON(res, 201, item);
    }

    res.setHeader("Allow", versi === "v1" ? "GET" : "GET, POST");
    return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
  }

  // Item: /v1/events/:id atau /v2/events/:id
  const id = Number(alamat[1]);
  if (!Number.isInteger(id) || id < 1) {
    return kirimError(res, 400, "id event harus berupa bilangan bulat positif");
  }

  const events = await bacaEvents();
  const index = events.findIndex((e) => e.id === id);
  if (index === -1) {
    return kirimError(res, 404, `Event dengan id ${id} tidak ditemukan`);
  }

  if (req.method === "GET") {
    const item = events[index];
    if (versi === "v1") {
      return kirimJSON(res, 200, formatEventV1(item));
    }

    // Perkaya detail event v2 dengan 2 Public API (Nominatim + Open-Meteo)
    const infoEksternal = await perkayaInfoVenue(item.location.venueName);
    return kirimJSON(res, 200, {
      ...item,
      venueInfo: infoEksternal
    });
  }

  if (versi === "v1") {
    res.setHeader("Allow", "GET");
    return kirimError(
      res,
      405,
      "Versi v1 sudah deprecated dan hanya melayani GET. Gunakan /v2/events"
    );
  }

  if (req.method === "PUT") {
    wajibRole(bacaPengguna(req), ["admin"]);
    const body = await bacaBody(req);
    const bersih = validasiEventInput(body);

    const lama = events[index];
    const tiketTerjual = lama.quota - lama.availableQuota;
    if (bersih.quota < tiketTerjual) {
      return kirimError(
        res,
        400,
        `Quota baru tidak boleh lebih kecil dari tiket yang sudah terjual (${tiketTerjual})`
      );
    }

    events[index] = {
      id,
      ...bersih,
      availableQuota: bersih.quota - tiketTerjual
    };
    await simpanEvents(events);
    return kirimJSON(res, 200, events[index]);
  }

  if (req.method === "DELETE") {
    wajibRole(bacaPengguna(req), ["admin"]);
    events.splice(index, 1);
    await simpanEvents(events);
    res.writeHead(204);
    return res.end();
  }

  res.setHeader("Allow", "GET, PUT, DELETE");
  return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
}

// ---------- handler REST: tickets ----------
async function tanganiTickets(req, res, alamat) {
  const pengguna = wajibLogin(bacaPengguna(req));

  // Koleksi: /v2/tickets
  if (alamat.length === 1) {
    if (req.method === "GET") {
      const tickets = await bacaTickets();
      const hasil =
        pengguna.role === "admin"
          ? tickets
          : tickets.filter((t) => t.userId === Number(pengguna.sub));
      return kirimJSON(res, 200, hasil);
    }

    if (req.method === "POST") {
      const body = await bacaBody(req);
      const tiketBaru = await pesanTiket(body, pengguna);
      res.setHeader("Location", `/v2/tickets/${tiketBaru.id}`);
      return kirimJSON(res, 201, tiketBaru);
    }

    res.setHeader("Allow", "GET, POST");
    return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
  }

  // Item: /v2/tickets/:id
  const id = Number(alamat[1]);
  if (!Number.isInteger(id) || id < 1) {
    return kirimError(res, 400, "id tiket harus berupa bilangan bulat positif");
  }

  const tickets = await bacaTickets();
  const index = tickets.findIndex((t) => t.id === id);
  if (index === -1) {
    return kirimError(res, 404, `Tiket dengan id ${id} tidak ditemukan`);
  }

  const tiket = tickets[index];
  if (pengguna.role !== "admin" && tiket.userId !== Number(pengguna.sub)) {
    return kirimError(res, 403, "Anda tidak berhak mengakses tiket milik pengguna lain");
  }

  if (req.method === "GET") {
    const events = await bacaEvents();
    const eventTerkait = events.find((e) => e.id === tiket.eventId) || null;
    return kirimJSON(res, 200, {
      ...tiket,
      event: eventTerkait
    });
  }

  if (req.method === "DELETE") {
    // Kembalikan kuota ke event terkait
    const events = await bacaEvents();
    const ev = events.find((e) => e.id === tiket.eventId);
    if (ev) {
      ev.availableQuota = Math.min(ev.quota, ev.availableQuota + tiket.quantity);
      await simpanEvents(events);
    }

    tickets.splice(index, 1);
    await simpanTickets(tickets);
    res.writeHead(204);
    return res.end();
  }

  res.setHeader("Allow", "GET, DELETE");
  return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
}

module.exports = {
  buatEvent,
  pesanTiket,
  tanganiEvents,
  tanganiTickets
};
