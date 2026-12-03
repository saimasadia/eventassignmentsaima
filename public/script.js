const API = "/api";

let events = [];
let venues = [];
let isAdmin = false;

const token = () => localStorage.getItem("eventoraToken");

const $ = (id) => document.getElementById(id);


// ==============================
// API REQUEST FUNCTION
// ==============================

async function request(url, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (token()) {
        headers.Authorization = `Bearer ${token()}`;
    }

    const response = await fetch(API + url, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}


// ==============================
// MESSAGE / TOAST
// ==============================

function showMessage(message, type = "success") {
    let toast = $("toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast";
        toast.className = "toast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}


// ==============================
// HTML SECURITY
// ==============================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return characters[character];
    });
}


// ==============================
// DATE FORMAT
// ==============================

function formatDate(date) {
    if (!date) return "Date not available";

    const formattedDate = new Date(date);

    if (isNaN(formattedDate)) {
        return escapeHTML(date);
    }

    return formattedDate.toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}


// ==============================
// LOAD INITIAL DATA
// ==============================

async function loadData() {
    try {
        await loadEvents();
        await loadVenues();

        if (token()) {
            await verifyAdmin();
        }

    } catch (error) {
        console.error(error);
        showMessage(error.message, "error");
    }
}


// ==============================
// LOAD EVENTS
// ==============================

async function loadEvents() {
    try {
        const data = await request(isAdmin ? "/events" : "/public/events");

        events = Array.isArray(data) ? data : data.events || [];

        renderPublicEvents();

        if (isAdmin) {
            renderAdminEvents();
            updateStatistics();
            renderAttendees();
        }

    } catch (error) {
        console.error("Event loading error:", error);
        showMessage("Could not load events.", "error");
    }
}


// ==============================
// LOAD VENUES
// ==============================

async function loadVenues() {
    try {
        const data = await request("/venues");

        venues = Array.isArray(data) ? data : data.venues || [];

        populateVenueDropdown();
        renderVenues();

        if (isAdmin) {
            updateStatistics();
        }

    } catch (error) {
        console.error("Venue loading error:", error);
    }
}


// ==============================
// PUBLIC EVENT DISPLAY
// ==============================

