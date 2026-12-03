const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const crypto = require("crypto");

dotenv.config();

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ADMIN SETTINGS

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const JWT_SECRET = process.env.JWT_SECRET;

// TOKEN FUNCTIONS

function createToken(email) {
    const payload = Buffer.from(JSON.stringify({
        email,
        expires: Date.now() + 24 * 60 * 60 * 1000
    })).toString("base64url");

    const signature = crypto
        .createHmac("sha256", JWT_SECRET)
        .update(payload)
        .digest("base64url");

    return payload + "." + signature;
}

function verifyToken(token) {
    try {
        const parts = token.split(".");

        if (parts.length !== 2) return null;

        const [payload, signature] = parts;

        const expected = crypto
            .createHmac("sha256", JWT_SECRET)
            .update(payload)
            .digest("base64url");

        const a = Buffer.from(signature);
        const b = Buffer.from(expected);

        if (a.length !== b.length ||
            !crypto.timingSafeEqual(a, b)) {
            return null;
        }

        const data = JSON.parse(
            Buffer.from(payload, "base64url").toString()
        );

        if (data.expires < Date.now()) return null;

        if (data.email !== ADMIN_EMAIL) return null;

        return data;

    } catch {
        return null;
    }
}

// AUTHENTICATION MIDDLEWARE

function authenticate(req, res, next) {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({
            message: "Please login first"
        });
    }

    const token = header.split(" ")[1];
    const user = verifyToken(token);

    if (!user) {
        return res.status(401).json({
            message: "Session expired. Please login again."
        });
    }

    req.user = user;
    next();
}

// DATABASE SCHEMAS

const venueSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    location: {
        type: String,
        required: true,
        trim: true
    },
    capacity: {
        type: Number,
        required: true
    }
});

const registrationSchema = new mongoose.Schema({
    name: String,
    email: String,
    registeredAt: {
        type: Date,
        default: Date.now
    }
});

const eventSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    category: String,
    date: {
        type: Date,
        required: true
    },
    venue: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Venue",
        required: true
    },
    capacity: {
        type: Number,
        required: true
    },
    price: {
        type: Number,
        default: 0
    },
    description: String,
    registrations: [registrationSchema]
});

const Venue = mongoose.model("Venue", venueSchema);
const Event = mongoose.model("Event", eventSchema);

// EVENT RESPONSE FORMAT

function formatEvent(event) {
    return {
        _id: event._id,
        title: event.title,
        category: event.category,
        date: event.date,
        venue: event.venue ? event.venue.name : "",
        venueId: event.venue ? event.venue._id : null,
        capacity: event.capacity,
        ticketPrice: event.price,
        description: event.description,
        registered: event.registrations.length
    };
}

// LOGIN

app.post("/api/login", (req, res) => {
    const { email, password } = req.body;

    if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !JWT_SECRET) {
        return res.status(500).json({
            message: "Admin login settings are missing in .env"
        });
    }

    if (
        email !== ADMIN_EMAIL ||
        password !== ADMIN_PASSWORD
    ) {
        return res.status(401).json({
            message: "Incorrect email or password"
        });
    }

    const token = createToken(email);

    res.json({
        message: "Login successful",
        token,
        email
    });
});

// VERIFY LOGIN

app.get("/api/verify", authenticate, (req, res) => {
    res.json({
        valid: true,
        email: req.user.email
    });
});

// GET EVENTS

