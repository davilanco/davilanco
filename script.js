/* =========================================================
   DAVILANCO MAIN WEBSITE
   Central API: https://api.davilanco.com

   This file handles:
   - Navigation
   - Smooth scrolling
   - Active navigation links
   - Audio and video synchronization
   - YouTube embeds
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
            ? currentUser.name || currentUser.email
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
    const message = getElement("signupMessage");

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
        const loginTab = getElement("loginTab");

        if (loginTab) {
            loginTab.click();
        }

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
    const message = getElement("loginMessage");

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

    if (loginTab) loginTab.classList.add("active");
    if (signupTab) signupTab.classList.remove("active");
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

    if (loginTab) loginTab.classList.remove("active");
    if (signupTab) signupTab.classList.add("active");
}

/* =========================================================
   9. NAVIGATION - FIXED TO MATCH OLD SCRIPT
========================================================= */

function toggleNavigation() {
    const hamburger = getElement("hamburger") || getElement("menuButton");
    const navLinks = getElement("navLinks");
    if (!navLinks) return;
    const isOpen = navLinks.classList.toggle("active");
    if (hamburger) {
        hamburger.classList.toggle("active", isOpen);
        hamburger.setAttribute("aria-expanded", String(isOpen));
    }
}

function closeNavigation() {
    const hamburger = getElement("hamburger") || getElement("menuButton");
    const navLinks = getElement("navLinks");
    if (navLinks) navLinks.classList.remove("active");
    if (hamburger) {
        hamburger.classList.remove("active");
        hamburger.setAttribute("aria-expanded", "false");
    }
}

function handleSmoothScrolling(event) {
    const link = event.currentTarget;
    const targetId = link.getAttribute("href");
    if (!targetId || !targetId.startsWith("#") || targetId === "#") return;
    const target = document.querySelector(targetId);
    if (!target) return;
    event.preventDefault();
    const nav = document.querySelector("nav");
    const navHeight = nav ? nav.offsetHeight : 70;
    window.scrollTo({
        top: target.offsetTop - navHeight + 5,
        behavior: "smooth"
    });
    closeNavigation();
}

function updateActiveNavigation() {
    const nav = document.querySelector("nav");
    const navHeight = nav ? nav.offsetHeight : 70;
    const sections = document.querySelectorAll("section[id]");
    const navItems = document.querySelectorAll(".nav-links li a, #navLinks a");
    if (!sections.length || !navItems.length) return;
    let current = "";
    sections.forEach(section => {
        const top = section.offsetTop - navHeight - 60;
        if (window.pageYOffset >= top && window.pageYOffset < top + section.clientHeight) {
            current = section.id;
        }
    });
    navItems.forEach(a => {
        a.classList.toggle("active", a.getAttribute("href") === "#" + current);
    });
}

// Call this on scroll - add inside initializeEventListeners:
window.addEventListener("scroll", updateActiveNavigation);

/* =========================================================
   9. NAVIGATION
========================================================= */

/*
   Opens or closes the mobile navigation menu.
*/
function toggleNavigation() {
    const menuButton = getElement("menuButton");
    const navLinks = getElement("navLinks");

    if (!navLinks) return;

    const isOpen = navLinks.classList.toggle("active");

    if (menuButton) {
        menuButton.setAttribute(
            "aria-expanded",
            String(isOpen)
        );
    }
}


/*
   Closes the mobile navigation menu.

   This is useful after a visitor clicks a navigation link.
*/
function closeNavigation() {
    const menuButton = getElement("menuButton");
    const navLinks = getElement("navLinks");

    if (navLinks) {
        navLinks.classList.remove("active");
    }

    if (menuButton) {
        menuButton.setAttribute("aria-expanded", "false");
    }
}


/*
   Handles smooth scrolling when a visitor clicks an internal
   section link such as #about or #contact.
*/
function handleSmoothScrolling(event) {
    const link = event.currentTarget;
    const targetId = link.getAttribute("href");

    if (!targetId || !targetId.startsWith("#")) return;

    const target = document.querySelector(targetId);

    if (!target) return;

    event.preventDefault();

    target.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    closeNavigation();
}


/*
   Highlights the navigation link for the section currently
   visible on the page.
*/
function updateActiveNavigation() {
    const sections = document.querySelectorAll(
        "section[id], main[id]"
    );

    const navLinks = document.querySelectorAll(
        '#navLinks a[href^="#"]'
    );

    if (!sections.length || !navLinks.length) return;

    let currentSection = "";

    sections.forEach(section => {
        const sectionTop = section.getBoundingClientRect().top;

        if (sectionTop <= 150) {
            currentSection = section.id;
        }
    });

    navLinks.forEach(link => {
        const linkTarget = link.getAttribute("href");

        link.classList.toggle(
            "active",
            linkTarget === "#" + currentSection
        );
    });
}


