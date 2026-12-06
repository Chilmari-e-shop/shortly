import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { FIREBASE_CONFIG } from "./config.js";

const fbApp = initializeApp(FIREBASE_CONFIG), auth = getAuth(fbApp), db = getFirestore(fbApp);
const DOMAIN = "https://x.xyz.ci/";
const $ = id => document.getElementById(id);
const longUrl = $("longUrl");
const customToggle = $("customToggle");
const customPanel = $("customPanel");
const authModal = $("authModal");
let isLoggedIn = false; // Replace with Firebase Authentication state.

$("year").textContent = new Date().getFullYear();
longUrl.addEventListener("input", () => $("charCount").textContent = `${longUrl.value.length} / 200`);

function openAuth(mode = "login") {
  $("authTitle").textContent = mode === "signup" ? "Create your Shortly account." : "Make your links yours.";
  $("authDescription").textContent = "Sign in to create custom short links and use file-style endings.";
  $("authSubmit").innerHTML = mode === "signup" ? "Create account <span>→</span>" : "Continue <span>→</span>";
  $("switchAuth").textContent = mode === "signup" ? "Already have an account? Log in" : "Need an account? Create one";
  authModal.dataset.mode = mode;
  authModal.classList.remove("hidden");
}
function closeAuth() { authModal.classList.add("hidden"); }
$("loginBtn").addEventListener("click", () => isLoggedIn ? logout() : openAuth("login"));
$("signupBtn").addEventListener("click", () => openAuth("signup"));
$("featureSignup").addEventListener("click", e => { e.preventDefault(); openAuth("signup"); });
$("mobileLoginBtn").addEventListener("click", () => { $("mobileNav").classList.add("hidden"); isLoggedIn ? logout() : openAuth("login"); });
$("closeModal").addEventListener("click", closeAuth);
authModal.addEventListener("click", e => { if (e.target === authModal) closeAuth(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeAuth(); });
$("switchAuth").addEventListener("click", () => openAuth(authModal.dataset.mode === "signup" ? "login" : "signup"));

$("mobileMenuBtn").addEventListener("click", () => {
  const nav = $("mobileNav");
  const opening = nav.classList.contains("hidden");
  nav.classList.toggle("hidden", !opening);
  $("mobileMenuBtn").setAttribute("aria-expanded", String(opening));
});
$("mobileNav").querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
  $("mobileNav").classList.add("hidden");
  $("mobileMenuBtn").setAttribute("aria-expanded", "false");
}));

customToggle.addEventListener("change", () => {
  if (customToggle.checked && !isLoggedIn) {
    customToggle.checked = false;
    openAuth("login");
    return;
  }
  customPanel.classList.toggle("hidden", !customToggle.checked);
});

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
function randomCode(n = 8) {
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return Array.from(b, x => ALPHABET[x % ALPHABET.length]).join("");
}
function showError(message) { $("formError").textContent = message; $("formError").classList.remove("hidden"); }
function renderAuth() {
  $("loginBtn").textContent = $("mobileLoginBtn").textContent = isLoggedIn ? "Log out" : "Log in";
  $("signupBtn").classList.toggle("hidden", isLoggedIn);
  if (!isLoggedIn) { customToggle.checked = false; customPanel.classList.add("hidden"); }
}
function logout() { signOut(auth); }
onAuthStateChanged(auth, user => { isLoggedIn = !!user; renderAuth(); });

const authErrors = {
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/user-not-found": "Incorrect email or password.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Try again later."
};

$("shortenForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("formError").classList.add("hidden"); $("resultBox").classList.add("hidden");
  const original = longUrl.value.trim();
  if (!original) return showError("Please paste your destination URL.");
  if (original.length > 200) return showError("Your original URL must be 200 characters or fewer.");
  let parsed;
  try { parsed = new URL(original); } catch { return showError("Enter a valid URL, including https://"); }
  if (!["http:", "https:"].includes(parsed.protocol)) return showError("Only HTTP and HTTPS URLs are supported.");
  if (parsed.host === location.host) return showError("You cannot shorten a link to this site.");

  const custom = customToggle.checked;
  if (custom && !auth.currentUser) return openAuth("login");
  const btn = event.submitter; btn.disabled = true;
  try {
    let code;
    if (custom) {
      const name = $("customSlug").value.trim().toLowerCase();
      if (!/^[a-z0-9_-]{3,40}$/.test(name)) return showError("Use 3–40 characters: letters, numbers, hyphens or underscores.");
      code = name + document.querySelector('input[name="extension"]:checked').value;
      if ((await getDoc(doc(db, "links", code))).exists()) return showError("That custom link is already taken.");
    } else {
      for (let i = 0; i < 5 && !code; i++) { const c = randomCode(); if (!(await getDoc(doc(db, "links", c))).exists()) code = c; }
      if (!code) return showError("Could not generate a link. Try again.");
    }
    await setDoc(doc(db, "links", code), { url: parsed.href, uid: custom ? auth.currentUser.uid : "", created: serverTimestamp() });
    const short = location.origin + "/" + code;
    $("resultLink").textContent = short; $("resultLink").href = short;
    $("resultBox").classList.remove("hidden");
  } catch (err) {
    showError(err.code === "permission-denied" ? "Could not save this link. Please try again." : "Something went wrong. Try again.");
  } finally { btn.disabled = false; }
});
$("copyBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("resultLink").textContent);
    $("copyBtn").textContent = "Copied!";
    setTimeout(() => $("copyBtn").textContent = "Copy link", 1600);
  } catch { showError("Clipboard access failed. Select the link and copy it manually."); }
});
$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const fn = authModal.dataset.mode === "signup" ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  try { await fn(auth, $("email").value.trim(), $("password").value); closeAuth(); $("authForm").reset(); }
  catch (err) { alert(authErrors[err.code] || "Could not sign in. Try again."); }
});