app.get("/api/events", authenticate, async (req, res) => {
    try {
        const events = await Event.find()
            .populate("venue")
            .sort({ date: 1 });

        res.json(events.map(event => ({
            ...formatEvent(event),
            registrations: event.registrations
        })));

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// CREATE EVENT

app.post("/api/events", authenticate, async (req, res) => {
    try {
        const {
            title,
            category,
            date,
            venue,
            venueId,
            capacity,
            ticketPrice,
            description
        } = req.body;

        const price = Number(ticketPrice ?? req.body.price);

        if (
            !title ||
            !category ||
            !date ||
            (!venue && !venueId) ||
            !Number.isInteger(Number(capacity)) ||
            Number(capacity) < 1 ||
            !Number.isFinite(price) ||
            price < 0
        ) {
            return res.status(400).json({
                message: "Please enter valid event information"
            });
        }

        const venueExists = venueId
            ? await Venue.findById(venueId)
            : await Venue.findOne({ name: venue });

        if (!venueExists) {
            return res.status(400).json({
                message: "Please select a valid venue"
            });
        }

        const event = await Event.create({
            title,
            category,
            date,
            venue: venueExists._id,
            capacity: Number(capacity),
            price,
            description
        });

        const savedEvent = await Event.findById(event._id)
            .populate("venue");

        res.status(201).json({
            message: "Event created successfully",
            event: formatEvent(savedEvent)
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// UPDATE EVENT

app.put("/api/events/:id", authenticate, async (req, res) => {
    try {
        const {
            title,
            category,
            date,
            venue,
            venueId,
            capacity,
            ticketPrice,
            description
        } = req.body;

        const price = Number(ticketPrice ?? req.body.price);

        const event = await Event.findById(req.params.id);

        if (!event) {
            return res.status(404).json({
                message: "Event not found"
            });
        }

        if (
            !title ||
            !category ||
            !date ||
            (!venue && !venueId) ||
            !Number.isInteger(Number(capacity)) ||
            Number(capacity) < event.registrations.length ||
            !Number.isFinite(price) ||
            price < 0
        ) {
            return res.status(400).json({
                message: "Invalid event information"
            });
        }

        const venueExists = venueId
            ? await Venue.findById(venueId)
            : await Venue.findOne({ name: venue });

        if (!venueExists) {
            return res.status(400).json({
                message: "Invalid venue"
            });
        }

        event.title = title;
        event.category = category;
        event.date = date;
        event.venue = venueExists._id;
        event.capacity = Number(capacity);
        event.price = price;
        event.description = description;

        await event.save();

        res.json({
            message: "Event updated successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// DELETE EVENT

app.delete("/api/events/:id", authenticate, async (req, res) => {
    try {
        const event = await Event.findByIdAndDelete(req.params.id);

        if (!event) {
            return res.status(404).json({
                message: "Event not found"
            });
        }

        res.json({
            message: "Event deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// GET VENUES

app.get("/api/venues", authenticate, async (req, res) => {
    try {
        const venues = await Venue.find();
        res.json(venues);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// CREATE VENUE

app.post("/api/venues", authenticate, async (req, res) => {
    try {
        const { name, location, capacity } = req.body;

        if (
            !name ||
            !location ||
            !Number.isInteger(Number(capacity)) ||
            Number(capacity) < 1
        ) {
            return res.status(400).json({
                message: "Please enter valid venue information"
            });
        }

        const venue = await Venue.create({
            name,
            location,
            capacity: Number(capacity)
        });

        res.status(201).json({
            message: "Venue added successfully",
            venue
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// DELETE VENUE

app.delete("/api/venues/:id", authenticate, async (req, res) => {
    try {
        const venue = await Venue.findById(req.params.id);

        if (!venue) {
            return res.status(404).json({
                message: "Venue not found"
            });
        }

        const used = await Event.exists({
            venue: venue._id
        });

        if (used) {
            return res.status(400).json({
                message: "This venue is being used by an event"
            });
        }

        await venue.deleteOne();

        res.json({
            message: "Venue deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// REGISTER ATTENDEE

app.post("/api/events/:id/register", async (req, res) => {
    try {
        const { name, email } = req.body;

        if (
            !name ||
            !email ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            return res.status(400).json({
                message: "Enter a valid name and email"
            });
        }

        const event = await Event.findById(req.params.id);

        if (!event) {
            return res.status(404).json({
                message: "Event not found"
            });
        }

        if (new Date(event.date) < new Date(new Date().setHours(0, 0, 0, 0))) {
            return res.status(400).json({
                message: "Registration for this event is closed"
            });
        }

        if (event.registrations.length >= event.capacity) {
            return res.status(400).json({
                message: "Event is full"
            });
        }

        const alreadyRegistered = event.registrations.some(
            person => person.email.toLowerCase() === email.trim().toLowerCase()
        );

        if (alreadyRegistered) {
            return res.status(400).json({
                message: "This email is already registered"
            });
        }

        event.registrations.push({
            name: name.trim(),
            email: email.trim().toLowerCase()
        });

        await event.save();

        res.status(201).json({
            message: "Registration successful"
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// CANCEL REGISTRATION

app.delete(
    "/api/events/:eventId/register/:registrationId",
    async (req, res) => {
        try {
            const event = await Event.findById(req.params.eventId);

            if (!event) {
                return res.status(404).json({
                    message: "Event not found"
                });
            }

            const registration = event.registrations.id(
                req.params.registrationId
            );

            if (!registration) {
                return res.status(404).json({
                    message: "Registration not found"
                });
            }

            registration.deleteOne();

            await event.save();

            res.json({
                message: "Registration cancelled"
            });

        } catch (error) {
            res.status(500).json({
                message: error.message
            });
        }
    }
);

// RESET EVENTS

app.delete("/api/reset", authenticate, async (req, res) => {
    try {
        await Event.deleteMany({});

        res.json({
            message: "All events deleted"
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// ==============================
// STUDENT ACCOUNTS (NEW)
// ==============================

const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    salt: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model("User", userSchema);

function hashPassword(password, salt) {
    return crypto.scryptSync(password, salt, 64).toString("hex");
}

function createUserToken(user) {
    const payload = Buffer.from(JSON.stringify({
        role: "student",
        id: user._id,
        expires: Date.now() + 24 * 60 * 60 * 1000
    })).toString("base64url");

    const signature = crypto
        .createHmac("sha256", JWT_SECRET)
        .update(payload)
        .digest("base64url");

    return payload + "." + signature;
}

function verifyUserToken(token) {
    try {
        const [payload, signature] = token.split(".");

        const expected = crypto
            .createHmac("sha256", JWT_SECRET)
            .update(payload)
            .digest("base64url");

        const a = Buffer.from(signature);
        const b = Buffer.from(expected);

        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

        const data = JSON.parse(Buffer.from(payload, "base64url").toString());

        if (data.role !== "student" || data.expires < Date.now()) return null;

        return data;

    } catch {
        return null;
    }
}

async function authenticateUser(req, res, next) {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Please login first" });
    }

    const data = verifyUserToken(header.split(" ")[1]);
    const user = data ? await User.findById(data.id) : null;

    if (!user) {
        return res.status(401).json({
            message: "Session expired. Please login again."
        });
    }

    req.student = user;
    next();
}

// STUDENT SIGN UP

app.post("/api/users/signup", async (req, res) => {
    try {
        const name = String(req.body.name || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                message: "Enter a valid name and email"
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters"
            });
        }

        if (await User.exists({ email })) {
            return res.status(400).json({
                message: "This email already has an account"
            });
        }

        const salt = crypto.randomBytes(16).toString("hex");

        const user = await User.create({
            name,
            email,
            salt,
            passwordHash: hashPassword(password, salt)
        });

        res.status(201).json({
            message: "Account created",
            token: createUserToken(user),
            name: user.name,
            email: user.email
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// STUDENT LOGIN

app.post("/api/users/login", async (req, res) => {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        const user = await User.findOne({ email });

        const valid = user && crypto.timingSafeEqual(
            Buffer.from(hashPassword(password, user.salt), "hex"),
            Buffer.from(user.passwordHash, "hex")
        );

        if (!valid) {
            return res.status(401).json({
                message: "Incorrect email or password"
            });
        }

        res.json({
            message: "Login successful",
            token: createUserToken(user),
            name: user.name,
            email: user.email
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// CURRENT STUDENT

app.get("/api/users/me", authenticateUser, (req, res) => {
    res.json({ name: req.student.name, email: req.student.email });
});

// EVENTS FOR STUDENTS (no admin login needed)

app.get("/api/public/events", async (req, res) => {
    try {
        const events = await Event.find()
            .populate("venue")
            .sort({ date: 1 });

        res.json(events.map(formatEvent));

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// STUDENT'S OWN REGISTRATIONS

app.get("/api/users/me/registrations", authenticateUser, async (req, res) => {
    try {
        const events = await Event.find({
            "registrations.email": req.student.email
        }).populate("venue").sort({ date: 1 });

        res.json(events.map(event => {
            const mine = event.registrations.find(
                person => person.email === req.student.email
            );

            return {
                ...formatEvent(event),
                registrationId: mine._id,
                registeredAt: mine.registeredAt
            };
        }));

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// STUDENT CANCELS OWN REGISTRATION

app.delete("/api/users/me/registrations/:eventId", authenticateUser, async (req, res) => {
    try {
        const event = await Event.findById(req.params.eventId);

        if (!event) {
            return res.status(404).json({ message: "Event not found" });
        }

        const mine = event.registrations.find(
            person => person.email === req.student.email
        );

        if (!mine) {
            return res.status(404).json({ message: "Registration not found" });
        }

        mine.deleteOne();
        await event.save();

        res.json({ message: "Registration cancelled" });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// UNKNOWN API ROUTES

app.use("/api", (req, res) => {
    res.status(404).json({
        message: "API route not found"
    });
});

// DATABASE CONNECTION

async function startServer() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB Connected Successfully");

        const venueCount = await Venue.countDocuments();

        if (venueCount === 0) {
            await Venue.insertMany([
                {
                    name: "Grand Hall",
                    location: "Dhaka",
                    capacity: 500
                },
                {
                    name: "Tech Hub Auditorium",
                    location: "Chattogram",
                    capacity: 300
                },
                {
                    name: "Riverside Park",
                    location: "Dhaka",
                    capacity: 1000
                }
            ]);

            console.log("Default venues created");
        }

        const PORT = process.env.PORT || 3000;

        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });

    } catch (error) {
        console.log("Server Error:", error.message);
    }
}

startServer();