function renderPublicEvents() {
    const container = $("publicEventGrid");

    if (!container) return;

    const searchText = $("searchEvents")?.value.toLowerCase() || "";

    const filteredEvents = events.filter(event => {
        const title = (event.title || "").toLowerCase();
        const category = (event.category || "").toLowerCase();
        const venue = (event.venue || "").toLowerCase();

        return (
            title.includes(searchText) ||
            category.includes(searchText) ||
            venue.includes(searchText)
        );
    });

    if (filteredEvents.length === 0) {
        container.innerHTML = `
            <div class="empty-message">
                <h3>No Events Found</h3>
                <p>There are currently no events to display.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = filteredEvents.map(event => `
        <div class="event-card">

            <div class="event-banner">
                <span>${escapeHTML(event.category || "Event")}</span>
            </div>

            <div class="event-info">

                <h3>${escapeHTML(event.title)}</h3>

                <p>
                    📅 ${formatDate(event.date)}
                </p>

                <p>
                    📍 ${escapeHTML(event.venue || "Venue not available")}
                </p>

                <p>
                    👥 ${Number(event.registered || 0)}
                    / ${Number(event.capacity || 0)} Registered
                </p>

                <p>
                    ${Number(event.ticketPrice || 0) === 0
                        ? "Free Entry"
                        : Number(event.ticketPrice).toFixed(2) + " BDT"}
                </p>

                <div class="event-bottom">

                    <button
                        class="create-btn"
                        data-action="details"
                        data-id="${escapeHTML(event._id)}">
                        View Details
                    </button>

                    <button
                        class="create-btn"
                        data-action="register"
                        data-id="${escapeHTML(event._id)}">
                        Register Now
                    </button>

                </div>

            </div>
        </div>
    `).join("");
}


// ==============================
// SEARCH EVENTS
// ==============================

if ($("searchEvents")) {
    $("searchEvents").addEventListener("input", renderPublicEvents);
}


// ==============================
// EVENT CARD BUTTONS
// ==============================

document.addEventListener("click", function(event) {

    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const eventId = button.dataset.id;

    if (action === "register") {
        openRegisterModal(eventId);
    }

    if (action === "details") {
        openEventDetails(eventId);
    }

    if (action === "edit") {
        editEvent(eventId);
    }

    if (action === "delete") {
        deleteEvent(eventId);
    }

    if (action === "delete-venue") {
        deleteVenue(eventId);
    }
});


// ==============================
// OPEN REGISTRATION MODAL
// ==============================

function openRegisterModal(eventId) {
    const selectedEvent = events.find(event => event._id === eventId);

    if (!selectedEvent) {
        showMessage("Event not found.", "error");
        return;
    }

    if (Number(selectedEvent.registered || 0) >= Number(selectedEvent.capacity || 0)) {
        showMessage("Sorry! This event is fully booked.", "error");
        return;
    }

    $("registerEventId").value = eventId;

    $("registerForm").reset();

    $("registerEventId").value = eventId;

    $("registerModal").classList.remove("hidden");
}


// ==============================
// CLOSE REGISTRATION MODAL
// ==============================

if ($("closeRegister")) {
    $("closeRegister").addEventListener("click", function() {
        $("registerModal").classList.add("hidden");
    });
}


// ==============================
// VISITOR EVENT REGISTRATION
// ==============================

if ($("registerForm")) {
    $("registerForm").addEventListener("submit", async function(event) {

        event.preventDefault();

        const eventId = $("registerEventId").value;
        const name = $("visitorName").value.trim();
        const email = $("visitorEmail").value.trim();

        if (!name || !email) {
            showMessage("Please fill in all fields.", "error");
            return;
        }

        const submitButton = this.querySelector("button[type='submit']");

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Registering...";
        }

        try {
            await request(`/events/${eventId}/register`, {
                method: "POST",
                body: JSON.stringify({
                    name,
                    email
                })
            });

            $("registerModal").classList.add("hidden");

            $("registerForm").reset();

            showMessage("Registration successful! Thank you.");

            await loadEvents();

        } catch (error) {
            showMessage(error.message, "error");

        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = "Confirm Registration";
            }
        }
    });
}


// ==============================
// EVENT DETAILS
// ==============================

function openEventDetails(eventId) {
    const event = events.find(item => item._id === eventId);

    if (!event) return;

    $("detailContent").innerHTML = `
        <h2>${escapeHTML(event.title)}</h2>

        <p>
            <strong>Category:</strong>
            ${escapeHTML(event.category || "Not specified")}
        </p>

        <p>
            <strong>Date:</strong>
            ${formatDate(event.date)}
        </p>

        <p>
            <strong>Venue:</strong>
            ${escapeHTML(event.venue || "Not specified")}
        </p>

        <p>
            <strong>Capacity:</strong>
            ${Number(event.capacity || 0)}
        </p>

        <p>
            <strong>Registered:</strong>
            ${Number(event.registered || 0)}
        </p>

        <p>
            <strong>Ticket Price:</strong>
            ${Number(event.ticketPrice || 0) === 0
                ? "Free"
                : Number(event.ticketPrice).toFixed(2) + " BDT"}
        </p>

        <p>
            <strong>Description:</strong>
        </p>

        <p>
            ${escapeHTML(event.description || "No description available.")}
        </p>
    `;

    $("detailModal").classList.remove("hidden");
}


// ==============================
// CLOSE DETAILS MODAL
// ==============================

if ($("closeDetail")) {
    $("closeDetail").addEventListener("click", function() {
        $("detailModal").classList.add("hidden");
    });
}


// ==============================
// ADMIN LOGIN MODAL
// ==============================

if ($("loginBtn")) {
    $("loginBtn").addEventListener("click", function() {
        $("loginModal").classList.remove("hidden");
    });
}

if ($("closeLogin")) {
    $("closeLogin").addEventListener("click", function() {
        $("loginModal").classList.add("hidden");
    });
}


// ==============================
// ADMIN LOGIN
// ==============================

if ($("loginForm")) {
    $("loginForm").addEventListener("submit", async function(event) {

        event.preventDefault();

        const email = $("loginEmail").value.trim();
        const password = $("loginPassword").value;

        try {
            const data = await request("/login", {
                method: "POST",
                body: JSON.stringify({
                    email,
                    password
                })
            });

            if (!data.token) {
                throw new Error("Login token was not received.");
            }

            localStorage.setItem("eventoraToken", data.token);

            $("loginModal").classList.add("hidden");

            $("loginForm").reset();

            showMessage("Admin login successful!");

            await verifyAdmin();

        } catch (error) {
            showMessage(error.message, "error");
        }
    });
}


// ==============================
// VERIFY ADMIN
// ==============================

async function verifyAdmin() {
    try {
        await request("/verify");

        isAdmin = true;

        if ($("dashboardContent")) {
            $("dashboardContent").classList.remove("hidden");
        }

        if ($("loginBtn")) {
            $("loginBtn").classList.add("hidden");
        }

        if ($("logoutBtn")) {
            $("logoutBtn").classList.remove("hidden");
        }

        if ($("adminEmail")) {
            $("adminEmail").classList.remove("hidden");
        }

        await loadEvents();
        await loadVenues();

    } catch (error) {
        localStorage.removeItem("eventoraToken");

        isAdmin = false;

        if ($("dashboardContent")) {
            $("dashboardContent").classList.add("hidden");
        }

        if ($("loginBtn")) {
            $("loginBtn").classList.remove("hidden");
        }

        if ($("logoutBtn")) {
            $("logoutBtn").classList.add("hidden");
        }

        if ($("adminEmail")) {
            $("adminEmail").classList.add("hidden");
        }
    }
}


// ==============================
// ADMIN LOGOUT
// ==============================

if ($("logoutBtn")) {
    $("logoutBtn").addEventListener("click", function() {

        localStorage.removeItem("eventoraToken");

        isAdmin = false;

        $("dashboardContent").classList.add("hidden");

        $("loginBtn").classList.remove("hidden");

        $("logoutBtn").classList.add("hidden");

        if ($("adminEmail")) {
            $("adminEmail").classList.add("hidden");
        }

        showMessage("You have logged out.");

        renderPublicEvents();
    });
}


// ==============================
// DASHBOARD TABS
// ==============================

document.querySelectorAll("[data-tab]").forEach(button => {

    button.addEventListener("click", function() {

        const selectedTab = this.dataset.tab;

        document.querySelectorAll("[data-tab]").forEach(tab => {
            tab.classList.remove("active");
        });

        this.classList.add("active");

        document.querySelectorAll(".tab-content").forEach(section => {
            section.classList.add("hidden");
        });

        if (selectedTab === "attendees" && isAdmin) {
            loadEvents();
        }

        const selectedSection = $(selectedTab + "Section");

        if (selectedSection) {
            selectedSection.classList.remove("hidden");
        }
    });
});


// ==============================
// POPULATE VENUE DROPDOWN
// ==============================

function populateVenueDropdown() {
    const dropdown = $("eventVenue");

    if (!dropdown) return;

    dropdown.innerHTML = `
        <option value="">Select Venue</option>
    `;

    venues.forEach(venue => {
        dropdown.innerHTML += `
            <option value="${escapeHTML(venue._id)}">
                ${escapeHTML(venue.name)}
            </option>
        `;
    });
}


// ==============================
// EVENT FORM SUBMIT
// ==============================

if ($("eventForm")) {
    $("eventForm").addEventListener("submit", async function(event) {

        event.preventDefault();

        const eventId = $("eventId").value;

        const eventData = {
            title: $("eventTitle").value.trim(),
            category: $("eventCategory").value,
            date: $("eventDate").value,
            venueId: $("eventVenue").value,
            capacity: Number($("eventCapacity").value),
            price: Number($("ticketPrice").value),
            description: $("eventDescription").value.trim()
        };

        if (
            !eventData.title ||
            !eventData.category ||
            !eventData.date ||
            !eventData.venueId ||
            eventData.capacity <= 0 ||
            eventData.price < 0
        ) {
            showMessage("Please enter valid event information.", "error");
            return;
        }

        try {
            if (eventId) {

                await request(`/events/${eventId}`, {
                    method: "PUT",
                    body: JSON.stringify(eventData)
                });

                showMessage("Event updated successfully!");

            } else {

                await request("/events", {
                    method: "POST",
                    body: JSON.stringify(eventData)
                });

                showMessage("New event created successfully!");
            }

            resetEventForm();

            await loadEvents();

        } catch (error) {
            showMessage(error.message, "error");
        }
    });
}


// ==============================
// RESET EVENT FORM
// ==============================

function resetEventForm() {
    if ($("eventForm")) {
        $("eventForm").reset();
    }

    if ($("eventId")) {
        $("eventId").value = "";
    }

    if ($("submitEvent")) {
        $("submitEvent").textContent = "+ Create Event";
    }

    if ($("cancelEdit")) {
        $("cancelEdit").classList.add("hidden");
    }
}


// ==============================
// CANCEL EVENT EDIT
// ==============================

if ($("cancelEdit")) {
    $("cancelEdit").addEventListener("click", resetEventForm);
}


// ==============================
// EDIT EVENT
// ==============================

function editEvent(eventId) {
    const event = events.find(item => item._id === eventId);

    if (!event) return;

    $("eventId").value = event._id;
    $("eventTitle").value = event.title || "";
    $("eventCategory").value = event.category || "";

    if (event.date) {
        const date = new Date(event.date);

        $("eventDate").value =
            date.getFullYear() + "-" +
            String(date.getMonth() + 1).padStart(2, "0") + "-" +
            String(date.getDate()).padStart(2, "0");
    }

    $("eventVenue").value = event.venueId || "";
    $("eventCapacity").value = event.capacity || "";
    $("ticketPrice").value = event.ticketPrice || 0;
    $("eventDescription").value = event.description || "";

    $("submitEvent").textContent = "Update Event";

    $("cancelEdit").classList.remove("hidden");

    $("eventForm").scrollIntoView({
        behavior: "smooth"
    });
}


// ==============================
// DELETE EVENT
// ==============================

async function deleteEvent(eventId) {

    const confirmation = confirm(
        "Are you sure you want to delete this event?"
    );

    if (!confirmation) return;

    try {
        await request(`/events/${eventId}`, {
            method: "DELETE"
        });

        showMessage("Event deleted successfully!");

        await loadEvents();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


// ==============================
// ADMIN EVENT DISPLAY
// ==============================

function renderAdminEvents() {
    const container = $("eventGrid");

    if (!container) return;

    if (events.length === 0) {
        container.innerHTML = `
            <p>No events have been created yet.</p>
        `;
        return;
    }

    container.innerHTML = events.map(event => `
        <div class="event-card">

            <div class="event-info">

                <h3>${escapeHTML(event.title)}</h3>

                <p>${escapeHTML(event.category || "")}</p>

                <p>📅 ${formatDate(event.date)}</p>

                <p>📍 ${escapeHTML(event.venue || "")}</p>

                <p>
                    Registered:
                    ${Number(event.registered || 0)}
                    / ${Number(event.capacity || 0)}
                </p>

                <div class="event-actions">

                    <button
                        class="create-btn"
                        data-action="edit"
                        data-id="${escapeHTML(event._id)}">
                        Edit
                    </button>

                    <button
                        class="create-btn"
                        data-action="delete"
                        data-id="${escapeHTML(event._id)}">
                        Delete
                    </button>

                </div>

            </div>
        </div>
    `).join("");
}


// ==============================
// VENUE FORM SUBMIT
// ==============================

if ($("venueForm")) {
    $("venueForm").addEventListener("submit", async function(event) {

        event.preventDefault();

        const venueData = {
            name: $("venueName").value.trim(),
            location: $("venueLocation").value.trim(),
            capacity: Number($("venueCapacity").value)
        };

        if (
            !venueData.name ||
            !venueData.location ||
            venueData.capacity <= 0
        ) {
            showMessage("Please enter valid venue information.", "error");
            return;
        }

        try {
            await request("/venues", {
                method: "POST",
                body: JSON.stringify(venueData)
            });

            showMessage("Venue added successfully!");

            $("venueForm").reset();

            await loadVenues();

        } catch (error) {
            showMessage(error.message, "error");
        }
    });
}


// ==============================
// DISPLAY VENUES
// ==============================

function renderVenues() {
    const container = $("venueGrid");

    if (!container) return;

    if (venues.length === 0) {
        container.innerHTML = `
            <p>No venues have been added yet.</p>
        `;
        return;
    }

    container.innerHTML = venues.map(venue => `
        <div class="venue-card">

            <h3>${escapeHTML(venue.name)}</h3>

            <p>
                📍 ${escapeHTML(venue.location)}
            </p>

            <p>
                Capacity: ${Number(venue.capacity || 0)}
            </p>

            <button
                class="create-btn"
                data-action="delete-venue"
                data-id="${escapeHTML(venue._id)}">
                Delete Venue
            </button>

        </div>
    `).join("");
}


// ==============================
// DELETE VENUE
// ==============================

async function deleteVenue(venueId) {

    const confirmation = confirm(
        "Are you sure you want to delete this venue?"
    );

    if (!confirmation) return;

    try {
        await request(`/venues/${venueId}`, {
            method: "DELETE"
        });

        showMessage("Venue deleted successfully!");

        await loadVenues();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


// ==============================
// DASHBOARD STATISTICS
// ==============================

function updateStatistics() {

    const totalEvents = events.length;

    const totalRegistrations = events.reduce((total, event) => {
        return total + Number(event.registered || 0);
    }, 0);

    const currentDate = new Date();

    const upcomingEvents = events.filter(event => {
        return new Date(event.date) >= currentDate;
    }).length;

    if ($("totalEvents")) {
        $("totalEvents").textContent = totalEvents;
    }

    if ($("totalRegistrations")) {
        $("totalRegistrations").textContent = totalRegistrations;
    }

    if ($("upcomingEvents")) {
        $("upcomingEvents").textContent = upcomingEvents;
    }

    if ($("totalVenues")) {
        $("totalVenues").textContent = venues.length;
    }
}


// ==============================
// ATTENDEE DISPLAY
// ==============================

function renderAttendees() {
    const container = $("attendeesTable");

    if (!container) return;

    let registrations = [];

    events.forEach(event => {

        if (Array.isArray(event.registrations)) {

            event.registrations.forEach(registration => {

                registrations.push({
                    ...registration,
                    eventTitle: event.title
                });

            });
        }
    });

    if (registrations.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="4">No registrations yet.</td>
            </tr>
        `;
        return;
    }

    container.innerHTML = registrations.map(registration => `
        <tr>

            <td>${escapeHTML(registration.name)}</td>

            <td>${escapeHTML(registration.email)}</td>

            <td>${escapeHTML(registration.eventTitle)}</td>

            <td>${formatDate(registration.registeredAt)}</td>

        </tr>
    `).join("");
}


