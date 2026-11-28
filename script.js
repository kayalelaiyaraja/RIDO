
"use strict";

// ==========================================
// RIDO TAXI - COMPLETE WEBSITE JAVASCRIPT
// ==========================================

const $ = id => document.getElementById(id);

const STORAGE = {
  drivers: "ridoDrivers",
  vehicles: "ridoVehicles",
  bookings: "ridoBookings"
};

function getData(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

let drivers = getData(STORAGE.drivers);
let vehicles = getData(STORAGE.vehicles);
let bookings = getData(STORAGE.bookings);

function saveData() {
  localStorage.setItem(STORAGE.drivers, JSON.stringify(drivers));
  localStorage.setItem(STORAGE.vehicles, JSON.stringify(vehicles));
  localStorage.setItem(STORAGE.bookings, JSON.stringify(bookings));
}

function makeId(prefix, list) {
  let number = 1;

  while (list.some(item =>
    item.id === prefix + String(number).padStart(3, "0")
  )) {
    number++;
  }

  return prefix + String(number).padStart(3, "0");
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function money(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function notify(elementId, message, success = true) {
  const element = $(elementId);
  element.textContent = message;
  element.style.color = success ? "#79C6A3" : "#E58D8D";
}

// ==========================================
// 01. DASHBOARD
// ==========================================

function updateDashboard() {
  $("totalDrivers").textContent = drivers.length;
  $("totalVehicles").textContent = vehicles.length;
  $("totalBookings").textContent = bookings.length;

  const revenue = bookings
    .filter(b => b.status === "Completed")
    .reduce((sum, b) => sum + Number(b.fare), 0);

  $("totalRevenue").textContent = money(revenue);
}

// ==========================================
// 02. DRIVER REGISTRATION
// ==========================================

$("driverForm").addEventListener("submit", function(e) {
  e.preventDefault();

  const name = $("driverName").value.trim();
  const phone = $("driverPhone").value.trim();
  const license = $("driverLicense").value.trim();

  if (!name || !/^\d{10}$/.test(phone) || !license) {
    alert("Please enter valid driver details.");
    return;
  }

  if (drivers.some(d => d.phone === phone)) {
    alert("This phone number is already registered.");
    return;
  }

  if (drivers.some(d =>
    d.license.toLowerCase() === license.toLowerCase()
  )) {
    alert("This licence number already exists.");
    return;
  }

  drivers.push({
    id: makeId("D", drivers),
    name,
    phone,
    license
  });

  saveData();
  this.reset();
  renderAll();

  alert("Driver registered successfully!");
});

function renderDrivers() {
  $("driverTable").innerHTML = drivers.length
    ? drivers.map(d => `
      <tr>
        <td>${escapeHTML(d.id)}</td>
        <td>${escapeHTML(d.name)}</td>
        <td>${escapeHTML(d.phone)}</td>
        <td>${escapeHTML(d.license)}</td>
        <td>
          <button class="action-btn delete-btn"
            data-action="delete-driver"
            data-id="${escapeHTML(d.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="5">No drivers registered yet.</td></tr>`;
}

// ==========================================
// 03. VEHICLE MANAGEMENT
// ==========================================

$("vehicleForm").addEventListener("submit", function(e) {
  e.preventDefault();

  const model = $("vehicleModel").value.trim();
  const number = $("vehicleNumber").value.trim().toUpperCase();
  const category = $("vehicleCategory").value;
  const rate = Number($("vehicleRate").value);

  if (
    !model ||
    !number ||
    !category ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    alert("Please enter valid vehicle information.");
    return;
  }

  if (vehicles.some(v => v.number === number)) {
    alert("This vehicle number is already registered.");
    return;
  }

  vehicles.push({
    id: makeId("V", vehicles),
    model,
    number,
    category,
    rate
  });

  saveData();
  this.reset();
  renderAll();

  alert("Vehicle added successfully!");
});

function renderVehicles() {
  $("vehicleTable").innerHTML = vehicles.length
    ? vehicles.map(v => `
      <tr>
        <td>${escapeHTML(v.id)}</td>
        <td>${escapeHTML(v.model)}</td>
        <td>${escapeHTML(v.number)}</td>
        <td>${escapeHTML(v.category)}</td>
        <td>${money(v.rate)}</td>
        <td>
          <button class="action-btn delete-btn"
            data-action="delete-vehicle"
            data-id="${escapeHTML(v.id)}">
            Delete
          </button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="6">No vehicles added yet.</td></tr>`;
}

// ==========================================
// 04. TAMIL NADU AUTOMATIC ROAD DISTANCE
// Photon Geocoding + OSRM Routing
// ==========================================

const PHOTON_URL = "https://photon.komoot.io/api/";
const OSRM_URL = "https://router.project-osrm.org/route/v1/driving/";

// Tamil Nadu approximate geographical bounding box
const TN_BBOX = "76.0,8.0,80.5,13.6";

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isTamilNaduLocation(properties) {
  const country = String(properties.country || "").toLowerCase();
  const state = String(properties.state || "").toLowerCase();

  return country === "india" && state.includes("tamil nadu");
}

async function findLocation(place) {
  const url = new URL(PHOTON_URL);

  url.searchParams.set("q", place + ", Tamil Nadu, India");
  url.searchParams.set("bbox", TN_BBOX);
  url.searchParams.set("limit", "10");
  url.searchParams.set("lang", "en");

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Location search is temporarily unavailable.");
  }

  const data = await response.json();

  const results = (data.features || []).filter(feature =>
    isTamilNaduLocation(feature.properties || {})
  );

  if (!results.length) {
    throw new Error(
      `Could not identify "${place}" as a Tamil Nadu location. Try entering a more specific place name.`
    );
  }

  const result = results[0];
  const coordinates = result.geometry.coordinates;

  return {
    longitude: coordinates[0],
    latitude: coordinates[1],
    name: result.properties.name || place
  };
}

async function getRoadDistance(from, to) {
  const url =
    OSRM_URL +
    `${from.longitude},${from.latitude};` +
    `${to.longitude},${to.latitude}` +
    "?overview=false&steps=false&alternatives=false";

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Road routing service is temporarily unavailable.");
  }

  const data = await response.json();

  if (data.code !== "Ok" || !data.routes || !data.routes.length) {
    throw new Error("No driving route was found between these locations.");
  }

  const route = data.routes[0];

  return {
    kilometers: Math.round(route.distance / 100) / 10,
    duration: Math.round(route.duration / 60)
  };
}

// Main distance calculator

$("calculateDistance").addEventListener("click", async function() {
  const pickup = $("pickup").value.trim();
  const destination = $("destination").value.trim();

  if (!pickup || !destination) {
    notify("distanceMessage", "Enter pickup and destination locations.", false);
    return;
  }

  if (pickup.toLowerCase() === destination.toLowerCase()) {
    notify("distanceMessage", "Select two different locations.", false);
    return;
  }

  const button = this;

  button.disabled = true;
  button.textContent = "Calculating...";

  try {
    notify("distanceMessage", "Searching pickup location...");

    const from = await findLocation(pickup);

    // Allow a short pause between public geocoding requests.
    await sleep(1100);

    notify("distanceMessage", "Searching destination location...");

    const to = await findLocation(destination);

    notify("distanceMessage", "Finding the road route...");

    const route = await getRoadDistance(from, to);

    if (route.kilometers <= 0) {
      throw new Error("Please choose two different locations.");
    }

    $("distance").value = route.kilometers;

    updateFare();

    notify(
      "distanceMessage",
      `✓ Route found: ${from.name} → ${to.name}. ` +
      `Road distance: ${route.kilometers} KM. ` +
      `Estimated driving time: ${route.duration} minutes.`
    );

  } catch (error) {
    notify(
      "distanceMessage",
      error.message + " You can enter the distance manually.",
      false
    );
  } finally {
    button.disabled = false;
    button.textContent = "Calculate Road Distance";
  }
});

// ==========================================
// 05. FARE CALCULATION
// ==========================================

function calculateFare(distance, rate, extra) {
  return (distance * rate) + extra;
}

function updateFare() {
  const distance = Number($("distance").value);
  const extra = Number($("extraCharge").value);
  const vehicleId = $("bookingVehicle").value;

  const vehicle = vehicles.find(v => v.id === vehicleId);

  if (
    !vehicle ||
    !Number.isFinite(distance) ||
    !Number.isFinite(extra) ||
    distance <= 0 ||
    extra < 0
  ) {
    $("fareDisplay").textContent = "₹0.00";
    return;
  }

  const fare = calculateFare(distance, vehicle.rate, extra);

  $("fareDisplay").textContent = money(fare);
}

$("distance").addEventListener("input", updateFare);
$("extraCharge").addEventListener("input", updateFare);
$("bookingVehicle").addEventListener("change", updateFare);

// ==========================================
// 06. CUSTOMER BOOKING
// ==========================================

$("bookingForm").addEventListener("submit", function(e) {
  e.preventDefault();

  const name = $("customerName").value.trim();
  const phone = $("customerPhone").value.trim();
  const pickup = $("pickup").value.trim();
  const destination = $("destination").value.trim();
  const distance = Number($("distance").value);
  const extra = Number($("extraCharge").value);
  const vehicleId = $("bookingVehicle").value;

  const vehicle = vehicles.find(v => v.id === vehicleId);

  if (!name || !/^\d{10}$/.test(phone)) {
    alert("Enter a valid customer name and 10-digit mobile number.");
    return;
  }

  if (
    !pickup ||
    !destination ||
    pickup.toLowerCase() === destination.toLowerCase()
  ) {
    alert("Enter two different journey locations.");
    return;
  }

  if (
    !Number.isFinite(distance) ||
    distance <= 0 ||
    !Number.isFinite(extra) ||
    extra < 0
  ) {
    alert("Enter valid distance and additional charges.");
    return;
  }

  if (!vehicle) {
    alert("Please register and select a vehicle first.");
    return;
  }

  const fare = calculateFare(distance, vehicle.rate, extra);

  const booking = {
    id: makeId("B", bookings),
    customer: name,
    phone,
    pickup,
    destination,
    distance,
    extra,
    fare,
    vehicleId: vehicle.id,
    driverId: "",
    status: "Pending",
    date: new Date().toLocaleString("en-IN")
  };

  bookings.push(booking);

  saveData();

  this.reset();

  $("extraCharge").value = 0;
  $("fareDisplay").textContent = "₹0.00";
  $("distanceMessage").textContent = "";

  renderAll();

  alert(
    `Booking successful!\n\n` +
    `Booking ID: ${booking.id}\n` +
    `Route: ${pickup} to ${destination}\n` +
    `Distance: ${distance} KM\n` +
    `Estimated Fare: ${money(fare)}`
  );
});

// ==========================================
// 07. DRIVER AND VEHICLE ALLOCATION
// ==========================================

function renderAllocationOptions() {
  const pending = bookings.filter(b => b.status === "Pending");

  $("allocationBooking").innerHTML =
    `<option value="">Select booking</option>` +
    pending.map(b => `
      <option value="${escapeHTML(b.id)}">
        ${escapeHTML(b.id)} - ${escapeHTML(b.customer)}
      </option>
    `).join("");

  const availableDrivers = drivers.filter(d =>
    !bookings.some(b =>
      b.driverId === d.id && b.status === "Allocated"
    )
  );

  $("allocationDriver").innerHTML =
    `<option value="">Select driver</option>` +
    availableDrivers.map(d => `
      <option value="${escapeHTML(d.id)}">
        ${escapeHTML(d.id)} - ${escapeHTML(d.name)}
      </option>
    `).join("");

  const availableVehicles = vehicles.filter(v =>
    !bookings.some(b =>
      b.vehicleId === v.id && b.status === "Allocated"
    )
  );

  $("allocationVehicle").innerHTML =
    `<option value="">Select vehicle</option>` +
    availableVehicles.map(v => `
      <option value="${escapeHTML(v.id)}">
        ${escapeHTML(v.model)} - ${escapeHTML(v.number)}
      </option>
    `).join("");
}

$("allocateBtn").addEventListener("click", function() {
  const bookingId = $("allocationBooking").value;
  const driverId = $("allocationDriver").value;
  const vehicleId = $("allocationVehicle").value;

  const booking = bookings.find(b => b.id === bookingId);
  const driver = drivers.find(d => d.id === driverId);
  const vehicle = vehicles.find(v => v.id === vehicleId);

  if (!booking || !driver || !vehicle) {
    notify(
      "allocationMessage",
      "Select a booking, driver and vehicle.",
      false
    );
    return;
  }

  if (booking.status !== "Pending") {
    notify("allocationMessage", "This booking is not pending.", false);
    return;
  }

  const driverBusy = bookings.some(b =>
    b.driverId === driverId && b.status === "Allocated"
  );

  const vehicleBusy = bookings.some(b =>
    b.vehicleId === vehicleId && b.status === "Allocated"
  );

  if (driverBusy || vehicleBusy) {
    notify(
      "allocationMessage",
      "This driver or vehicle is already allocated.",
      false
    );
    return;
  }

  booking.driverId = driverId;
  booking.vehicleId = vehicleId;

  // Fare is updated according to allocated vehicle rate.
  booking.fare = calculateFare(
    booking.distance,
    vehicle.rate,
    booking.extra
  );

  booking.status = "Allocated";

  saveData();
  renderAll();

  notify(
    "allocationMessage",
    "Driver and vehicle allocated successfully!"
  );
});

// ==========================================
// 08. TRIP HISTORY
// ==========================================

function renderHistory() {
  $("historyTable").innerHTML = bookings.length
    ? bookings.map(b => {
      const driver = drivers.find(d => d.id === b.driverId);

      return `
        <tr>
          <td>${escapeHTML(b.id)}</td>
          <td>${escapeHTML(b.customer)}</td>
          <td>
            ${escapeHTML(b.pickup)} →
            ${escapeHTML(b.destination)}
          </td>
          <td>${escapeHTML(b.distance)} KM</td>
          <td>${money(b.fare)}</td>
          <td>${driver ? escapeHTML(driver.name) : "Not allocated"}</td>
          <td>
            <span class="status ${escapeHTML(b.status)}">
              ${escapeHTML(b.status)}
            </span>
          </td>
          <td>
            ${b.status === "Allocated" ? `
              <button class="action-btn complete-btn"
                data-action="complete"
                data-id="${escapeHTML(b.id)}">
                Complete
              </button>
              <button class="action-btn cancel-btn"
                data-action="cancel"
                data-id="${escapeHTML(b.id)}">
                Cancel
              </button>
            ` : ""}

            ${b.status === "Pending" ? `
              <button class="action-btn cancel-btn"
                data-action="cancel"
                data-id="${escapeHTML(b.id)}">
                Cancel
              </button>
            ` : ""}
          </td>
        </tr>
      `;
    }).join("")
    : `<tr><td colspan="8">No bookings available.</td></tr>`;

  renderDriverReports();
}

// ==========================================
// 09. DRIVER-WISE REPORT
// ==========================================

function renderDriverReports() {
  $("driverReports").innerHTML = drivers.length
    ? drivers.map(d => {
      const trips = bookings.filter(b =>
        b.driverId === d.id && b.status === "Completed"
      );

      const earnings = trips.reduce(
        (sum, b) => sum + Number(b.fare),
        0
      );

      return `
        <div class="report-item">
          <span>
            <strong>${escapeHTML(d.name)}</strong><br>
            <small>
              ${escapeHTML(d.id)} |
              Completed Trips: ${trips.length}
            </small>
          </span>
          <strong>${money(earnings)}</strong>
        </div>
      `;
    }).join("")
    : "<p>No driver reports available.</p>";
}

// ==========================================
// 10. DELETE / COMPLETE / CANCEL ACTIONS
// ==========================================

document.addEventListener("click", function(e) {
  const button = e.target.closest("button[data-action]");

  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "delete-driver") {
    const assigned = bookings.some(b =>
      b.driverId === id && b.status === "Allocated"
    );

    if (assigned) {
      alert("Cannot delete a driver with an active trip.");
      return;
    }

    if (!confirm("Are you sure you want to delete this driver?")) {
      return;
    }

    drivers = drivers.filter(d => d.id !== id);
  }

  if (action === "delete-vehicle") {
    const assigned = bookings.some(b =>
      b.vehicleId === id && b.status === "Allocated"
    );

    if (assigned) {
      alert("Cannot delete a vehicle with an active trip.");
      return;
    }

    if (!confirm("Are you sure you want to delete this vehicle?")) {
      return;
    }

    vehicles = vehicles.filter(v => v.id !== id);
  }

  if (action === "complete") {
    const booking = bookings.find(b => b.id === id);

    if (!booking || booking.status !== "Allocated") return;

    if (!confirm("Mark this trip as completed?")) return;

    booking.status = "Completed";
  }

  if (action === "cancel") {
    const booking = bookings.find(b => b.id === id);

    if (!booking || !["Pending", "Allocated"].includes(booking.status)) {
      return;
    }

    if (!confirm("Cancel this booking?")) return;

    booking.status = "Cancelled";
  }

  saveData();
  renderAll();
});

// ==========================================
// 11. BOOKING VEHICLE DROPDOWN
// ==========================================

function renderBookingVehicles() {
  const previousValue = $("bookingVehicle").value;

  $("bookingVehicle").innerHTML =
    `<option value="">Select a registered vehicle</option>` +
    vehicles.map(v => `
      <option value="${escapeHTML(v.id)}">
        ${escapeHTML(v.model)} -
        ${escapeHTML(v.category)} -
        ${money(v.rate)}/KM
      </option>
    `).join("");

  if (vehicles.some(v => v.id === previousValue)) {
    $("bookingVehicle").value = previousValue;
  }
}

// ==========================================
// 12. MOBILE NAVIGATION
// ==========================================

$("menuBtn").addEventListener("click", function() {
  $("nav").classList.toggle("show");
});

$("nav").addEventListener("click", function(e) {
  if (e.target.closest("a")) {
    $("nav").classList.remove("show");
  }
});

// ==========================================
// 13. INITIALIZE WEBSITE
// ==========================================

function renderAll() {
  renderDrivers();
  renderVehicles();
  renderBookingVehicles();
  renderAllocationOptions();
  renderHistory();
  updateDashboard();
  updateFare();
}

renderAll();
