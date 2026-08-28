// Mandai Go — login, park selection, restricted maps, GPS encounters, and AI.

const ENCOUNTER_RADIUS_M = 40;
const STORAGE_KEY = "mandai-go-discovered";

let map = null;
let tileLayer = null;
let playerMarker = null;
let animalMarkers = {};
let activePark = null;
let activeAnimals = [];
let lastPosition = null;
let discovered = loadDiscovered();
let watchId = null;
let demoTimer = null;
let nearestOpenId = null;
let currentAnimal = null;
let chatHistory = [];
let toastTimer = null;

const guestProfile = readProfile();

function readProfile() {
  const params = new URLSearchParams(location.search);
  return {
    ageGroup: params.get("age") || "family",
    interest: params.get("interest") || ""
  };
}

function init() {
  renderParkCards();
  updateHomeProgress();
  wireControls();
}

// ---------------------------------------------------------------------------
// Screen navigation
// ---------------------------------------------------------------------------
function showScreen(screenId) {
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.classList.toggle("hidden", screen.id !== screenId);
  });

  if (screenId === "map-screen" && map) {
    requestAnimationFrame(() => map.invalidateSize());
  }
}

function login(event) {
  event.preventDefault();
  const enteredName = document.getElementById("login-name").value.trim();
  document.getElementById("home-name").textContent = enteredName || "Explorer";
  showScreen("home-screen");
}

function openParkSelection() {
  stopDemoWalk();
  closeEncounter();
  closeJournal();
  document.getElementById("nearby-banner").classList.add("hidden");
  showScreen("parks-screen");
}

function returnHome() {
  stopDemoWalk();
  showScreen("home-screen");
  updateHomeProgress();
}

function renderParkCards() {
  const grid = document.getElementById("park-grid");
  grid.innerHTML = "";

  PARKS.forEach((park) => {
    const count = ANIMALS.filter((animal) => animal.park === park.name).length;
    const card = document.createElement("button");
    card.className = "park-card";
    card.type = "button";
    card.innerHTML = `
      <span class="park-emoji">${park.emoji}</span>
      <span>
        <h3>${park.name}</h3>
        <p>${park.description}</p>
        <span class="park-count">${count} animal${count === 1 ? "" : "s"} to discover</span>
      </span>
      <span class="arrow">›</span>`;
    card.onclick = () => selectPark(park.id);
    grid.appendChild(card);
  });
}

// ---------------------------------------------------------------------------
// Park-specific map
// ---------------------------------------------------------------------------
function selectPark(parkId) {
  activePark = PARKS.find((park) => park.id === parkId);
  if (!activePark) return;

  activeAnimals = ANIMALS.filter((animal) => animal.park === activePark.name);
  nearestOpenId = null;

  document.getElementById("map-park-icon").textContent = activePark.emoji;
  document.getElementById("map-park-name").textContent = activePark.name;
  document.getElementById("total-count").textContent = activeAnimals.length;
  updateParkScore();

  showScreen("map-screen");
  configureMapForPark();
  startGeolocation();
}

