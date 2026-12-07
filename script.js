/* =========================================================
   DAVILANCO MAIN WEBSITE
   Central API: https://api.davilanco.com

   This file handles:
   - Navigation (hamburger, smooth scroll with header offset, active links)
   - Audio and video synchronization
   - YouTube embeds (proper iframe API + pause-other-media)
   - Footer year
   - Support messages
   - Central API registration and login
   - Central API session checking and logout
   - Music loading
   - Public music comments
   - Dashboard profile and comment history

   IMPORTANT:
   The existing music-comments endpoint still uses the old
   Bearer-token authentication system. Central API login uses
   a secure cookie. Protected music-comment features will need
   a backend migration before they can work with central login.
========================================================= */


/* =========================================================
   1. CENTRAL API CONFIGURATION
========================================================= */

/* The address of the central Davilanco API. */
const CENTRAL_API = "https://api.davilanco.com";

/* Stores the currently authenticated user in memory. */
let currentUser = null;

/* Stores whether the initial session check has completed. */
let sessionChecked = false;

/* Track YouTube player instances so we can pause them reliably. */
const youtubePlayers = new Set();


/* =========================================================
   2. CENTRAL API REQUEST FUNCTION
========================================================= */

/*
   Sends requests to the central API.

   credentials: "include" is important because the central
   API uses a secure session cookie instead of returning a
   token that should be stored in localStorage.

   The function also converts API responses into JavaScript
   objects and reports useful errors.
*/
async function centralRequest(endpoint, options = {}) {
    const response = await fetch(CENTRAL_API + endpoint, {
        ...options,

        credentials: "include",
        cache: "no-store",

        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const responseText = await response.text();

    let data = {};

    /* Safely convert the API response into JSON. */
    try {
        data = responseText ? JSON.parse(responseText) : {};
    } catch (error) {
        data = {
            error: responseText || "The server returned an invalid response."
        };
    }

    /* Turn unsuccessful HTTP responses into useful errors. */
    if (!response.ok) {
        const error = new Error(
            data.error || data.message || `Request failed (${response.status}).`
        );

        error.status = response.status;
        error.data = data;

        throw error;
    }

    return data;
}


/* =========================================================
   3. CENTRAL API AUTHENTICATION FUNCTIONS
========================================================= */

/*
   Registers a new Davilanco account.

   The central API currently expects:
   {
       name,
       email,
       password
   }

   Additional old form fields such as nickname and phone
   are not sent because the central API registration endpoint
   does not currently use them.
*/
async function registerAccount(account) {
    return centralRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({
            name: account.name,
            email: account.email,
            password: account.password
        })
    });
}


/*
   Logs the user into the central API.

   The API creates a secure session cookie. The browser stores
   that cookie automatically because credentials are included.
*/
async function loginAccount(email, password) {
    return centralRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({
            email,
            password
        })
    });
}


/*
   Checks whether the browser already has a valid central
   API session.

   The API returns the user's profile when the session is valid.
*/
async function getCentralUser() {
    return centralRequest("/auth/me", {
        method: "GET"
    });
}


/*
   Logs the user out of the central API.

   The API expires the session cookie.
*/
async function logoutAccount() {
    return centralRequest("/auth/logout", {
        method: "POST"
    });
}


/* =========================================================
   4. GENERAL HELPER FUNCTIONS
========================================================= */

/*
   Finds an HTML element by its ID.

   Returns null if the element does not exist.
   This allows one script.js to work across multiple pages.
*/
function getElement(id) {
    return document.getElementById(id);
}


/*
   Displays a message inside an HTML element.

   The message is inserted as text, not HTML, to avoid
   accidentally interpreting user-provided content as markup.
*/
function showMessage(element, message, type = "info") {
    if (!element) return;

    element.textContent = message;
    element.dataset.type = type;
    element.classList.remove("success", "error", "info");
    element.classList.add(type);
}


/*
   Clears a message element.
*/
function clearMessage(element) {
    if (!element) return;

    element.textContent = "";
    element.classList.remove("success", "error", "info");
    delete element.dataset.type;
}


/*
   Returns a friendly message for common authentication errors.
*/
function getAuthErrorMessage(error) {
    if (error.status === 401) {
        return "Your email or password is incorrect. Please try again.";
    }

    if (error.status === 409) {
        return "An account with this email already exists.";
    }

    if (error.status === 403) {
        return "This request was not allowed. Please refresh the page and try again.";
    }

    if (error.status === 429) {
        return "Too many attempts. Please wait a moment and try again.";
    }

    return error.message || "Something went wrong. Please try again.";
}


/*
   Removes old authentication data left by the previous
   local authentication system.

   The central API uses cookies, so the frontend must not
   depend on an old localStorage token.
*/
function clearOldAuthenticationData() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
}


/*
   Escape text for safe insertion into HTML attributes/content
   when building markup strings (used by older comment rendering).
*/
function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[ch]));
}


/* =========================================================
   5. ACCOUNT UI
========================================================= */

