import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
    FIREBASE_CONFIG
} from "./config.js";

let auth, db, fbReady = false;
try {
    if (!FIREBASE_CONFIG || !FIREBASE_CONFIG.projectId || !FIREBASE_CONFIG.apiKey) throw new Error("config");
    const fbApp = initializeApp(FIREBASE_CONFIG);
    auth = getAuth(fbApp);
    db = getFirestore(fbApp);
    fbReady = true;
} catch (e) {
    console.error("Firebase config missing. Fill config.js", e);
}

const $ = id => document.getElementById(id);
const longUrl = $("longUrl");
const customToggle = $("customToggle");
const customPanel = $("customPanel");
const authModal = $("authModal");
const loggedIn = () => !!(fbReady && auth && auth.currentUser);
let pendingCustom = false; // user tried custom link while logged out -> enable it right after login

// Endings that would clash with the site's own files are not allowed.
const BLOCKED_EXT = ["css", "js", "mjs", "html", "htm", "json", "md", "rules", "ico", "png", "jpg", "jpeg", "gif", "svg", "xml", "map"];
const RESERVED = ["index", "style", "script", "config", "api", "favicon", "robots", "sitemap", "admin", "login", "signup"];

$("year").textContent = new Date().getFullYear();
$("slugPrefix").textContent = location.origin + "/";
longUrl.addEventListener("input", () => $("charCount").textContent = `${longUrl.value.length} / 200`);

/* ---------- auth modal ---------- */
function openAuth(mode = "login") {
    $("authTitle").textContent = mode === "signup" ? "Create your Shortly account." : "Make your links yours.";
    $("authDescription").textContent = "Sign in to create custom short links and use file-style endings.";
    $("authSubmit").innerHTML = mode === "signup" ? "Create account <span>\u2192</span>" : "Continue <span>\u2192</span>";
    $("switchAuth").textContent = mode === "signup" ? "Already have an account? Log in" : "Need an account? Create one";
    $("forgotBtn").classList.toggle("hidden", mode === "signup");
    $("password").autocomplete = mode === "signup" ? "new-password" : "current-password";
    authModal.dataset.mode = mode;
    $("authError").classList.add("hidden");
    $("authInfo").classList.add("hidden");
    authModal.classList.remove("hidden");
}

function closeAuth() {
    authModal.classList.add("hidden");
    pendingCustom = false;
}

function logout() {
    if (fbReady) signOut(auth);
}
$("loginBtn").addEventListener("click", () => loggedIn() ? logout() : openAuth("login"));
$("signupBtn").addEventListener("click", () => openAuth("signup"));
$("featureSignup").addEventListener("click", e => {
    e.preventDefault();
    openAuth("signup");
});
$("mobileLoginBtn").addEventListener("click", () => {
    $("mobileNav").classList.add("hidden");
    loggedIn() ? logout() : openAuth("login");
});
$("closeModal").addEventListener("click", closeAuth);
authModal.addEventListener("click", e => {
    if (e.target === authModal) closeAuth();
});
document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeAuth();
});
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

/* ---------- login state ---------- */
function renderAuth() {
    const on = loggedIn();
    $("loginBtn").textContent = $("mobileLoginBtn").textContent = on ? "Log out" : "Log in";
    $("loginBtn").title = on ? (auth.currentUser.email || "") : "";
    $("signupBtn").classList.toggle("hidden", on);
    if (!on) {
        customToggle.checked = false;
        customPanel.classList.add("hidden");
    } else if (pendingCustom) {
        customToggle.checked = true;
        customPanel.classList.remove("hidden");
        pendingCustom = false;
    }
}
if (fbReady) onAuthStateChanged(auth, () => renderAuth());

customToggle.addEventListener("change", () => {
    if (customToggle.checked && !loggedIn()) {
        customToggle.checked = false;
        pendingCustom = true;
        openAuth("login");
        return;
    }
    customPanel.classList.toggle("hidden", !customToggle.checked);
});

