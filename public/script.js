const API = "/api";

let token = localStorage.getItem("eventhubToken");

let events = [];
let venues = [];

const $ = id => document.getElementById(id);


// NOTIFICATION

function showToast(message) {

    const toast = $("toast");

    toast.textContent = message;

    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);

}


// API REQUEST

async function request(url, method = "GET", data = null) {

    const options = {

        method: method,

        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token
        }

    };

    if (data) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(API + url, options);

    const result = await response.json();

    if (!response.ok) {

        if (response.status === 401) {
            logout(false);
        }

        throw new Error(result.message || "Something went wrong");

    }

    return result;

}


// SHOW DASHBOARD

function showDashboard() {

    $("dashboardContent").classList.remove("hidden");

    $("loginBtn").classList.add("hidden");

    $("logoutBtn").classList.remove("hidden");

    $("adminEmail").textContent =
        localStorage.getItem("adminEmail") || "Admin";

}


// HIDE DASHBOARD

function hideDashboard() {

    $("dashboardContent").classList.add("hidden");

    $("loginBtn").classList.remove("hidden");

    $("logoutBtn").classList.add("hidden");

    $("adminEmail").textContent = "";

}


// OPEN LOGIN

$("loginBtn").addEventListener("click", function() {

    $("loginModal").classList.remove("hidden");

});


// CLOSE LOGIN

$("closeLogin").addEventListener("click", function() {

    $("loginModal").classList.add("hidden");

});


// LOGIN

$("loginForm").addEventListener("submit", async function(e) {

    e.preventDefault();

    const email = $("loginEmail").value.trim();

    const password = $("loginPassword").value;

    try {

        const response = await fetch(API + "/login", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                email,
                password
            })

        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Login failed");
        }

        token = data.token;

        localStorage.setItem("eventhubToken", token);

        localStorage.setItem("adminEmail", data.email);

        $("loginModal").classList.add("hidden");

        $("loginForm").reset();

        showDashboard();

        await loadDashboard();

        showToast("Login successful!");

    }

    catch (error) {

        showToast(error.message);

    }

});


// LOGOUT

function logout(showMessage = true) {

    localStorage.removeItem("eventhubToken");

    localStorage.removeItem("adminEmail");

    token = null;

    events = [];

    venues = [];

    hideDashboard();

    $("eventGrid").innerHTML = "";

    $("venueGrid").innerHTML = "";

    $("totalEvents").textContent = "0";

    $("totalRegistrations").textContent = "0";

    $("upcomingEvents").textContent = "0";

    $("totalVenues").textContent = "0";

    if (showMessage) {
        showToast("Logged out successfully!");
    }

}

$("logoutBtn").addEventListener("click", function() {

    logout();

});


// CHECK LOGIN

async function checkLogin() {

    if (!token) {

        hideDashboard();

        return;

    }

    try {

        await request("/verify");

        showDashboard();

        await loadDashboard();

    }

    catch (error) {

        logout(false);

    }

}


// LOAD DASHBOARD

async function loadDashboard() {

    await Promise.all([
        loadEvents(),
        loadVenues()
    ]);

    updateStatistics();

}


// LOAD EVENTS

async function loadEvents() {

    events = await request("/events");

    renderEvents();

}


// LOAD VENUES

async function loadVenues() {

    venues = await request("/venues");

    renderVenues();

    updateVenueOptions();

}


// STATISTICS

function updateStatistics() {

    $("totalEvents").textContent = events.length;

    const registrations = events.reduce(
        (sum, event) => sum + (event.registered || 0),
        0
    );

    $("totalRegistrations").textContent = registrations;

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const upcoming = events.filter(event => {
        return new Date(event.date) >= today;
    });

    $("upcomingEvents").textContent = upcoming.length;

    $("totalVenues").textContent = venues.length;

}


// CATEGORY ICON

function getIcon(category) {

    const icons = {

        Conference: "🎤",
        Workshop: "🛠️",
        Concert: "🎵",
        Seminar: "📚",
        Festival: "🎉",
        Other: "🎪"

    };

    return icons[category] || "🎪";

}