/*
   Updates account-related sections based on the current user.

   This function can run on pages that do not contain account
   elements because each element is checked before updating.
*/
function updateAccountUI(user) {
    currentUser = user || null;

    const signedInPanel = getElement("signedInPanel");
    const authForms = getElement("authForms");
    const signedInName = getElement("signedInName");
    const accountButton = getElement("accountButton");
    const accountHeading = getElement("accountHeading");

    const loggedIn = Boolean(currentUser);

    /* Show the signed-in panel when a user is authenticated. */
    if (signedInPanel) {
        signedInPanel.hidden = !loggedIn;
        signedInPanel.style.display = loggedIn ? "" : "none";
    }

    /* Hide the login and signup forms when signed in. */
    if (authForms) {
        authForms.hidden = loggedIn;
        authForms.style.display = loggedIn ? "none" : "";
    }

    /* Display the user's name. */
    if (signedInName) {
        signedInName.textContent = loggedIn
            ? (currentUser.name || currentUser.email)
            : "";
    }

    /* Update the account button if one exists. */
    if (accountButton) {
        accountButton.textContent = loggedIn
            ? "My Account"
            : "Login / Sign Up";
    }

    /* Update the account heading. */
    if (accountHeading) {
        accountHeading.textContent = loggedIn
            ? "Welcome, " + (currentUser.name || "User")
            : "Your Davilanco Account";
    }

    /* Refresh comment forms when authentication changes. */
    updateMusicCommentForms();
}


/*
   Checks the central API for an existing login session.

   This is called when a page loads. It means users do not
   need to log in again every time they visit another page,
   provided their central session cookie is still valid.
*/
async function refreshSession() {
    try {
        const user = await getCentralUser();

        currentUser = user;
        clearOldAuthenticationData();

        updateAccountUI(user);

        sessionChecked = true;

        return user;

    } catch (error) {
        currentUser = null;

        updateAccountUI(null);

        sessionChecked = true;

        /* A 401 simply means the visitor is not logged in. */
        if (error.status !== 401) {
            console.warn("Davilanco session check failed:", error);
        }

        return null;
    }
}


/*
   Logs out the current user and updates the page.

   If the central API logout request fails, the page still
   clears its local user state.
*/
async function handleLogout() {
    try {
        await logoutAccount();

    } catch (error) {
        console.error("Central API logout error:", error);

    } finally {
        currentUser = null;
        clearOldAuthenticationData();

        updateAccountUI(null);

        /* Refresh the page's account-related content. */
        await loadMyComments();
    }
}


/* =========================================================
   6. REGISTRATION FORM
========================================================= */

/*
   Handles the signup form.

   The old signup form may contain firstname, lastname,
   nickname, phone, email and password fields.

   The central API currently accepts name, email and password,
   so firstname and lastname are combined into one name.
*/
async function handleSignup(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const message = getElement("signupMessage") || getElement("accountStatus");

    clearMessage(message);

    const formData = new FormData(form);

    const firstName = String(
        formData.get("firstname") || ""
    ).trim();

    const lastName = String(
        formData.get("lastname") || ""
    ).trim();

    const fullName = [
        firstName,
        lastName
    ].filter(Boolean).join(" ");

    const name = fullName ||
        String(formData.get("name") || "").trim();

    const email = String(
        formData.get("email") || ""
    ).trim();

    const password = String(
        formData.get("password") || ""
    );

    /* Check required fields before contacting the API. */
    if (!name || !email || !password) {
        showMessage(
            message,
            "Please enter your name, email address and password.",
            "error"
        );

        return;
    }

    const submitButton = form.querySelector(
        'button[type="submit"], input[type="submit"]'
    );

    if (submitButton) {
        submitButton.disabled = true;
    }

    try {
        await registerAccount({
            name,
            email,
            password
        });

        showMessage(
            message,
            "Your account has been created successfully. Please log in.",
            "success"
        );

        form.reset();

        /*
           Registration does not automatically log the user in.
           Switch to the login form so the user can sign in.
        */
        showLoginForm();

        const loginEmail = document.querySelector(
            '#loginForm input[name="email"], #loginForm input[name="login"]'
        );

        if (loginEmail) {
            loginEmail.value = email;
        }

    } catch (error) {
        console.error("Signup error:", error);

        showMessage(
            message,
            getAuthErrorMessage(error),
            "error"
        );

    } finally {
        if (submitButton) {
            submitButton.disabled = false;
        }
    }
}


/* =========================================================
   7. LOGIN FORM
========================================================= */

/*
   Handles login using the central API.

   The old login form may call its email field "login".
   The central API expects an email address, so both possible
   field names are supported here.
*/
async function handleLogin(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const message = getElement("loginMessage") || getElement("accountStatus");

    clearMessage(message);

    const formData = new FormData(form);

    const email = String(
        formData.get("email") ||
        formData.get("login") ||
        ""
    ).trim();

    const password = String(
        formData.get("password") || ""
    );

    if (!email || !password) {
        showMessage(
            message,
            "Please enter your email address and password.",
            "error"
        );

        return;
    }

    /*
       The central API currently authenticates with email.
       A username or phone number cannot be used here unless
       the backend is updated to support those identifiers.
    */
    if (!email.includes("@")) {
        showMessage(
            message,
            "Please use your email address to sign in.",
            "error"
        );

        return;
    }

    const submitButton = form.querySelector(
        'button[type="submit"], input[type="submit"]'
    );

    if (submitButton) {
        submitButton.disabled = true;
    }

    try {
        await loginAccount(email, password);

        /*
           The old system stored a Bearer token in localStorage.
           The central API uses a secure cookie instead.
        */
        clearOldAuthenticationData();

        /*
           Retrieve the authenticated user's profile from
           the central API after successful login.
        */
        const user = await getCentralUser();

        currentUser = user;

        updateAccountUI(user);

        showMessage(
            message,
            "Login successful. Welcome back!",
            "success"
        );

        /*
           Load dashboard information after login.
        */
        await loadMyComments();

    } catch (error) {
        console.error("Login error:", error);

        currentUser = null;
        updateAccountUI(null);

        showMessage(
            message,
            getAuthErrorMessage(error),
            "error"
        );

    } finally {
        if (submitButton) {
            submitButton.disabled = false;
        }
    }
}


