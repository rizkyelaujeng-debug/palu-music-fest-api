const { buildSchema, graphql } = require("graphql");
const { bacaBody, bacaEvents, bacaTickets, kirimJSON, kirimError } = require("./utils");
const { bacaPengguna, wajibLogin, wajibRole } = require("./auth");
const { buatEvent, pesanTiket } = require("./restHandler");

const schema = buildSchema(`
  type Location {
    venueName: String!
    address: String!
  }

  type Ticket {
    id: Int!
    eventId: Int!
    userId: Int!
    buyerName: String!
    quantity: Int!
    totalPrice: Int!
    status: String!
    createdAt: String!
    event: Event
  }

  type Event {
    id: Int!
    title: String!
    category: String!
    date: String!
    price: Int!
    quota: Int!
    availableQuota: Int!
    location: Location!
    tickets: [Ticket!]!
  }

  type Query {
    events(category: String): [Event!]!
    event(id: Int!): Event
    tickets: [Ticket!]!
  }

  type Mutation {
    createEvent(
      title: String!
      category: String!
      date: String!
      price: Int!
      quota: Int!
      venueName: String!
      address: String
    ): Event!

    bookTicket(
      eventId: Int!
      buyerName: String!
      quantity: Int!
    ): Ticket!
  }
`);

function lengkapiEvent(event, allTickets) {
  return {
    ...event,
    tickets: () => allTickets.filter((t) => t.eventId === event.id)
  };
}

function lengkapiTicket(ticket, allEvents) {
  return {
    ...ticket,
    event: () => {
      const ev = allEvents.find((e) => e.id === ticket.eventId);
      return ev ? lengkapiEvent(ev, []) : null;
    }
  };
}

const resolver = {
  events: async ({ category }) => {
    let events = await bacaEvents();
    const tickets = await bacaTickets();
    if (category) {
      events = events.filter(
        (e) => e.category.toLowerCase() === category.toLowerCase()
      );
    }
    return events.map((ev) => lengkapiEvent(ev, tickets));
  },

  event: async ({ id }) => {
    const events = await bacaEvents();
    const tickets = await bacaTickets();
    const item = events.find((e) => e.id === id);
    if (!item) {
      throw new Error(`Event dengan id ${id} tidak ditemukan`);
    }
    return lengkapiEvent(item, tickets);
  },

  tickets: async (args, context) => {
    const pengguna = wajibLogin(context.pengguna);
    const events = await bacaEvents();
    let tickets = await bacaTickets();

    if (pengguna.role !== "admin") {
      tickets = tickets.filter((t) => t.userId === Number(pengguna.sub));
    }
    return tickets.map((t) => lengkapiTicket(t, events));
  },

  createEvent: async (args, context) => {
    wajibRole(context.pengguna, ["admin"]);
    const item = await buatEvent({
      title: args.title,
      category: args.category,
      date: args.date,
      price: args.price,
      quota: args.quota,
      location: {
        venueName: args.venueName,
        address: args.address
      }
    });
    return lengkapiEvent(item, []);
  },

  bookTicket: async (args, context) => {
    const tiket = await pesanTiket(
      {
        eventId: args.eventId,
        buyerName: args.buyerName,
        quantity: args.quantity
      },
      context.pengguna
    );
    const events = await bacaEvents();
    return lengkapiTicket(tiket, events);
  }
};

async function tanganiGraphQL(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return kirimError(res, 405, "Endpoint /graphql hanya menerima method POST");
  }

  const pengguna = bacaPengguna(req);
  const body = await bacaBody(req);

  if (!body || typeof body.query !== "string") {
    return kirimError(res, 400, "Body harus berupa JSON yang memiliki field query");
  }

  const hasil = await graphql({
    schema,
    source: body.query,
    rootValue: resolver,
    contextValue: { pengguna },
    variableValues: body.variables
  });

  // Jika ada error autentikasi/otorisasi (401/403) pada GraphQL, kirim status code yang sesuai
  if (hasil.errors && hasil.errors.length > 0) {
    const origErr = hasil.errors[0].originalError;
    if (origErr && (origErr.statusCode === 401 || origErr.statusCode === 403)) {
      return kirimJSON(res, origErr.statusCode, {
        error: origErr.message,
        errors: hasil.errors
      });
    }
  }

  return kirimJSON(res, 200, hasil);
}

module.exports = { tanganiGraphQL };
