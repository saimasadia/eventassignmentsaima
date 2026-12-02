const API = "/api";

let events = [];
let venues = [];
let editingId = null;

const eventForm = document.getElementById("eventForm");
const eventGrid = document.getElementById("eventGrid");
const registerForm = document.getElementById("registerForm");

const eventTitle = document.getElementById("eventTitle");
const eventCategory = document.getElementById("eventCategory");
const eventDate = document.getElementById("eventDate");
const eventVenue = document.getElementById("eventVenue");
const eventCapacity = document.getElementById("eventCapacity");
const eventPrice = document.getElementById("eventPrice");
const eventDescription = document.getElementById("eventDescription");

const submitBtn = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");


async function apiRequest(url, options = {}) {

    const response = await fetch(API + url, {
        headers: {
            "Content-Type": "application/json"
        },
        ...options
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
}


function notify(message) {

    const toast = document.getElementById("toast");

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}


function escapeHTML(value = "") {

    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}


function formatDate(date) {

    return new Date(date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}


function getIcon(category) {

    const icons = {
        Conference: "💻",
        Workshop: "🛠️",
        Concert: "🎵",
        Seminar: "📚",
        Exhibition: "🎨",
        Sports: "⚽"
    };

    return icons[category] || "🎉";
}


async function loadData() {

    try {

        const data = await apiRequest("/events");

        events = data;

        const venueData = await apiRequest("/venues");

        venues = venueData;

        updateVenueOptions();
        displayEvents();
        updateStatistics();
        displayVenues();
        displayAttendees();

    } catch (error) {

        notify(error.message);

    }
}


function updateVenueOptions() {

    eventVenue.innerHTML = '<option value="">Select Venue</option>';

    venues.forEach(venue => {

        eventVenue.innerHTML += `
            <option value="${venue._id}">
                ${escapeHTML(venue.name)}
            </option>
        `;

    });

}


function updateStatistics() {

    const registrations = events.reduce(
        (total, event) => total + event.registrations.length, 0
    );

    const upcoming = events.filter(event =>
        new Date(event.date) >= new Date(new Date().setHours(0, 0, 0, 0))
    ).length;

    document.getElementById("totalEvents").textContent = events.length;

    document.getElementById("totalRegistrations").textContent = registrations;

    document.getElementById("upcomingEvents").textContent = upcoming;

    document.getElementById("totalVenues").textContent = venues.length;

}


function displayEvents() {

    eventGrid.innerHTML = "";

    if (events.length === 0) {

        eventGrid.innerHTML = "<p>No events available. Create your first event!</p>";

        return;
    }

    events.forEach(event => {

        const registered = event.registrations.length;

        const percentage = Math.min(
            (registered / event.capacity) * 100, 100
        );

        const card = document.createElement("div");

        card.className = "event-card";

        card.innerHTML = `

            <div class="event-banner">

                ${getIcon(event.category)}

                <span class="event-date">
                    ${formatDate(event.date)}
                </span>

            </div>

            <div class="event-info">

                <h3>${escapeHTML(event.title)}</h3>

                <p>◆ ${escapeHTML(event.category)}</p>

                <p>📍 ${escapeHTML(event.venue.name)}</p>

                <p>♟ ${registered}/${event.capacity} registered</p>

                <div class="progress">
                    <div class="progress-fill"
                    style="width:${percentage}%"></div>
                </div>

                <div class="event-bottom">

                    <span class="event-price">
                        ${Number(event.price) === 0
                            ? "Free"
                            : "$" + Number(event.price).toFixed(2)}
                    </span>

                    <div class="event-actions">

                        <button title="View"
                        onclick="viewEvent('${event._id}')">◉</button>

                        <button title="Edit"
                        onclick="editEvent('${event._id}')">✎</button>

                        <button title="Delete"
                        onclick="deleteEvent('${event._id}')">×</button>

                        <button title="Register"
                        onclick="openRegister('${event._id}')">+</button>

                    </div>

                </div>

            </div>

        `;

        eventGrid.appendChild(card);

    });

}


eventForm.addEventListener("submit", async function(e) {

    e.preventDefault();

    const eventData = {

        title: eventTitle.value.trim(),
        category: eventCategory.value,
        date: eventDate.value,
        venue: eventVenue.value,
        capacity: Number(eventCapacity.value),
        price: Number(eventPrice.value),
        description: eventDescription.value.trim()

    };

    try {

        if (editingId) {

            await apiRequest("/events/" + editingId, {
                method: "PUT",
                body: JSON.stringify(eventData)
            });

            notify("Event updated successfully!");

        } else {

            await apiRequest("/events", {
                method: "POST",
                body: JSON.stringify(eventData)
            });

            notify("Event created successfully!");

        }

        resetForm();
        await loadData();

    } catch (error) {

        notify(error.message);

    }

});


function editEvent(id) {

    const event = events.find(item => item._id === id);

    if (!event) return;

    editingId = id;

    eventTitle.value = event.title;
    eventCategory.value = event.category;

    eventDate.value = new Date(event.date).toISOString().split("T")[0];

    eventVenue.value = event.venue._id;

    eventCapacity.value = event.capacity;
    eventPrice.value = event.price;
    eventDescription.value = event.description || "";

    submitBtn.textContent = "Update Event";

    cancelEditBtn.classList.remove("hidden");

    document.getElementById("eventsSection").scrollIntoView({
        behavior: "smooth"
    });

}


cancelEditBtn.addEventListener("click", resetForm);


function resetForm() {

    eventForm.reset();

    editingId = null;

    submitBtn.textContent = "+ Create Event";

    cancelEditBtn.classList.add("hidden");

}


async function deleteEvent(id) {

    if (!confirm("Are you sure you want to delete this event?")) {
        return;
    }

    try {

        await apiRequest("/events/" + id, {
            method: "DELETE"
        });

        notify("Event deleted successfully!");

        await loadData();

    } catch (error) {

        notify(error.message);

    }

}


function viewEvent(id) {

    const event = events.find(item => item._id === id);

    if (!event) return;

    document.getElementById("detailContent").innerHTML = `

        <h2>${escapeHTML(event.title)}</h2>

        <p><b>Category:</b> ${escapeHTML(event.category)}</p>

        <p><b>Date:</b> ${formatDate(event.date)}</p>

        <p><b>Venue:</b> ${escapeHTML(event.venue.name)}</p>

        <p><b>Capacity:</b> ${event.capacity}</p>

        <p><b>Registered:</b> ${event.registrations.length}</p>

        <p><b>Ticket Price:</b> ${event.price === 0 ? "Free" : "$" + event.price}</p>

        <p><b>Description:</b> ${escapeHTML(event.description || "No description")}</p>

        <button class="create-btn full-btn"
        onclick="closeDetailModal();openRegister('${event._id}')">
            Register Now
        </button>

    `;

    document.getElementById("detailModal").classList.remove("hidden");

}


function closeDetailModal() {

    document.getElementById("detailModal").classList.add("hidden");

}


document.getElementById("closeDetail").addEventListener(
    "click", closeDetailModal
);


function openRegister(id) {

    const event = events.find(item => item._id === id);

    if (!event) return;

    if (event.registrations.length >= event.capacity) {

        notify("Sorry! This event is full.");

        return;
    }

    document.getElementById("registerEventId").value = id;

    document.getElementById("registerModal").classList.remove("hidden");

}


document.getElementById("closeRegister").addEventListener("click", () => {

    document.getElementById("registerModal").classList.add("hidden");

});


registerForm.addEventListener("submit", async function(e) {

    e.preventDefault();

    const id = document.getElementById("registerEventId").value;

    const attendee = {

        name: document.getElementById("attendeeName").value.trim(),

        email: document.getElementById("attendeeEmail").value.trim()

    };

    try {

        await apiRequest("/events/" + id + "/register", {
            method: "POST",
            body: JSON.stringify(attendee)
        });

        notify("Registration successful!");

        registerForm.reset();

        document.getElementById("registerModal").classList.add("hidden");

        await loadData();

    } catch (error) {

        notify(error.message);

    }

});


function displayAttendees() {

    const table = document.getElementById("attendeeTable");

    table.innerHTML = "";

    events.forEach(event => {

        event.registrations.forEach(attendee => {

            const row = document.createElement("tr");

            row.innerHTML = `

                <td>${escapeHTML(attendee.name)}</td>

                <td>${escapeHTML(attendee.email)}</td>

                <td>${escapeHTML(event.title)}</td>

                <td>${formatDate(attendee.registeredAt)}</td>

                <td>
                    <button onclick="cancelRegistration('${event._id}','${attendee._id}')">
                        Cancel
                    </button>
                </td>

            `;

            table.appendChild(row);

        });

    });

    if (table.innerHTML === "") {

        table.innerHTML = `
            <tr>
                <td colspan="5">No attendees registered yet.</td>
            </tr>
        `;

    }

}


async function cancelRegistration(eventId, attendeeId) {

    if (!confirm("Cancel this registration?")) return;

    try {

        await apiRequest(
            "/events/" + eventId + "/register/" + attendeeId,
            { method: "DELETE" }
        );

        notify("Registration cancelled!");

        await loadData();

    } catch (error) {

        notify(error.message);

    }

}


function displayVenues() {

    const grid = document.getElementById("venueGrid");

    grid.innerHTML = "";

    venues.forEach(venue => {

        const box = document.createElement("div");

        box.className = "venue-box";

        box.innerHTML = `

            <h3>📍 ${escapeHTML(venue.name)}</h3>

            <p>Location: ${escapeHTML(venue.location)}</p>

            <p>Capacity: ${venue.capacity} people</p>

        `;

        grid.appendChild(box);

    });

}


document.querySelectorAll(".tab").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll(".tab").forEach(tab => {
            tab.classList.remove("active");
        });

        button.classList.add("active");

        document.querySelectorAll("#eventsSection, #attendeesSection, #venuesSection")
            .forEach(section => section.classList.add("hidden"));

        document.getElementById(button.dataset.section)
            .classList.remove("hidden");

    });

});


document.getElementById("resetBtn").addEventListener("click", async () => {

    if (!confirm("Reset all events and registrations?")) return;

    try {

        await apiRequest("/reset", {
            method: "DELETE"
        });

        notify("All events and registrations deleted!");

        await loadData();

    } catch (error) {

        notify(error.message);

    }

});


loadData();