/* =========================================================
   8. LOGIN AND SIGNUP TABS
========================================================= */

/*
   Displays the login form and hides the signup form.
*/
function showLoginForm() {
    const loginForm = getElement("loginForm");
    const signupForm = getElement("signupForm");

    const loginTab = getElement("loginTab");
    const signupTab = getElement("signupTab");

    if (loginForm) loginForm.hidden = false;
    if (signupForm) signupForm.hidden = true;

    if (loginTab) {
        loginTab.classList.add("active");
        loginTab.setAttribute("aria-selected", "true");
    }
    if (signupTab) {
        signupTab.classList.remove("active");
        signupTab.setAttribute("aria-selected", "false");
    }

    const accountStatus = getElement("accountStatus");
    if (accountStatus) clearMessage(accountStatus);
}


/*
   Displays the signup form and hides the login form.
*/
function showSignupForm() {
    const loginForm = getElement("loginForm");
    const signupForm = getElement("signupForm");

    const loginTab = getElement("loginTab");
    const signupTab = getElement("signupTab");

    if (loginForm) loginForm.hidden = true;
    if (signupForm) signupForm.hidden = false;

    if (loginTab) {
        loginTab.classList.remove("active");
        loginTab.setAttribute("aria-selected", "false");
    }
    if (signupTab) {
        signupTab.classList.add("active");
        signupTab.setAttribute("aria-selected", "true");
    }

    const accountStatus = getElement("accountStatus");
    if (accountStatus) clearMessage(accountStatus);
}


/* =========================================================
   9. NAVIGATION
========================================================= */

/*
   Returns the current navigation bar height for scroll offset.
   Falls back to 70px when the nav element is not found.
*/
function getNavOffset() {
    const nav = document.querySelector("nav");
    return nav ? nav.offsetHeight : 70;
}


/*
   Navigation element helpers.

   Support the current #hamburger / #navLinks markup and the
   older #menuButton naming without depending on one exact ID.
*/
function getNavigationButton() {
    return document.querySelector(
        "#menuButton, #hamburger, [data-nav-toggle], .hamburger"
    );
}

function getNavigationLinks() {
    return document.querySelector(
        "#navLinks, .nav-links, [data-nav-menu]"
    );
}

function setNavigationState(isOpen) {
    const menuButton = getNavigationButton();
    const navLinks = getNavigationLinks();

    if (navLinks) {
        navLinks.classList.toggle("active", isOpen);
    }

    if (menuButton) {
        menuButton.classList.toggle("active", isOpen);
        menuButton.setAttribute("aria-expanded", String(isOpen));
        menuButton.setAttribute(
            "aria-label",
            isOpen ? "Close navigation menu" : "Open navigation menu"
        );
        if (menuButton.tagName === "BUTTON") {
            menuButton.type = "button";
        }
    }
}

/*
   Opens or closes the mobile navigation menu.
   The state is based on the menu itself so the button and menu
   cannot become visually out of sync.
*/
function toggleNavigation() {
    const navLinks = getNavigationLinks();
    if (!navLinks) return;

    setNavigationState(!navLinks.classList.contains("active"));
}

/* Closes the mobile navigation menu and resets its button state. */
function closeNavigation() {
    setNavigationState(false);
}


/*
   Handles smooth scrolling when a visitor clicks an internal
   section link such as #about or #contact.

   Accounts for a fixed/sticky navigation bar by subtracting
   the nav height (same behaviour as the original script).
*/
function handleSmoothScrolling(event) {
    const link = event.currentTarget;
    const targetId = link.getAttribute("href");

    if (!targetId || targetId === "#" || !targetId.startsWith("#")) {
        return;
    }

    const target = document.querySelector(targetId);

    if (!target) return;

    event.preventDefault();

    const offset = getNavOffset();

    window.scrollTo({
        top: target.offsetTop - offset + 5,
        behavior: "smooth"
    });

    closeNavigation();
}


/*
   Highlights the navigation link for the section currently
   visible on the page.

   Uses the same offset calculation as the original script so
   the active state matches the visual position under a fixed header.
*/
function updateActiveNavigation() {
    const sections = document.querySelectorAll("section[id]");
    const navItems = document.querySelectorAll(".nav-links li a, #navLinks a[href^='#']");

    if (!sections.length || !navItems.length) return;

    const offset = getNavOffset();
    let current = "";

    sections.forEach(section => {
        const top = section.offsetTop - offset - 60;

        if (
            window.pageYOffset >= top &&
            window.pageYOffset < top + section.clientHeight
        ) {
            current = section.id;
        }
    });

    navItems.forEach(a => {
        a.classList.remove("active");

        if (a.getAttribute("href") === "#" + current) {
            a.classList.add("active");
        }
    });
}


/* =========================================================
   10. AUDIO AND VIDEO SYNCHRONIZATION
========================================================= */

/*
   Pauses all other audio, video and YouTube players when one
   starts playing. Prevents multiple tracks from playing at once.
*/
function pauseOtherMedia(active) {
    /* Pause native audio / video elements. */
    document.querySelectorAll("audio, video").forEach(media => {
        if (media !== active && !media.paused) {
            media.pause();
        }
    });

    /* Pause every tracked YouTube player except the active one. */
    youtubePlayers.forEach(player => {
        try {
            if (
                player !== active &&
                player.getPlayerState &&
                player.getPlayerState() === YT.PlayerState.PLAYING
            ) {
                player.pauseVideo();
            }
        } catch (_) {
            /* Ignore players that are not ready. */
        }
    });
}