function configureMapForPark() {
  const bounds = L.latLngBounds(activePark.bounds);

  if (!map) {
    map = L.map("map", {
      zoomControl: false,
      attributionControl: false,
      maxBoundsViscosity: 1,
      minZoom: activePark.minZoom,
      maxZoom: 19
    });

    tileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      minZoom: activePark.minZoom,
      maxZoom: 19,
      noWrap: true
    }).addTo(map);

    L.control.attribution({ prefix: false })
      .addAttribution("© OpenStreetMap")
      .addTo(map);
  }

  map.setMinZoom(activePark.minZoom);
  map.setMaxBounds(bounds);
  map.fitBounds(bounds, { padding: [12, 12], animate: false });
  if (map.getZoom() < activePark.minZoom) map.setZoom(activePark.minZoom);

  clearAnimalMarkers();
  activeAnimals.forEach(addAnimalMarker);

  const start = lastPosition && bounds.contains([lastPosition.lat, lastPosition.lng])
    ? L.latLng(lastPosition.lat, lastPosition.lng)
    : bounds.getCenter();
  if (!playerMarker) {
    playerMarker = L.marker(start, {
      icon: L.divIcon({
        className: "",
        html: '<div class="player-marker"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      }),
      interactive: false
    }).addTo(map);
  } else {
    playerMarker.addTo(map);
    playerMarker.setLatLng(start);
  }

  if (lastPosition && bounds.contains([lastPosition.lat, lastPosition.lng])) {
    checkProximity(lastPosition.lat, lastPosition.lng);
  }
  requestAnimationFrame(() => map.invalidateSize());
}

function clearAnimalMarkers() {
  Object.values(animalMarkers).forEach((marker) => marker.remove());
  animalMarkers = {};
}

function addAnimalMarker(animal) {
  const caught = discovered.has(animal.id);
  const marker = L.marker([animal.lat, animal.lng], {
    icon: L.divIcon({
      className: "",
      html: `<div class="animal-marker ${caught ? "caught" : ""}">${animal.emoji}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    })
  }).addTo(map);

  marker.on("click", () => {
    if (discovered.has(animal.id) || isAnimalNear(animal)) {
      openEncounter(animal);
    } else {
      toast(`Walk closer to ${animal.name} to meet it`);
    }
  });
  animalMarkers[animal.id] = marker;
}

function refreshMarker(animal) {
  const marker = animalMarkers[animal.id];
  const element = marker && marker.getElement();
  const inner = element && element.querySelector(".animal-marker");
  if (inner) inner.classList.add("caught");
}

function isInsideActivePark(position) {
  if (!activePark || !position) return false;
  return L.latLngBounds(activePark.bounds).contains([position.lat, position.lng]);
}

// ---------------------------------------------------------------------------
// GPS and proximity
// ---------------------------------------------------------------------------
function startGeolocation() {
  if (watchId !== null || !("geolocation" in navigator)) return;

  watchId = navigator.geolocation.watchPosition(
    (position) => onPosition(position.coords.latitude, position.coords.longitude),
    () => toast("Location unavailable — use Demo Walk to try encounters"),
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
  );
}

function onPosition(lat, lng) {
  lastPosition = { lat, lng };
  const mapScreenHidden = document.getElementById("map-screen").classList.contains("hidden");
  if (!activePark || !playerMarker || mapScreenHidden) return;

  playerMarker.setLatLng([lat, lng]);
  checkProximity(lat, lng);
}

function isAnimalNear(animal) {
  return !!lastPosition &&
    distanceM(lastPosition.lat, lastPosition.lng, animal.lat, animal.lng) <= ENCOUNTER_RADIUS_M;
}

function distanceM(aLat, aLng, bLat, bLng) {
  const radius = 6371000;
  const toRad = (degrees) => degrees * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(a));
}

function checkProximity(lat, lng) {
  let closest = null;
  let closestDistance = Infinity;

  for (const animal of activeAnimals) {
    if (discovered.has(animal.id)) continue;
    const distance = distanceM(lat, lng, animal.lat, animal.lng);
    if (distance <= ENCOUNTER_RADIUS_M && distance < closestDistance) {
      closest = animal;
      closestDistance = distance;
    }
  }

  const banner = document.getElementById("nearby-banner");
  if (!closest) {
    nearestOpenId = null;
    banner.classList.add("hidden");
    return;
  }

  document.getElementById("nearby-text").textContent =
    `${closest.emoji} ${closest.name} is nearby!`;
  banner.classList.remove("hidden");

  if (nearestOpenId !== closest.id && !isModalOpen()) {
    nearestOpenId = closest.id;
    openEncounter(closest);
  }
}

// ---------------------------------------------------------------------------
// Encounter and AI features
// ---------------------------------------------------------------------------
function openEncounter(animal) {
  currentAnimal = animal;
  chatHistory = [];
  document.getElementById("chat-log").innerHTML = "";
  document.getElementById("encounter-emoji").textContent = animal.emoji;
  document.getElementById("encounter-name").textContent = animal.name;
  document.getElementById("encounter-sci").textContent = `${animal.sci} · ${animal.park}`;
  document.getElementById("encounter-fact").textContent = animal.fact;

  hideAiPanels();
  document.getElementById("quiz-explanation").classList.add("hidden");
  document.getElementById("quiz-next").classList.add("hidden");

  const catchButton = document.getElementById("encounter-catch");
  const aiTabs = document.getElementById("ai-tabs");

  if (discovered.has(animal.id)) {
    catchButton.classList.add("hidden");
    aiTabs.classList.remove("hidden");
    selectTab("fact");
  } else {
    catchButton.textContent = "Discover! ✨";
    catchButton.classList.remove("hidden");
    catchButton.onclick = () => discover(animal);
    aiTabs.classList.add("hidden");
  }

  document.getElementById("encounter").classList.remove("hidden");
}

function discover(animal) {
  discovered.add(animal.id);
  saveDiscovered();
  refreshMarker(animal);
  updateParkScore();
  updateHomeProgress();
  toast(`${animal.emoji} ${animal.name} added to your journal!`);
  document.getElementById("nearby-banner").classList.add("hidden");
  document.getElementById("encounter-catch").classList.add("hidden");
  document.getElementById("ai-tabs").classList.remove("hidden");
  selectTab("fact");
}

function closeEncounter() {
  document.getElementById("encounter").classList.add("hidden");
}

function isModalOpen() {
  return !document.getElementById("encounter").classList.contains("hidden") ||
    !document.getElementById("journal").classList.contains("hidden");
}

function selectTab(tab) {
  document.querySelectorAll(".ai-tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  hideAiPanels();

  if (tab === "fact") {
    loadFact(currentAnimal);
  } else if (tab === "quiz") {
    document.getElementById("quiz-panel").classList.remove("hidden");
    loadQuiz(currentAnimal);
  } else if (tab === "chat") {
    document.getElementById("chat-panel").classList.remove("hidden");
    if (!chatHistory.length) {
      addChatBubble("animal", `Hi! I'm a ${currentAnimal.name}. Ask me anything about my life at Mandai! 🐾`);
    }
    document.getElementById("chat-input").focus();
  }
}

function hideAiPanels() {
  document.getElementById("quiz-panel").classList.add("hidden");
  document.getElementById("chat-panel").classList.add("hidden");
}

async function loadFact(animal) {
  const fact = document.getElementById("encounter-fact");
  fact.innerHTML = '<span class="ai-loading">Fetching a fresh fact… ✨</span>';
  try {
    const data = await postJSON("/api/fact", { animal, profile: guestProfile });
    fact.innerHTML = `${escapeHtml(data.fact)}<div class="fact-source">${
      data.source === "bedrock" ? "AI-personalised" : "sample fact"
    }</div>`;
  } catch {
    fact.textContent = animal.fact;
  }
}

async function loadQuiz(animal) {
  const question = document.getElementById("quiz-question");
  const options = document.getElementById("quiz-options");
  const explanation = document.getElementById("quiz-explanation");
  const next = document.getElementById("quiz-next");

  question.innerHTML = '<span class="ai-loading">Thinking of a question… 🧠</span>';
  options.innerHTML = "";
  explanation.classList.add("hidden");
  next.classList.add("hidden");

  try {
    const quiz = await postJSON("/api/quiz", { animal, profile: guestProfile });
    question.textContent = quiz.question;
    quiz.options.forEach((option, index) => {
      const button = document.createElement("button");
      button.className = "quiz-opt";
      button.textContent = option;
      button.onclick = () => answerQuiz(index, quiz, options, explanation, next);
      options.appendChild(button);
    });
  } catch {
    question.textContent = "Couldn't load a quiz right now.";
  }
}

function answerQuiz(chosen, quiz, options, explanation, next) {
  [...options.querySelectorAll(".quiz-opt")].forEach((button, index) => {
    button.disabled = true;
    if (index === quiz.answerIndex) button.classList.add("correct");
    if (index === chosen && chosen !== quiz.answerIndex) button.classList.add("wrong");
  });
  explanation.textContent =
    `${chosen === quiz.answerIndex ? "Correct!" : "Good try!"} ${quiz.explanation || ""}`;
  explanation.classList.remove("hidden");
  next.classList.remove("hidden");
  next.onclick = () => loadQuiz(currentAnimal);
}

function addChatBubble(role, text) {
  const log = document.getElementById("chat-log");
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${role === "user" ? "user" : "animal"}`;
  bubble.textContent = text;
  log.appendChild(bubble);
  log.scrollTop = log.scrollHeight;
  return bubble;
}

async function sendChat(message) {
  addChatBubble("user", message);
  chatHistory.push({ role: "user", text: message });
  const typing = addChatBubble("animal", `${currentAnimal.name} is thinking…`);
  typing.classList.add("typing");

  try {
    const data = await postJSON("/api/chat", {
      animal: currentAnimal,
      message,
      history: chatHistory,
      profile: guestProfile
    });
    typing.remove();
    addChatBubble("animal", data.reply);
    chatHistory.push({ role: "animal", text: data.reply });
  } catch {
    typing.remove();
    addChatBubble("animal", "Sorry, I dozed off for a second. Ask me again?");
  }
}

async function postJSON(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]
  );
}

// ---------------------------------------------------------------------------
// Journal and demo walking
// ---------------------------------------------------------------------------
function openJournal() {
  const grid = document.getElementById("journal-grid");
  grid.innerHTML = "";

  activeAnimals.forEach((animal) => {
    const caught = discovered.has(animal.id);
    const cell = document.createElement("div");
    cell.className = `journal-cell${caught ? "" : " locked"}`;
    cell.innerHTML = `
      <div class="j-emoji">${caught ? animal.emoji : "❓"}</div>
      <div class="j-name">${caught ? animal.name : "Undiscovered"}</div>`;
    if (caught) cell.onclick = () => {
      closeJournal();
      openEncounter(animal);
    };
    grid.appendChild(cell);
  });

  document.getElementById("journal").classList.remove("hidden");
}

function closeJournal() {
  document.getElementById("journal").classList.add("hidden");
}

function toggleDemoWalk() {
  if (demoTimer) {
    stopDemoWalk();
    toast("Demo walk stopped");
    return;
  }

  if (!activeAnimals.length) {
    toast("No animal encounters are available in this park yet");
    return;
  }

  let index = 0;
  toast(`Demo walk started in ${activePark.name}`);

  const moveToNextAnimal = () => {
    if (isModalOpen()) return;
    if (index >= activeAnimals.length) {
      stopDemoWalk();
      return;
    }
    const animal = activeAnimals[index++];
    onPosition(animal.lat, animal.lng);
    map.panTo([animal.lat, animal.lng]);
  };

  moveToNextAnimal();
  demoTimer = setInterval(moveToNextAnimal, 2500);
}

function stopDemoWalk() {
  if (demoTimer) clearInterval(demoTimer);
  demoTimer = null;
}

// ---------------------------------------------------------------------------
// UI helpers and persistence
// ---------------------------------------------------------------------------
function updateHomeProgress() {
  document.getElementById("home-discovered-count").textContent = discovered.size;
  document.getElementById("home-total-count").textContent = ANIMALS.length;
}

function updateParkScore() {
  const activeIds = new Set(activeAnimals.map((animal) => animal.id));
  const count = [...discovered].filter((id) => activeIds.has(id)).length;
  document.getElementById("discovered-count").textContent = count;
}

function recenter() {
  if (!map || !activePark) return;
  if (isInsideActivePark(lastPosition)) {
    map.panTo([lastPosition.lat, lastPosition.lng]);
  } else {
    map.fitBounds(activePark.bounds, { padding: [12, 12] });
    toast(`You are outside ${activePark.name}; showing the park trail`);
  }
}

function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  element.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.add("hidden"), 2600);
}

function wireControls() {
  document.getElementById("login-form").addEventListener("submit", login);
  document.getElementById("home-walk").onclick = () => showScreen("parks-screen");
  document.getElementById("home-profile").onclick = () => toast("Profile is coming soon");
  document.getElementById("parks-back").onclick = returnHome;
  document.getElementById("map-back").onclick = openParkSelection;
  document.getElementById("btn-parks").onclick = openParkSelection;
  document.getElementById("btn-recenter").onclick = recenter;
  document.getElementById("btn-demo").onclick = toggleDemoWalk;
  document.getElementById("btn-journal").onclick = openJournal;
  document.getElementById("encounter-close").onclick = closeEncounter;
  document.getElementById("journal-close").onclick = closeJournal;

  document.querySelectorAll(".ai-tab").forEach((button) => {
    button.onclick = () => selectTab(button.dataset.tab);
  });

  document.getElementById("chat-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("chat-input");
    const message = input.value.trim();
    if (!message) return;
    input.value = "";
    sendChat(message);
  });
}

function loadDiscovered() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveDiscovered() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...discovered]));
}

window.addEventListener("DOMContentLoaded", init);
