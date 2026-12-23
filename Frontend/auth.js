
 // ==========================================
 // 1. API CONNECTION
 // ==========================================

const AUTH_API_URL = "https://expenxe-tracker-backend.onrender.com";


// ==========================================
// 2. REGISTRATION FORM
// ==========================================

const registerForm = document.getElementById("register-form");

if (registerForm) {

    registerForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const submitButton = registerForm.querySelector(
            'button[type="submit"]'
        );

        if (!submitButton || submitButton.disabled) return;

        const fullname = document.getElementById("fullname").value.trim();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirm-password").value;

        if (!fullname) {
            alert("Please enter your full name.");
            return;
        }

        if (password !== confirmPassword) {
            alert("Passwords do not match!");
            return;
        }

        if (password.length < 8) {
            alert("Password must contain at least 8 characters.");
            return;
        }

        submitButton.disabled = true;

        try {

            const response = await fetch(
                `${AUTH_API_URL}/api/register`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        fullname,
                        email,
                        password
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Registration failed."
                );
            }

            localStorage.setItem("pendingLoginName", fullname);

            alert(`Registration successful! Welcome, ${fullname}. Please log in.`);

            window.location.href = "login.html";

        } catch (error) {

            console.error("Registration error:", error);
            alert(error.message);

        } finally {

            submitButton.disabled = false;

        }

    });
}


// ==========================================
// 3. LOGIN PAGE GREETING
// ==========================================

const loginWelcome = document.getElementById("login-welcome");

if (loginWelcome) {

    const pendingName = localStorage.getItem("pendingLoginName");

    if (pendingName) {
        loginWelcome.textContent = `Welcome back, ${pendingName}!`;
    }

}


// ==========================================
// 4. LOGIN FORM
// ==========================================

const loginForm = document.getElementById("login-form");

if (loginForm) {

    loginForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const submitButton = loginForm.querySelector(
            'button[type="submit"]'
        );

        if (!submitButton || submitButton.disabled) return;

        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value;

        submitButton.disabled = true;

        try {

            const response = await fetch(
                `${AUTH_API_URL}/api/login`,
                {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email,
                        password
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Login failed."
                );
            }

            const fullname = result.user.fullname;

            localStorage.setItem("fullname", fullname);

            localStorage.removeItem("pendingLoginName");

            alert(`Welcome back, ${fullname}!`);

            window.location.href = "index.html";

        } catch (error) {

            console.error("Login error:", error);
            alert(error.message);

        } finally {

            submitButton.disabled = false;

        }

    });

}


// ==========================================
// 5. USER LOGOUT
// ==========================================

const logoutButton = document.getElementById("logout-btn");

console.log("Logout button found:", logoutButton);

if (logoutButton) {

    logoutButton.addEventListener("click", async function () {

        console.log("Logout button clicked!");

        logoutButton.disabled = true;

        try {

            const response = await fetch(
                `${AUTH_API_URL}/api/logout`,
                {
                    method: "POST",
                    credentials: "include"
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Unable to log out. Please try again."
                );
            }

            localStorage.removeItem("fullname");
            localStorage.removeItem("pendingLoginName");

            alert("You have logged out successfully!");

            window.location.href = "login.html";

        } catch (error) {

            console.error("Logout error:", error);
            alert(error.message);

            logoutButton.disabled = false;

        }

    });

}