/*
   Registers audio and video players so they pause other
   media whenever playback begins.
*/
function initializeMediaSynchronization() {
    document.querySelectorAll("audio, video").forEach(media => {
        /* Avoid attaching the listener more than once. */
        if (media.dataset.mediaSync === "true") return;

        media.dataset.mediaSync = "true";

        media.addEventListener("play", () => {
            pauseOtherMedia(media);
        });
    });
}


/* =========================================================
   11. YOUTUBE EMBEDS
========================================================= */

/*
   Prepares YouTube iframes for the iframe API and loads the
   official YouTube API script when needed.
*/
function prepareYouTubeFrames() {
    const youtubeFrames = [
        ...document.querySelectorAll(
            'iframe[src*="youtube.com/embed/"], iframe[src*="youtube-nocookie.com/embed/"]'
        )
    ];

    if (!youtubeFrames.length) return [];

    youtubeFrames.forEach(frame => {
        try {
            const url = new URL(frame.src, location.href);
            url.searchParams.set("enablejsapi", "1");
            url.searchParams.set("origin", location.origin);
            frame.src = url.toString();
        } catch (_) {
            /* Ignore malformed src values. */
        }
    });

    return youtubeFrames;
}


/*
   Creates YT.Player instances for supported iframe embeds.
   When a YouTube player starts playing, other media is paused.
*/
function initializeYouTubePlayers() {
    if (!window.YT || !window.YT.Player) return;

    const frames = [
        ...document.querySelectorAll(
            'iframe[src*="youtube.com/embed/"], iframe[src*="youtube-nocookie.com/embed/"]'
        )
    ];

    frames.forEach((frame, index) => {
        if (frame.dataset.mediaPlayerReady === "true") return;

        if (!frame.id) {
            frame.id = "davilanco-youtube-" + index;
        }

        frame.dataset.mediaPlayerReady = "true";

        try {
            const player = new YT.Player(frame, {
                events: {
                    onStateChange: event => {
                        if (event.data === YT.PlayerState.PLAYING) {
                            pauseOtherMedia(player);
                        }
                    }
                }
            });

            youtubePlayers.add(player);
        } catch (error) {
            console.warn("Could not initialize YouTube player:", error);
        }
    });
}


/*
   Loads the official YouTube iframe API when the page contains
   YouTube embeds. Chains any previously registered ready handler.
*/
function loadYouTubeAPI() {
    const frames = prepareYouTubeFrames();

    if (!frames.length) return;

    /* API already available. */
    if (window.YT && window.YT.Player) {
        initializeYouTubePlayers();
        return;
    }

    /* Preserve any existing ready callback. */
    const previousReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = function () {
        if (typeof previousReady === "function") {
            previousReady();
        }
        initializeYouTubePlayers();
    };

    if (!document.querySelector('script[data-youtube-iframe-api]')) {
        const api = document.createElement("script");
        api.src = "https://www.youtube.com/iframe_api";
        api.async = true;
        api.dataset.youtubeIframeApi = "true";
        document.head.append(api);
    }
}


/* =========================================================
   12. FOOTER
========================================================= */

/*
   Updates the footer copyright year automatically.
*/
function updateFooterYear() {
    const year = new Date().getFullYear();

    /* Preferred modern approach. */
    document.querySelectorAll("[data-current-year]").forEach(element => {
        element.textContent = year;
    });

    /*
       Also supports the existing footer pattern from the
       original script: a <footer><p> containing the copyright.
    */
    const yearSpan = document.querySelector("footer p");

    if (yearSpan) {
        const text = yearSpan.textContent || "";

        if (text.includes("Davilanco") || text.includes("©")) {
            yearSpan.innerHTML =
                "© " + year + " Davilanco.com | FELO ME Out Now";
        }
    }
}


/* =========================================================
   13. SUPPORT MESSAGE FEED
========================================================= */

/*
   Loads the existing public support message feed.

   This endpoint is separate from the central authentication
   API and is intentionally left unchanged.
*/
async function loadSupportFeed() {
    const feed = getElement("postsFeed");

    if (!feed) return;

    try {
        const response = await fetch(
            "https://davilanco-api.davilanco.workers.dev",
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!response.ok) {
            throw new Error("Could not load support messages.");
        }

        const data = await response.json();

        const posts = Array.isArray(data)
            ? data
            : data.posts || [];

        feed.replaceChildren();

        if (!posts.length) {
            feed.textContent = "No messages yet.";
            return;
        }

        posts.forEach(post => {
            const card = document.createElement("div");
            card.className = "support-card";
            card.style.cssText = "margin-bottom:15px;text-align:left";

            const h = document.createElement("h4");
            h.textContent = post.name || "Listener";

            const p = document.createElement("p");
            p.textContent = post.message || "";

            const small = document.createElement("small");
            small.textContent = post.created_at
                ? new Date(post.created_at).toLocaleString()
                : "";

            card.append(h, p, small);
            feed.appendChild(card);
        });

    } catch (error) {
        console.error("Support feed error:", error);
        feed.textContent = "Unable to load messages right now.";
    }
}


