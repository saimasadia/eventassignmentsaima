const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config();

const app = express();

app.use(express.json());

app.use(express.static(path.join(__dirname, "public")));


mongoose.connect(process.env.MONGO_URI)
.then(() => {
    console.log("MongoDB Connected Successfully");
    startServer();
})
.catch(error => {
    console.log("MongoDB Connection Error:", error.message);
});


const venueSchema = new mongoose.Schema({

    name: {
        type: String,
        required: true
    },

    location: {
        type: String,
        required: true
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


async function startServer() {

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


    // GET ALL EVENTS

    app.get("/api/events", async (req, res) => {

        try {

            const events = await Event.find()
                .populate("venue")
                .sort({ date: 1 });

            res.json(events);

        } catch (error) {

            res.status(500).json({
                message: error.message
            });

        }

    });


    // CREATE EVENT

    app.post("/api/events", async (req, res) => {

        try {

            const {
                title,
                category,
                date,
                venue,
                capacity,
                price,
                description
            } = req.body;

            if (!title || !category || !date || !venue ||
                !Number.isInteger(capacity) || capacity < 1 ||
                !Number.isFinite(price) || price < 0) {

                return res.status(400).json({
                    message: "Please enter valid event information"
                });

            }

            const venueExists = await Venue.findById(venue);

            if (!venueExists) {

                return res.status(400).json({
                    message: "Please select a valid venue"
                });

            }

            const event = await Event.create({

                title,
                category,
                date,
                venue,
                capacity,
                price,
                description

            });

            res.status(201).json({
                message: "Event created successfully",
                event
            });

        } catch (error) {

            res.status(500).json({
                message: error.message
            });

        }

    });


    // UPDATE EVENT

    app.put("/api/events/:id", async (req, res) => {

        try {

            const event = await Event.findById(req.params.id);

            if (!event) {

                return res.status(404).json({
                    message: "Event not found"
                });

            }

            const {
                title,
                category,
                date,
                venue,
                capacity,
                price,
                description
            } = req.body;

            if (!title || !category || !date || !venue ||
                !Number.isInteger(capacity) || capacity < event.registrations.length ||
                !Number.isFinite(price) || price < 0) {

                return res.status(400).json({
                    message: "Invalid event information or capacity is below registrations"
                });

            }

            if (!await Venue.findById(venue)) {

                return res.status(400).json({
                    message: "Invalid venue"
                });

            }

            event.title = title;
            event.category = category;
            event.date = date;
            event.venue = venue;
            event.capacity = capacity;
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

    app.delete("/api/events/:id", async (req, res) => {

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


    // REGISTER ATTENDEE

    app.post("/api/events/:id/register", async (req, res) => {

        try {

            const { name, email } = req.body;

            if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {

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

    app.delete("/api/events/:eventId/register/:registrationId", async (req, res) => {

        try {

            const event = await Event.findById(req.params.eventId);

            if (!event) {

                return res.status(404).json({
                    message: "Event not found"
                });

            }

            const registration = event.registrations.id(req.params.registrationId);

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

    });


    // GET ALL VENUES

    app.get("/api/venues", async (req, res) => {

        try {

            const venues = await Venue.find();

            res.json(venues);

        } catch (error) {

            res.status(500).json({
                message: error.message
            });

        }

    });


    // RESET EVENTS

    app.delete("/api/reset", async (req, res) => {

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


    const PORT = process.env.PORT || 3000;

    app.listen(PORT, () => {

        console.log(`Server running at http://localhost:${PORT}`);

    });

}