/* ---------- extension picker ---------- */
const extRadios = document.querySelectorAll('input[name="extension"]');
extRadios.forEach(r => r.addEventListener("change", () => {
    const other = document.querySelector('input[name="extension"]:checked').value === "other";
    $("customExt").classList.toggle("hidden", !other);
    if (other) $("customExt").focus();
}));

/* ---------- helpers ---------- */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function randomCode(n = 8) {
    const b = new Uint8Array(n);
    crypto.getRandomValues(b);
    return Array.from(b, x => ALPHABET[x % ALPHABET.length]).join("");
}

function showError(message) {
    $("formError").textContent = message;
    $("formError").classList.remove("hidden");
}
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {}
    try { // fallback for old browsers / non-secure pages
        const t = document.createElement("textarea");
        t.value = text;
        t.setAttribute("readonly", "");
        t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
        document.body.appendChild(t);
        t.select();
        t.setSelectionRange(0, text.length);
        const ok = document.execCommand("copy");
        t.remove();
        return ok;
    } catch {
        return false;
    }
}

const authErrors = {
    "auth/email-already-in-use": "An account with this email already exists. Try logging in.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/user-not-found": "Incorrect email or password.",
    "auth/invalid-login-credentials": "Incorrect email or password.",
    "auth/missing-password": "Enter your password.",
    "auth/missing-email": "Enter your email address.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/operation-not-allowed": "Email/Password sign-in is not enabled in Firebase Authentication.",
    "auth/admin-restricted-operation": "Sign-up is disabled in Firebase Authentication.",
    "auth/unauthorized-domain": "This domain is not in Firebase Authorized domains.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/invalid-api-key": "Firebase config is wrong. Check config.js.",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "Firebase config is wrong. Check config.js.",
    "auth/configuration-not-found": "Enable Authentication (Email/Password) in the Firebase console first."
};
const showAuthError = m => {
    $("authInfo").classList.add("hidden");
    $("authError").textContent = m;
    $("authError").classList.remove("hidden");
};
const showAuthInfo = m => {
    $("authError").classList.add("hidden");
    $("authInfo").textContent = m;
    $("authInfo").classList.remove("hidden");
};

/* ---------- paste ---------- */
$("pasteBtn").addEventListener("click", async () => {
    $("formError").classList.add("hidden");
    try {
        const text = (await navigator.clipboard.readText()).trim();
        if (!text) return showError("Clipboard is empty. Copy a link first.");
        longUrl.value = text.slice(0, 200);
        longUrl.dispatchEvent(new Event("input"));
        longUrl.focus();
    } catch {
        longUrl.focus();
        showError("Paste is blocked by the browser. Long-press the box and choose Paste.");
    }
});