/*
   Sends a new support message to the existing support endpoint.
*/
async function submitSupportMessage(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const messageElement =
        getElement("postMessage") ||
        getElement("accountStatus");

    const formData = new FormData(form);

    const name = String(
        formData.get("name") || ""
    ).trim();

    const message = String(
        formData.get("message") || ""
    ).trim();

    if (!name || !message) {
        if (messageElement) {
            showMessage(
                messageElement,
                "Please enter your name and message.",
                "error"
            );
        } else {
            alert("Please enter your name and message.");
        }
        return;
    }

    try {
        const response = await fetch(
            "https://davilanco-api.davilanco.workers.dev",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name,
                    message
                })
            }
        );

        if (!response.ok) {
            throw new Error("Could not send your message.");
        }

        form.reset();
        await loadSupportFeed();

        if (messageElement) {
            showMessage(
                messageElement,
                "Your message has been sent. Waiting for approval ❤️",
                "success"
            );
        } else {
            alert("Post sent! Waiting for approval ❤️");
        }

    } catch (error) {
        console.error("Support message error:", error);

        if (messageElement) {
            showMessage(
                messageElement,
                error.message || "Unable to send your message.",
                "error"
            );
        } else {
            alert("Could not send your post. Please try again.");
        }
    }
}


/* =========================================================
   14. MUSIC API
========================================================= */