// SAFE HTML

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, character => {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];

    });

}


// RENDER EVENTS

function renderEvents() {

    const grid = $("eventGrid");

    grid.innerHTML = "";

    if (events.length === 0) {

        grid.innerHTML = "<p>No events available. Create your first event!</p>";

        return;

    }

    events.forEach(event => {

        const percentage = event.capacity > 0
            ? Math.min(100, (event.registered / event.capacity) * 100)
            : 0;

        const date = new Date(event.date).toLocaleDateString("en-GB");

        const card = document.createElement("div");

        card.className = "event-card";

        card.innerHTML = `

            <div class="event-banner">

                ${getIcon(event.category)}

                <span class="event-date">${date}</span>

            </div>

            <div class="event-info">

                <h3></h3>

                <p>🏷️ ${escapeHTML(event.category || "Other")}</p>

                <p>📍 ${escapeHTML(event.venue || "Not specified")}</p>

                <p>👥 ${event.registered || 0}/${event.capacity} registered</p>

                <div class="progress">

                    <div class="progress-fill"
                        style="width:${percentage}%">
                    </div>

                </div>

                <div class="event-bottom">

                    <span class="event-price">

                        ${Number(event.ticketPrice) === 0
                            ? "Free"
                            : Number(event.ticketPrice).toLocaleString("en-BD") + " BDT"}

                    </span>

                    <div class="event-actions">

                        <button data-action="view"
                            data-id="${event._id}">◉</button>

                        <button data-action="edit"
                            data-id="${event._id}">✎</button>

                        <button data-action="delete"
                            data-id="${event._id}">×</button>

                    </div>

                </div>

            </div>

        `;

        card.querySelector("h3").textContent = event.title;

        grid.appendChild(card);

    });

}


// EVENT BUTTONS

$("eventGrid").addEventListener("click", async function(e) {

    const button = e.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;

    const action = button.dataset.action;

    const event = events.find(item => item._id === id);

    if (!event) return;

    if (action === "view") {

        viewEvent(event);

    }

    if (action === "edit") {

        editEvent(event);

    }

    if (action === "delete") {

        if (confirm("Are you sure you want to delete this event?")) {

            try {

                await request("/events/" + id, "DELETE");

                await loadDashboard();

                showToast("Event deleted successfully!");

            }

            catch (error) {

                showToast(error.message);

            }

        }

    }

});


// CREATE OR UPDATE EVENT

$("eventForm").addEventListener("submit", async function(e) {

    e.preventDefault();

    const id = $("eventId").value;

    const eventData = {

        title: $("eventTitle").value.trim(),

        category: $("eventCategory").value,

        date: $("eventDate").value,

        venue: $("eventVenue").value,

        capacity: Number($("eventCapacity").value),

        ticketPrice: Number($("ticketPrice").value),

        description: $("eventDescription").value

    };

    if (eventData.capacity < 1 || eventData.ticketPrice < 0) {

        showToast("Please enter valid numbers");

        return;

    }

    try {

        if (id) {

            await request("/events/" + id, "PUT", eventData);

            showToast("Event updated successfully!");

        }

        else {

            await request("/events", "POST", eventData);

            showToast("Event created successfully!");

        }

        resetEventForm();

        await loadDashboard();

    }

    catch (error) {

        showToast(error.message);

    }

});


// EDIT EVENT

function editEvent(event) {

    $("eventId").value = event._id;

    $("eventTitle").value = event.title;

    $("eventCategory").value = event.category || "Other";

    $("eventDate").value =
        new Date(event.date).toISOString().split("T")[0];

    $("eventCapacity").value = event.capacity;

    $("ticketPrice").value = event.ticketPrice || 0;

    $("eventDescription").value = event.description || "";

    $("eventVenue").value = event.venue || "";

    $("submitEvent").textContent = "Update Event";

    $("cancelEdit").classList.remove("hidden");

    $("eventsSection").scrollIntoView({
        behavior: "smooth"
    });

}