// ==============================
// CLOSE MODALS WHEN CLICKING OUTSIDE
// ==============================

document.querySelectorAll(".modal").forEach(modal => {

    modal.addEventListener("click", function(event) {

        if (event.target === modal) {
            modal.classList.add("hidden");
        }

    });

});


// ==============================
// START APPLICATION
// ==============================

document.addEventListener("DOMContentLoaded", function() {
    loadData();
});


// ==============================
// STUDENT ACCOUNTS (NEW)
// ==============================

let student = null;
let signupMode = false;

const studentToken = () => localStorage.getItem("eventoraStudentToken");

// uses the student token (the normal request() sends the admin token)
async function studentRequest(url, options = {}) {
    const response = await fetch(API + url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${studentToken()}`
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

function setStudentMode(isSignup) {
    signupMode = isSignup;

    $("studentModalTitle").textContent = isSignup ? "Student Sign Up" : "Student Login";
    $("studentSubmit").textContent = isSignup ? "Create Account" : "Login";
    $("studentSwitchText").textContent = isSignup ? "Already have an account?" : "New here?";
    $("studentSwitch").textContent = isSignup ? "Login" : "Sign up";
    $("studentNameGroup").classList.toggle("hidden", !isSignup);
}

$("studentLoginBtn").addEventListener("click", function() {
    setStudentMode(false);
    $("studentModal").classList.remove("hidden");
});

$("closeStudent").addEventListener("click", function() {
    $("studentModal").classList.add("hidden");
});

$("studentSwitch").addEventListener("click", function(event) {
    event.preventDefault();
    setStudentMode(!signupMode);
});

$("studentModal").addEventListener("click", function(event) {
    if (event.target === this) this.classList.add("hidden");
});

$("studentForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const body = {
        email: $("studentEmail").value.trim(),
        password: $("studentPassword").value
    };

    if (signupMode) {
        body.name = $("studentFullName").value.trim();

        if (!body.name) {
            showMessage("Please enter your name.", "error");
            return;
        }
    }

    try {
        const data = await request(signupMode ? "/users/signup" : "/users/login", {
            method: "POST",
            body: JSON.stringify(body)
        });

        localStorage.setItem("eventoraStudentToken", data.token);

        $("studentModal").classList.add("hidden");
        $("studentForm").reset();

        showMessage(signupMode ? "Account created!" : "Welcome back!");

        await loadStudent();

    } catch (error) {
        showMessage(error.message, "error");
    }
});

async function loadStudent() {
    if (!studentToken()) {
        showStudent(null);
        return;
    }

    try {
        showStudent(await studentRequest("/users/me"));
        await loadMyRegistrations();

    } catch (error) {
        localStorage.removeItem("eventoraStudentToken");
        showStudent(null);
    }
}

function showStudent(user) {
    student = user;

    $("studentName").textContent = user ? user.name : "";
    $("studentLoginBtn").classList.toggle("hidden", !!user);
    $("studentLogoutBtn").classList.toggle("hidden", !user);
    $("myRegistrations").classList.toggle("hidden", !user);
}

$("studentLogoutBtn").addEventListener("click", function() {
    localStorage.removeItem("eventoraStudentToken");
    showStudent(null);
    showMessage("You have logged out.");
});

async function loadMyRegistrations() {
    const container = $("myRegistrationGrid");

    try {
        const list = await studentRequest("/users/me/registrations");

        if (list.length === 0) {
            container.innerHTML = `
                <div class="empty-message">
                    <h3>No Registrations Yet</h3>
                    <p>Register for an event below and it will show up here.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = list.map(item => `
            <div class="event-card">
                <div class="event-info">
                    <h3>${escapeHTML(item.title)}</h3>
                    <p>📅 ${formatDate(item.date)}</p>
                    <p>📍 ${escapeHTML(item.venue || "")}</p>
                    <div class="event-bottom">
                        <button
                            class="create-btn"
                            data-cancel="${escapeHTML(item._id)}">
                            Cancel Registration
                        </button>
                    </div>
                </div>
            </div>
        `).join("");

    } catch (error) {
        console.error(error);
    }
}

document.addEventListener("click", async function(event) {
    const button = event.target.closest("[data-cancel]");

    if (!button) return;

    if (!confirm("Cancel your registration for this event?")) return;

    try {
        await studentRequest(`/users/me/registrations/${button.dataset.cancel}`, {
            method: "DELETE"
        });

        showMessage("Registration cancelled.");

        await loadEvents();

    } catch (error) {
        showMessage(error.message, "error");
    }
});

// logged-in students: name and email are filled in automatically
const openRegisterModalOriginal = openRegisterModal;

openRegisterModal = function(eventId) {
    openRegisterModalOriginal(eventId);

    if (student) {
        $("visitorName").value = student.name;
        $("visitorEmail").value = student.email;
    }
};

// refresh "My Registrations" whenever events reload (e.g. after registering)
const loadEventsOriginal = loadEvents;

loadEvents = async function() {
    await loadEventsOriginal();

    if (student) await loadMyRegistrations();
};

document.addEventListener("DOMContentLoaded", loadStudent);