/*
   Loads the music list from the existing /api/music endpoint.

   This endpoint is intentionally unchanged during the central
   authentication migration.
*/
async function loadMusic() {
    const musicGrid = getElement("musicGrid");
    const musicCount = getElement("musicCount");

    if (!musicGrid) return;

    try {
        const response = await fetch("/api/music", {
            method: "GET",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Could not load music.");
        }

        const data = await response.json();

        const tracks = Array.isArray(data)
            ? data
            : data.music || data.tracks || [];

        if (musicCount) {
            musicCount.textContent =
                tracks.length +
                " " +
                (tracks.length === 1 ? "track" : "tracks");
        }

        renderTracks(tracks);

    } catch (error) {
        console.error("Music loading error:", error);

        if (musicCount) musicCount.textContent = "";
        musicGrid.innerHTML =
            '<p class="muted">Music could not be loaded. Please try again later.</p>';
    }
}


/*
   Builds the music cards from the tracks returned by /api/music.

   Restores the richer card layout from the original script
   (cover art, download button, comments section).
*/
function renderTracks(tracks) {
    const musicGrid = getElement("musicGrid");

    if (!musicGrid) return;

    musicGrid.replaceChildren();

    if (!tracks.length) {
        musicGrid.innerHTML =
            '<p class="muted">No audio files were found in the music folder yet. Add an audio file to /music in GitHub and it will appear here automatically.</p>';
        return;
    }

    tracks.forEach(track => {
        const trackId = String(track.id || track.track_id || track.title || "");
        const title = track.title || track.name || "Untitled Track";
        const audioSrc = track.audio || track.url || track.src || "";
        const imageSrc = track.image || track.cover || track.thumbnail || "";
        const downloadName = track.downloadName || title;

        const card = document.createElement("article");
        card.className = "music-card";
        card.id = "track-" + trackId;

        /* Cover art. */
        const coverWrap = document.createElement("div");
        coverWrap.className = "music-cover-wrap";

        if (imageSrc) {
            const img = document.createElement("img");
            img.className = "music-cover";
            img.src = imageSrc;
            img.alt = title + " cover art";
            img.loading = "lazy";
            coverWrap.appendChild(img);
        } else {
            const placeholder = document.createElement("div");
            placeholder.className = "music-cover";
            coverWrap.appendChild(placeholder);
        }

        card.appendChild(coverWrap);

        /* Content. */
        const content = document.createElement("div");
        content.className = "music-card-content";

        const h3 = document.createElement("h3");
        h3.textContent = title;
        content.appendChild(h3);

        const desc = document.createElement("p");
        desc.className = "track-description";
        desc.textContent = track.description || "Davilanco";
        content.appendChild(desc);

        if (audioSrc) {
            const audio = document.createElement("audio");
            audio.controls = true;
            audio.preload = "none";
            audio.src = audioSrc;
            content.appendChild(audio);

            /* Synchronize this newly created player. */
            audio.addEventListener("play", () => {
                pauseOtherMedia(audio);
            });

            const download = document.createElement("a");
            download.className = "btn btn-download";
            download.href = audioSrc;
            download.download = downloadName;
            download.textContent = "⬇ Download audio";
            content.appendChild(download);
        }

        card.appendChild(content);

        /* Comments section. */
        const commentsSection = document.createElement("section");
        commentsSection.className = "track-comments";

        const commentsHeading = document.createElement("h4");
        commentsHeading.textContent = "Comments";
        commentsSection.appendChild(commentsHeading);

        const commentsList = document.createElement("div");
        commentsList.className = "comment-list";
        commentsList.dataset.comments = trackId;
        commentsList.innerHTML = '<p class="muted">Loading comments…</p>';
        commentsSection.appendChild(commentsList);

        const commentForm = document.createElement("form");
        commentForm.className = "comment-form music-comment-form";
        commentForm.dataset.track = trackId;
        commentForm.dataset.trackId = trackId;

        const label = document.createElement("label");
        label.className = "muted";
        label.htmlFor = "comment-" + trackId;
        label.textContent = "Add your comment";
        commentForm.appendChild(label);

        const textarea = document.createElement("textarea");
        textarea.id = "comment-" + trackId;
        textarea.name = "comment";
        textarea.maxLength = 1000;
        textarea.required = true;
        commentForm.appendChild(textarea);

        const button = document.createElement("button");
        button.className = "btn";
        button.type = "submit";
        commentForm.appendChild(button);

        const commentMessage = document.createElement("p");
        commentMessage.className = "comment-message status-message";
        commentForm.appendChild(commentMessage);

        commentsSection.appendChild(commentForm);
        card.appendChild(commentsSection);

        commentForm.addEventListener("submit", handleMusicComment);

        musicGrid.appendChild(card);

        /* Load public comments for this track. */
        loadTrackComments(trackId, commentsList);
    });

    updateMusicCommentForms();
    initializeMediaSynchronization();
}


/* =========================================================
   15. PUBLIC MUSIC COMMENTS
========================================================= */

/*
   Loads public comments for one music track.

   Public comment retrieval does not require a user session.
*/
async function loadTrackComments(trackId, container) {
    if (!container || !trackId) return;

    try {
        const response = await fetch(
            "/api/music-comments?track=" + encodeURIComponent(trackId),
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!response.ok) {
            throw new Error("Could not load comments.");
        }

        const data = await response.json();

        const comments = Array.isArray(data)
            ? data
            : data.comments || [];

        container.replaceChildren();

        if (!comments.length) {
            container.innerHTML =
                '<p class="muted">No comments yet. Start the conversation.</p>';
            return;
        }

        comments.forEach(comment => {
            const article = document.createElement("article");
            article.className = "comment-item music-comment";

            const meta = document.createElement("div");
            meta.className = "comment-meta";

            const strong = document.createElement("strong");
            strong.textContent =
                comment.nickname ||
                comment.username ||
                comment.name ||
                [comment.firstname, comment.lastname].filter(Boolean).join(" ") ||
                "Listener";

            const time = document.createElement("time");
            time.textContent = comment.created_at || "";

            meta.append(strong, time);

            const body = document.createElement("p");
            body.className = "comment-body";
            body.textContent = comment.comment || comment.message || "";

            article.append(meta, body);
            container.appendChild(article);
        });

    } catch (error) {
        console.error("Track comments error:", error);
        container.innerHTML =
            '<p class="muted">Comments are temporarily unavailable.</p>';
    }
}


/*
   Updates the music comment forms when the account login state
   changes.

   The existing comment endpoint still requires its old Bearer
   token. A central API session cookie alone is not sufficient
   for posting comments yet.
*/
function updateMusicCommentForms() {
    document.querySelectorAll(".music-comment-form, .comment-form").forEach(form => {
        const input = form.querySelector("textarea");
        const button = form.querySelector('button[type="submit"]');
        const message = form.querySelector(".comment-message");

        if (!input || !button) return;

        if (!currentUser) {
            input.placeholder = "Log in to leave a comment";
            input.disabled = true;
            button.disabled = true;
            button.textContent = "Log in to comment";

            if (message) {
                message.textContent = "Please log in to comment.";
            }
        } else {
            input.placeholder = "What do you think of this track?";
            input.disabled = false;
            button.disabled = false;
            button.textContent = "Post comment";

            if (message) {
                message.textContent = "";
            }
        }
    });
}


/*
   Submits a comment to the existing music-comments endpoint.

   IMPORTANT:
   This old endpoint requires the old Bearer-token session.
   The central API cookie does not authenticate it yet.

   This handler keeps the existing endpoint in place and
   displays a clear message if the backend rejects the request.
*/
async function handleMusicComment(event) {
    event.preventDefault();

    const form = event.currentTarget;

    const message = form.querySelector(".comment-message");
    const input = form.querySelector("textarea");
    const button = form.querySelector('button[type="submit"]');

    const trackId = form.dataset.trackId || form.dataset.track;

    if (!currentUser) {
        const account = getElement("account");
        if (account) {
            account.scrollIntoView({ behavior: "smooth" });
        }
        showLoginForm();

        showMessage(
            message || getElement("accountStatus"),
            "Log in to your account before commenting.",
            "error"
        );
        return;
    }

    const comment = String(input?.value || "").trim();

    if (!comment) {
        showMessage(message, "Please enter a comment.", "error");
        return;
    }

    if (button) {
        button.disabled = true;
        button.textContent = "Posting…";
    }

    try {
        const response = await fetch("/api/music-comments", {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                track_id: trackId,
                track: trackId,
                comment
            })
        });

        const data = await response.json();

        if (!response.ok || data.ok === false) {
            const error = new Error(
                data.error || "Could not post your comment."
            );
            error.status = response.status;
            throw error;
        }

        if (input) input.value = "";

        showMessage(message, "Your comment has been posted.", "success");

        const commentsList =
            form.parentElement?.querySelector(".comment-list, .comments-list") ||
            document.querySelector('[data-comments="' + CSS.escape(trackId) + '"]');

        if (commentsList) {
            await loadTrackComments(trackId, commentsList);
        }

    } catch (error) {
        console.error("Comment submission error:", error);

        if (error.status === 401) {
            showMessage(
                message,
                "Your central account is signed in, but this comments endpoint still uses the old authentication system. Comment posting will work after that endpoint is migrated.",
                "error"
            );
        } else {
            showMessage(
                message,
                error.message || "Unable to post your comment.",
                "error"
            );
        }

    } finally {
        if (button) {
            button.disabled = !currentUser;
            button.textContent = currentUser ? "Post comment" : "Log in to comment";
        }
    }
}


/* =========================================================
   16. DASHBOARD
========================================================= */