/* ---------- shorten ---------- */
$("shortenForm").addEventListener("submit", async event => {
    event.preventDefault();
    $("formError").classList.add("hidden");
    $("resultBox").classList.add("hidden");
    if (!fbReady) return showError("Site is not configured yet. Fill config.js with your Firebase config.");
    let original = longUrl.value.trim();
    if (!original) return showError("Please paste your destination URL.");
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(original)) original = "https://" + original; // "example.com" -> https://example.com
    if (original.length > 200) return showError("Your original URL must be 200 characters or fewer.");
    let parsed;
    try {
        parsed = new URL(original);
    } catch {
        return showError("Enter a valid URL, including https://");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) return showError("Only HTTP and HTTPS URLs are supported.");
    if (parsed.host === location.host) return showError("You cannot shorten a link to this site.");
    if (parsed.href.length > 200) return showError("Your original URL must be 200 characters or fewer.");
    longUrl.value = original;
    longUrl.dispatchEvent(new Event("input"));

    const custom = customToggle.checked;
    if (custom && !loggedIn()) {
        pendingCustom = true;
        return openAuth("login");
    }
    const btn = $("shortenForm").querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
        let code;
        if (custom) {
            let name = $("customSlug").value.trim().toLowerCase().replace(/\s+/g, "-");
            let choice = document.querySelector('input[name="extension"]:checked').value;
            let ext = choice === "other" ? $("customExt").value.trim().toLowerCase() : choice;
            if (ext && !ext.startsWith(".")) ext = "." + ext;
            const typed = name.match(/\.([a-z0-9]{1,6})$/); // ending typed directly in the name box
            if (typed) {
                ext = typed[0];
                name = name.slice(0, -ext.length);
            }
            if (choice === "other" && !ext) return showError("Type your custom ending, for example .mkv");
            if (ext && !/^\.[a-z0-9]{1,6}$/.test(ext)) return showError("Ending must be 1\u20136 letters or numbers, like .mkv");
            if (ext && BLOCKED_EXT.includes(ext.slice(1))) return showError(`The ending ${ext} is not allowed. Pick a different one.`);
            if (!/^[a-z0-9_-]{3,40}$/.test(name)) return showError("Use 3\u201340 characters: letters, numbers, hyphens or underscores.");
            if (RESERVED.includes(name)) return showError("That name is reserved. Please choose another.");
            code = name + ext;
            if ((await getDoc(doc(db, "links", code))).exists()) return showError("That custom link is already taken.");
        } else {
            for (let i = 0; i < 5 && !code; i++) {
                const c = randomCode();
                if (!(await getDoc(doc(db, "links", c))).exists()) code = c;
            }
            if (!code) return showError("Could not generate a link. Try again.");
        }
        await setDoc(doc(db, "links", code), {
            url: parsed.href,
            uid: custom ? auth.currentUser.uid : "",
            created: serverTimestamp()
        });
        const short = location.origin + "/" + code;
        $("resultLink").textContent = short;
        $("resultLink").href = short;
        $("openBtn").href = short;
        $("shareBtn").classList.toggle("hidden", !navigator.share);
        $("copyBtn").textContent = "Copy link";
        $("resultBox").classList.remove("hidden");
        $("resultBox").scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    } catch (err) {
        showError(err.code === "permission-denied" ?
            (custom ? "Not allowed or already taken. Publish the latest firestore.rules in Firebase, log in again, or try another name." : "Could not save this link. Please try again.") :
            "Something went wrong. Try again.");
    } finally {
        btn.disabled = false;
    }
});

/* ---------- copy / share result ---------- */
$("copyBtn").addEventListener("click", async () => {
    const ok = await copyText($("resultLink").textContent);
    if (ok) {
        $("copyBtn").textContent = "Copied!";
        setTimeout(() => $("copyBtn").textContent = "Copy link", 1600);
    } else showError("Copy failed. Long-press the link and copy it manually.");
});
$("shareBtn").addEventListener("click", async () => {
    try {
        await navigator.share({
            title: "Shortly link",
            url: $("resultLink").textContent
        });
    } catch {}
});

/* ---------- login / signup / reset ---------- */
$("authForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!fbReady) return showAuthError("Site is not configured yet. Fill config.js with your Firebase config.");
    const signup = authModal.dataset.mode === "signup";
    const fn = signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
    const b = $("authSubmit");
    b.disabled = true;
    $("authError").classList.add("hidden");
    $("authInfo").classList.add("hidden");
    try {
        await fn(auth, $("email").value.trim(), $("password").value);
        const keep = pendingCustom;
        authModal.classList.add("hidden");
        $("authForm").reset();
        pendingCustom = keep;
        renderAuth();
    } catch (err) {
        console.error(err);
        showAuthError(authErrors[err.code] || ("Could not sign in. " + (err.code || "Try again.")));
    } finally {
        b.disabled = false;
    }
});
$("forgotBtn").addEventListener("click", async () => {
    if (!fbReady) return showAuthError("Site is not configured yet.");
    const email = $("email").value.trim();
    if (!email) return showAuthError("Type your email above, then tap Forgot password.");
    try {
        await sendPasswordResetEmail(auth, email);
        showAuthInfo("Password reset email sent. Check your inbox (and spam).");
    } catch (err) {
        showAuthError(authErrors[err.code] || "Could not send reset email. Try again.");
    }
});