// RESET EVENT FORM

function resetEventForm() {

    $("eventForm").reset();

    $("eventId").value = "";

    $("submitEvent").textContent = "+ Create Event";

    $("cancelEdit").classList.add("hidden");

}

$("cancelEdit").addEventListener("click", resetEventForm);


// VIEW EVENT

function viewEvent(event) {

    $("detailContent").innerHTML = `

        <p><strong>Title:</strong> ${escapeHTML(event.title)}</p>

        <p><strong>Category:</strong> ${escapeHTML(event.category)}</p>

        <p><strong>Date:</strong> ${new Date(event.date).toLocaleDateString("en-GB")}</p>

        <p><strong>Venue:</strong> ${escapeHTML(event.venue)}</p>

        <p><strong>Capacity:</strong> ${event.capacity}</p>

        <p><strong>Registered:</strong> ${event.registered || 0}</p>

        <p><strong>Ticket Price:</strong> ${event.ticketPrice} BDT</p>

        <p><strong>Description:</strong> ${escapeHTML(event.description || "No description")}</p>

    `;

    $("detailModal").classList.remove("hidden");

}

$("closeDetail").addEventListener("click", function() {

    $("detailModal").classList.add("hidden");

});


// VENUE OPTIONS

function updateVenueOptions() {

    const select = $("eventVenue");

    const previousValue = select.value;

    select.innerHTML = '<option value="">Select Venue</option>';

    venues.forEach(venue => {

        const option = document.createElement("option");

        option.value = venue.name;

        option.textContent = venue.name;

        select.appendChild(option);

    });

    if (venues.some(venue => venue.name === previousValue)) {

        select.value = previousValue;

    }

}


// RENDER VENUES

function renderVenues() {

    const grid = $("venueGrid");

    grid.innerHTML = "";

    if (venues.length === 0) {

        grid.innerHTML = "<p>No venues added yet.</p>";

        return;

    }

    venues.forEach(venue => {

        const box = document.createElement("div");

        box.className = "venue-box";

        box.innerHTML = `

            <h3></h3>

            <p>📍 ${escapeHTML(venue.location)}</p>

            <p>👥 Capacity: ${venue.capacity}</p>

            <button data-id="${venue._id}">
                Delete Venue
            </button>

        `;

        box.querySelector("h3").textContent = venue.name;

        grid.appendChild(box);

    });

}


// ADD VENUE

$("venueForm").addEventListener("submit", async function(e) {

    e.preventDefault();

    const venueData = {

        name: $("venueName").value.trim(),

        location: $("venueLocation").value.trim(),

        capacity: Number($("venueCapacity").value)

    };

    if (venueData.capacity < 1) {

        showToast("Please enter a valid capacity");

        return;

    }

    try {

        await request("/venues", "POST", venueData);

        $("venueForm").reset();

        await loadDashboard();

        showToast("Venue added successfully!");

    }

    catch (error) {

        showToast(error.message);

    }

});


// DELETE VENUE

$("venueGrid").addEventListener("click", async function(e) {

    const button = e.target.closest("button[data-id]");

    if (!button) return;

    const id = button.dataset.id;

    if (confirm("Delete this venue?")) {

        try {

            await request("/venues/" + id, "DELETE");

            await loadDashboard();

            showToast("Venue deleted successfully!");

        }

        catch (error) {

            showToast(error.message);

        }

    }

});


// NAVIGATION TABS

document.querySelectorAll(".tab").forEach(button => {

    button.addEventListener("click", function() {

        document.querySelectorAll(".tab").forEach(tab => {

            tab.classList.remove("active");

        });

        this.classList.add("active");

        $("eventsSection").classList.add("hidden");

        $("attendeesSection").classList.add("hidden");

        $("venuesSection").classList.add("hidden");

        const section = this.dataset.tab;

        $(section + "Section").classList.remove("hidden");

    });

});


// START APPLICATION

checkLogin();