/* =========================================================
   10. AUDIO AND VIDEO SYNCHRONIZATION
========================================================= */

/*
   Pauses all other audio and video players when one player
   starts playing.

   This prevents multiple music tracks or videos from playing
   simultaneously.
*/
function pauseOtherMedia(activeMedia) {
    document.querySelectorAll("audio, video").forEach(media => {
        if (media !== activeMedia) {
            media.pause();
        }
    });

    /*
       Also pause YouTube embeds when native media starts.
    */
    if (window.YT && window.YT.get) {
        document.querySelectorAll("iframe").forEach(frame => {
            try {
                const player = window.YT.get(frame.id);

                if (player && activeMedia !== frame) {
                    player.pauseVideo();
                }
            } catch (error) {
                /* Ignore embeds that are not YouTube players. */
            }
        });
    }
}


/*
   Registers audio and video players so they pause other
   media whenever playback begins.
*/
function initializeMediaSynchronization() {
    document.querySelectorAll("audio, video").forEach(media => {
        media.addEventListener("play", () => {
            pauseOtherMedia(media);
        });
    });
}


/* =========================================================
   11. YOUTUBE EMBEDS
========================================================= */

/*
   Loads the official YouTube iframe API when the page contains
   YouTube embeds.

   The API allows the website to control embedded YouTube
   players and synchronize them with other media.
*/
function loadYouTubeAPI() {
    const hasYouTube = document.querySelector(
        'iframe[src*="youtube.com"], iframe[src*="youtu.be"]'
    );

    if (!hasYouTube) return;

    if (document.getElementById("youtube-iframe-api")) return;

    const script = document.createElement("script");

    script.id = "youtube-iframe-api";
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;

    document.head.appendChild(script);
}


/*
   Creates YouTube player instances for supported iframe embeds.

   When a YouTube player starts playing, other media players
   are paused.
*/
function initializeYouTubePlayers() {
    if (!window.YT || !window.YT.Player) return;

    const frames = document.querySelectorAll(
        'iframe[src*="youtube.com/embed/"]'
    );

    frames.forEach((frame, index) => {
        if (frame.dataset.youtubeInitialized === "true") return;

        if (!frame.id) {
            frame.id = "davilanco-youtube-" + index;
        }

        frame.dataset.youtubeInitialized = "true";

        try {
            new YT.Player(frame.id, {
                events: {
                    onStateChange: function (event) {
                        if (event.data === YT.PlayerState.PLAYING) {
                            pauseOtherMedia(frame);
                        }
                    }
                }
            });

        } catch (error) {
            console.warn("Could not initialize YouTube player:", error);
        }
    });
}


/*
   YouTube calls this function after its iframe API has loaded.
*/
window.onYouTubeIframeAPIReady = function () {
    initializeYouTubePlayers();
};


/* =========================================================
   12. FOOTER
========================================================= */

/*
   Updates the footer copyright year automatically.
*/
function updateFooterYear() {
    const year = new Date().getFullYear();

    document.querySelectorAll("[data-current-year]").forEach(element => {
        element.textContent = year;
    });

    /*
       Also supports the existing footer if it does not use
       the data-current-year attribute.
    */
    const footer = document.querySelector("footer");

    if (footer) {
        const footerText = footer.textContent;

        if (footerText.includes("Davilanco.com")) {
            footer.innerHTML = footer.innerHTML.replace(
                /©\s*\d{4}/,
                "© " + year
            );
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
            const item = document.createElement("div");
            item.className = "support-post";

            const name = document.createElement("strong");
            name.textContent = post.name || "Visitor";

            const message = document.createElement("p");
            message.textContent = post.message || "";

            item.append(name, message);

            feed.appendChild(item);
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
    const messageElement = getElement("postMessage");

    const formData = new FormData(form);

    const name = String(
        formData.get("name") || ""
    ).trim();

    const message = String(
        formData.get("message") || ""
    ).trim();

    if (!name || !message) {
        showMessage(
            messageElement,
            "Please enter your name and message.",
            "error"
        );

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

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Could not send your message."
            );
        }

        showMessage(
            messageElement,
            "Your message has been sent.",
            "success"
        );

        form.reset();

        await loadSupportFeed();

    } catch (error) {
        console.error("Support message error:", error);

        showMessage(
            messageElement,
            error.message || "Unable to send your message.",
            "error"
        );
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
            musicCount.textContent = tracks.length;
        }

        renderTracks(tracks);

    } catch (error) {
        console.error("Music loading error:", error);

        musicGrid.textContent = "Unable to load music right now.";
    }
}