/*
   Loads the user's dashboard information.

   The central API supplies the current user's profile.
   The old music-comments endpoint is then asked for the
   user's comment history.

   That history request may return 401 until the old endpoint
   is migrated to central authentication.
*/
async function loadMyComments() {
    const dashboardMessage = getElement("dashboardMessage");
    const myComments = getElement("myComments");

    if (!myComments && !dashboardMessage) return;

    if (!currentUser) {
        if (dashboardMessage) {
            showMessage(
                dashboardMessage,
                "Please log in to view your dashboard.",
                "error"
            );
        }

        if (myComments) {
            myComments.replaceChildren();

            const loginLink = document.createElement("a");
            loginLink.className = "btn";
            loginLink.href = "music.html#account";
            loginLink.textContent = "Log in / Create account";

            myComments.appendChild(loginLink);
        }

        return;
    }

    /*
       Display profile details from the central API.
       These values are available even if old comment history
       cannot yet be loaded.
    */
    renderDashboardProfile(currentUser);

    if (dashboardMessage) {
        showMessage(
            dashboardMessage,
            "Your account is signed in. Loading your comment history...",
            "info"
        );
    }

    if (!myComments) return;

    myComments.replaceChildren();

    try {
        const response = await fetch(
            "/api/music-comments?mine=1",
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        const data = await response.json();

        if (!response.ok || data.ok === false) {
            const error = new Error(
                data.error || "Could not load your comments."
            );
            error.status = response.status;
            throw error;
        }

        const comments = Array.isArray(data)
            ? data
            : data.comments || [];

        const commentCount = getElement("commentCount");
        if (commentCount) {
            commentCount.textContent =
                comments.length +
                " comment" +
                (comments.length === 1 ? "" : "s");
        }

        renderMyComments(comments);

        if (dashboardMessage) {
            showMessage(
                dashboardMessage,
                "Your dashboard has been loaded.",
                "success"
            );
        }

    } catch (error) {
        console.error("Dashboard comments error:", error);

        if (error.status === 401) {
            if (dashboardMessage) {
                showMessage(
                    dashboardMessage,
                    "Your central account is signed in. Your comment history will appear after the existing comments endpoint is migrated to central authentication.",
                    "info"
                );
            }
        } else if (dashboardMessage) {
            showMessage(
                dashboardMessage,
                "Your profile is available, but your comment history could not be loaded.",
                "error"
            );
        }
    }
}


/*
   Displays the user's central API profile information.

   The function supports several possible existing dashboard
   element IDs so it can work with the current dashboard layout.
*/
function renderDashboardProfile(user) {
    if (!user) return;

    const name = user.name || "Davilanco User";
    const email = user.email || "";

    const nameElements = [
        "dashboardName",
        "profileName",
        "userName",
        "signedInName"
    ];

    const emailElements = [
        "dashboardEmail",
        "profileEmail",
        "userEmail"
    ];

    nameElements.forEach(id => {
        const element = getElement(id);
        if (element) element.textContent = name;
    });

    emailElements.forEach(id => {
        const element = getElement(id);
        if (element) element.textContent = email;
    });

    const nicknameEl = getElement("profileNickname");
    if (nicknameEl) {
        nicknameEl.textContent = user.nickname ? "@" + user.nickname : "";
    }

    const roleElement = getElement("dashboardRole");
    if (roleElement) {
        roleElement.textContent = user.role || "customer";
    }

    const heading = getElement("dashboardHeading") || getElement("accountHeading");
    if (heading) {
        heading.textContent = "Welcome, " + name;
    }

    /* Avatar support (initial letter or photo). */
    const avatar = getElement("profileAvatar");
    if (avatar) {
        const initial = (name[0] || "D").toUpperCase();

        if (typeof user.photo === "string" && /^https:\/\//i.test(user.photo)) {
            const img = document.createElement("img");
            img.src = user.photo;
            img.alt = "Profile image";
            img.referrerPolicy = "no-referrer";
            img.onerror = () => {
                avatar.textContent = initial;
            };
            avatar.replaceChildren(img);
        } else {
            avatar.textContent = initial;
        }
    }

    const profileCard = getElement("profileCard");
    if (profileCard) {
        profileCard.hidden = false;
    }
}


/*
   Displays the user's previous comments.

   Delete buttons are retained for compatibility with the
   existing dashboard, but deletion will also require the
   old endpoint to accept central authentication.
*/
function renderMyComments(comments) {
    const container = getElement("myComments");

    if (!container) return;

    container.replaceChildren();

    if (!comments.length) {
        container.innerHTML =
            '<div class="empty-comments">You have not commented on any music yet. <a href="music.html">Listen to music and leave the first comment.</a></div>';
        return;
    }

    comments.forEach(comment => {
        const item = document.createElement("article");
        item.className = "my-comment dashboard-comment";

        const top = document.createElement("div");
        top.className = "my-comment-top";

        const track = document.createElement("span");
        track.className = "comment-track";
        track.textContent =
            comment.track_title ||
            comment.track_id ||
            comment.track ||
            "Music comment";

        const time = document.createElement("time");
        time.textContent = comment.created_at || "";

        top.append(track, time);

        const text = document.createElement("p");
        text.textContent = comment.comment || comment.message || "";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-comment";
        deleteButton.textContent = "Delete comment";
        deleteButton.dataset.delete = String(comment.id || "");

        deleteButton.addEventListener("click", async () => {
            if (!confirm("Delete this comment? This cannot be undone.")) return;

            deleteButton.disabled = true;
            deleteButton.textContent = "Deleting…";

            try {
                await deleteMyComment(comment.id);
            } catch (_) {
                deleteButton.disabled = false;
                deleteButton.textContent = "Delete comment";
            }
        });

        item.append(top, text, deleteButton);
        container.appendChild(item);
    });
}


/*
   Deletes one of the user's comments using the existing
   music-comments endpoint.

   If the old endpoint rejects the central session, a friendly
   message explains that the endpoint needs migration.
*/
async function deleteMyComment(commentId) {
    if (!commentId) return;

    const dashboardMessage = getElement("dashboardMessage");

    try {
        const response = await fetch(
            "/api/music-comments?id=" + encodeURIComponent(commentId),
            {
                method: "DELETE",
                credentials: "same-origin"
            }
        );

        const data = await response.json();

        if (!response.ok || data.ok === false) {
            const error = new Error(
                data.error || "Could not delete this comment."
            );
            error.status = response.status;
            throw error;
        }

        showMessage(
            dashboardMessage,
            "Comment deleted successfully.",
            "success"
        );

        await loadMyComments();

    } catch (error) {
        console.error("Comment deletion error:", error);

        if (error.status === 401) {
            showMessage(
                dashboardMessage,
                "Your central account is signed in, but the existing comments endpoint still requires the old authentication system.",
                "error"
            );
        } else {
            showMessage(
                dashboardMessage,
                error.message || "Unable to delete this comment.",
                "error"
            );
        }

        throw error;
    }
}


/* =========================================================
   17. DASHBOARD LOGOUT
========================================================= */

/*
   Logs out from the dashboard and returns the visitor to
   the account section of the music page.
*/
async function handleDashboardLogout() {
    await handleLogout();
    window.location.href = "music.html#account";
}


/* =========================================================
   18. INITIALIZE EVENT LISTENERS
========================================================= */

/*
   Connects the login, signup, logout, navigation, support
   and dashboard buttons to their corresponding functions.

   This function runs once after the HTML document is ready.
*/
function initializeEventListeners() {

    /*
       Navigation controls use delegated clicks so they continue
       working if the header/menu is replaced or rendered later.
       Marking the listener prevents duplicate initialization.
    */
    if (!document.documentElement.dataset.dvlNavigationBound) {
        document.documentElement.dataset.dvlNavigationBound = "true";

        document.addEventListener("click", event => {
            const menuButton = event.target.closest(
                "#menuButton, #hamburger, [data-nav-toggle], .hamburger"
            );

            if (menuButton) {
                event.preventDefault();
                toggleNavigation();
                return;
            }

            const navLink = event.target.closest(
                "#navLinks a, .nav-links a, [data-nav-menu] a"
            );

            if (navLink) {
                closeNavigation();
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeNavigation();
            }
        });

        document.addEventListener("click", event => {
            const navLinks = getNavigationLinks();
            const menuButton = getNavigationButton();

            if (
                navLinks &&
                navLinks.classList.contains("active") &&
                !event.target.closest("#navLinks, .nav-links, [data-nav-menu]") &&
                !(menuButton && menuButton.contains(event.target))
            ) {
                closeNavigation();
            }
        });
    }

    /* Smooth scrolling for internal navigation links. */
    document.querySelectorAll('a[href^="#"]').forEach(link => {
        if (link.dataset.dvlSmoothBound === "true") return;
        link.dataset.dvlSmoothBound = "true";
        link.addEventListener("click", handleSmoothScrolling);
    });

    /* Active navigation highlighting on scroll. */
    window.addEventListener("scroll", updateActiveNavigation, { passive: true });

    if (!window.datasetDvlNavResizeBound) {
        window.datasetDvlNavResizeBound = "true";
        window.addEventListener("resize", () => {
            if (window.innerWidth > 768) closeNavigation();
        }, { passive: true });
    }

    /* Login form. */
    const loginForm = getElement("loginForm");
    if (loginForm) {
        loginForm.addEventListener("submit", handleLogin);
    }

    /* Signup form. */
    const signupForm = getElement("signupForm");
    if (signupForm) {
        signupForm.addEventListener("submit", handleSignup);
    }

    /* Login and signup tabs. */
    const loginTab = getElement("loginTab");
    const signupTab = getElement("signupTab");

    if (loginTab) {
        loginTab.addEventListener("click", showLoginForm);
    }

    if (signupTab) {
        signupTab.addEventListener("click", showSignupForm);
    }

    /* General logout button. */
    const logoutButton = getElement("logoutButton");
    if (logoutButton) {
        logoutButton.addEventListener("click", handleLogout);
    }

    /* Dashboard logout button. */
    const dashboardLogout = getElement("dashboardLogout");
    if (dashboardLogout) {
        dashboardLogout.addEventListener("click", handleDashboardLogout);
    }

    /* Support message form. */
    const postForm = getElement("postForm");
    if (postForm) {
        postForm.addEventListener("submit", submitSupportMessage);
    }
}


/* =========================================================
   19. PAGE INITIALIZATION
========================================================= */

/*
   Initializes all features when the HTML document has loaded.

   Each feature checks whether its required HTML elements exist,
   allowing this same script.js to be used across different
   pages of the Davilanco website.
*/
async function initializeDavilancoWebsite() {

    /* Connect all available event listeners. */
    initializeEventListeners();

    /* Update the copyright year. */
    updateFooterYear();

    /* Initialize audio and video synchronization. */
    initializeMediaSynchronization();

    /* Load the YouTube iframe API if needed. */
    loadYouTubeAPI();

    /* Load the existing public support feed. */
    loadSupportFeed();

    /* Load the existing music list where applicable. */
    await loadMusic();

    /*
       Check the central API session.

       This must happen before loading the dashboard so the
       dashboard knows whether the visitor is authenticated.
    */
    await refreshSession();

    /* Load dashboard comments if this is the dashboard page. */
    await loadMyComments();

    /* Initialize YouTube players if the API is already ready. */
    initializeYouTubePlayers();

    /* Set initial active nav state. */
    updateActiveNavigation();
}


/* =========================================================
   20. START THE WEBSITE
========================================================= */

/*
   Waits until the HTML document is ready before initializing
   the Davilanco website.
*/
if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeDavilancoWebsite
    );
} else {
    initializeDavilancoWebsite();
}


/* =========================================================
   END OF DAVILANCO SCRIPT
========================================================= */