/*
   Builds the music cards from the tracks returned by /api/music.

   Text fields are inserted using textContent to avoid treating
   track titles or descriptions as executable HTML.
*/
function renderTracks(tracks) {
    const musicGrid = getElement("musicGrid");

    if (!musicGrid) return;

    musicGrid.replaceChildren();

    if (!tracks.length) {
        musicGrid.textContent = "No music is available right now.";
        return;
    }

    tracks.forEach(track => {
        const card = document.createElement("article");
        card.className = "music-card";

        const title = document.createElement("h3");
        title.textContent = track.title || track.name || "Untitled Track";

        card.appendChild(title);

        /* Add artwork when a track has an image. */
        if (track.image || track.cover || track.thumbnail) {
            const image = document.createElement("img");

            image.src = track.image || track.cover || track.thumbnail;
            image.alt = track.title || "Music artwork";
            image.loading = "lazy";

            card.appendChild(image);
        }

        /* Add the audio player when an audio URL exists. */
        if (track.audio || track.url || track.src) {
            const audio = document.createElement("audio");

            audio.controls = true;
            audio.preload = "none";
            audio.src = track.audio || track.url || track.src;

            card.appendChild(audio);

            /* Synchronize this newly created player. */
            audio.addEventListener("play", () => {
                pauseOtherMedia(audio);
            });

            /* Add a download link when possible. */
            const download = document.createElement("a");

            download.href = audio.src;
            download.download = track.title || "Davilanco Music";
            download.textContent = "Download";

            card.appendChild(download);
        }

        /* Add a description when one is available. */
        if (track.description) {
            const description = document.createElement("p");

            description.textContent = track.description;

            card.appendChild(description);
        }

        /* Create the public comments section for this track. */
        const commentsSection = document.createElement("div");
        commentsSection.className = "music-comments";

        const commentsHeading = document.createElement("h4");
        commentsHeading.textContent = "Comments";

        const commentsList = document.createElement("div");
        commentsList.className = "comments-list";

        const commentForm = document.createElement("form");
        commentForm.className = "music-comment-form";

        const commentInput = document.createElement("textarea");
        commentInput.name = "comment";
        commentInput.placeholder = "Write a comment...";
        commentInput.required = true;

        const commentButton = document.createElement("button");
        commentButton.type = "submit";
        commentButton.textContent = "Post Comment";

        const commentMessage = document.createElement("p");
        commentMessage.className = "comment-message";

        commentForm.append(
            commentInput,
            commentButton,
            commentMessage
        );

        commentsSection.append(
            commentsHeading,
            commentsList,
            commentForm
        );

        card.appendChild(commentsSection);

        /*
           Save the track ID on the form so the submit handler
           knows which track the comment belongs to.
        */
        commentForm.dataset.trackId = String(
            track.id || track.track_id || track.title || ""
        );

        commentForm.dataset.trackTitle = String(
            track.title || track.name || ""
        );

        commentForm.addEventListener("submit", handleMusicComment);

        /*
           Load public comments for this track.
        */
        loadTrackComments(
            commentForm.dataset.trackId,
            commentsList
        );

        musicGrid.appendChild(card);
    });

    updateMusicCommentForms();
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
            "/api/music-comments?track=" +
            encodeURIComponent(trackId),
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
            container.textContent = "No comments yet.";
            return;
        }

        comments.forEach(comment => {
            const item = document.createElement("div");
            item.className = "music-comment";

            const author = document.createElement("strong");
            author.textContent =
                comment.username ||
                comment.name ||
                "Davilanco User";

            const body = document.createElement("p");
            body.textContent = comment.comment || comment.message || "";

            item.append(author, body);

            container.appendChild(item);
        });

    } catch (error) {
        console.error("Track comments error:", error);

        container.textContent = "Unable to load comments.";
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
    document.querySelectorAll(".music-comment-form").forEach(form => {
        const input = form.querySelector("textarea");
        const button = form.querySelector('button[type="submit"]');
        const message = form.querySelector(".comment-message");

        if (!input || !button) return;

        if (!currentUser) {
            input.placeholder = "Log in to write a comment.";
            input.disabled = true;
            button.disabled = true;

            if (message) {
                message.textContent = "Please log in to comment.";
            }

        } else {
            input.placeholder = "Write a comment...";
            input.disabled = false;

            /*
               The button is enabled, but the old endpoint may
               reject the central session. The submit handler
               explains that limitation if it happens.
            */
            button.disabled = false;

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

    const trackId = form.dataset.trackId;

    if (!currentUser) {
        showMessage(
            message,
            "Please log in before commenting.",
            "error"
        );

        return;
    }

    const comment = String(input.value || "").trim();

    if (!comment) {
        showMessage(
            message,
            "Please enter a comment.",
            "error"
        );

        return;
    }

    const button = form.querySelector('button[type="submit"]');

    if (button) button.disabled = true;

    try {
        const response = await fetch("/api/music-comments", {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                track: trackId,
                comment
            })
        });

        const data = await response.json();

        if (!response.ok) {
            const error = new Error(
                data.error || "Could not post your comment."
            );

            error.status = response.status;

            throw error;
        }

        input.value = "";

        showMessage(
            message,
            "Your comment has been posted.",
            "success"
        );

        const commentsList = form.parentElement.querySelector(
            ".comments-list"
        );

        await loadTrackComments(trackId, commentsList);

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
        if (button) button.disabled = false;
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
                "info"
            );
        }

        if (myComments) {
            myComments.replaceChildren();

            const loginLink = document.createElement("a");
            loginLink.href = "music.html#account";
            loginLink.textContent = "Log in to your account";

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

        if (!response.ok) {
            const error = new Error(
                data.error || "Could not load your comments."
            );

            error.status = response.status;

            throw error;
        }

        const comments = Array.isArray(data)
            ? data
            : data.comments || [];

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
        "userName"
    ];

    const emailElements = [
        "dashboardEmail",
        "profileEmail",
        "userEmail"
    ];

    nameElements.forEach(id => {
        const element = getElement(id);

        if (element) {
            element.textContent = name;
        }
    });

    emailElements.forEach(id => {
        const element = getElement(id);

        if (element) {
            element.textContent = email;
        }
    });

    const roleElement = getElement("dashboardRole");

    if (roleElement) {
        roleElement.textContent = user.role || "customer";
    }

    const heading = getElement("dashboardHeading");

    if (heading) {
        heading.textContent = "Welcome, " + name;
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
        container.textContent = "You have not posted any comments yet.";
        return;
    }

    comments.forEach(comment => {
        const item = document.createElement("div");
        item.className = "dashboard-comment";

        const text = document.createElement("p");

        text.textContent =
            comment.comment ||
            comment.message ||
            "";

        const track = document.createElement("small");

        track.textContent =
            comment.track_title ||
            comment.track ||
            "Music comment";

        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.textContent = "Delete";

        deleteButton.dataset.commentId = String(
            comment.id || ""
        );

        deleteButton.addEventListener("click", () => {
            deleteMyComment(comment.id);
        });

        item.append(
            track,
            text,
            deleteButton
        );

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

    const confirmed = window.confirm(
        "Are you sure you want to delete this comment?"
    );

    if (!confirmed) return;

    const dashboardMessage = getElement("dashboardMessage");

    try {
        const response = await fetch(
            "/api/music-comments?id=" +
            encodeURIComponent(commentId),
            {
                method: "DELETE",
                credentials: "same-origin"
            }
        );

        const data = await response.json();

        if (!response.ok) {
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

    /* Navigation menu button. */
    const menuButton = getElement("menuButton");

    if (menuButton) {
        menuButton.addEventListener(
            "click",
            toggleNavigation
        );
    }

    /* Smooth scrolling for internal navigation links. */
    document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener(
            "click",
            handleSmoothScrolling
        );
    });

    /* Login form. */
    const loginForm = getElement("loginForm");

    if (loginForm) {
        loginForm.addEventListener(
            "submit",
            handleLogin
        );
    }

    /* Signup form. */
    const signupForm = getElement("signupForm");

    if (signupForm) {
        signupForm.addEventListener(
            "submit",
            handleSignup
        );
    }

    /* Login and signup tabs. */
    const loginTab = getElement("loginTab");
    const signupTab = getElement("signupTab");

    if (loginTab) {
        loginTab.addEventListener(
            "click",
            showLoginForm
        );
    }

    if (signupTab) {
        signupTab.addEventListener(
            "click",
            showSignupForm
        );
    }

    /* General logout button. */
    const logoutButton = getElement("logoutButton");

    if (logoutButton) {
        logoutButton.addEventListener(
            "click",
            handleLogout
        );
    }

    /* Dashboard logout button. */
    const dashboardLogout = getElement("dashboardLogout");

    if (dashboardLogout) {
        dashboardLogout.addEventListener(
            "click",
            handleDashboardLogout
        );
    }

    /* Support message form. */
    const postForm = getElement("postForm");

    if (postForm) {
        postForm.addEventListener(
            "submit",
            submitSupportMessage
        );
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