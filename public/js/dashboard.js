/* ==========================================================
   dashboard.js  -->  STRICT READ-ONLY STUDENT DASHBOARD
   Organizers are AUTOMATICALLY redirected to organizer-dashboard.html!
   ========================================================== */

var user = null;

function esc(str) {
    if (!str) return "";
    return String(str).replace(/[&<>'"]/g, function (match) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[match];
    });
}

function toast(text) {
    var m = document.getElementById("dashMsg");
    if (!m) return;
    m.textContent = text;
    m.style.display = "block";
    setTimeout(function () { m.style.display = "none"; }, 3500);
}

function niceDate(d) {
    if (!d) return "";
    return new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function isOrgRole(role) {
    if (!role) return false;
    var r = String(role).toLowerCase().trim();
    return r === "organizer" || r === "admin";
}

// 1) PROTECT THE PAGE + AUTO-REDIRECT ORGANIZERS (NO REDIRECT LOOP)
async function start() {
    var loadingEl = document.getElementById("loading");
    var mainEl = document.getElementById("dashMain");

    try {
        var r = await sb.auth.getUser();
        if (!r.data || !r.data.user) {
            window.location.replace("login.html");
            return;
        }
        user = r.data.user;

        // .select("*") use kiya taaki missing column par 400 error na aaye
        var prof = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
        var roles = await sb.from("user_roles").select("role").eq("user_id", user.id);

        var isOrganizer =
            (prof.data && isOrgRole(prof.data.role)) ||
            (user.user_metadata && isOrgRole(user.user_metadata.role)) ||
            (roles.data || []).some(function (x) { return isOrgRole(x.role); });

        // Sirf actual Organizer/Admin ko hi Organizer Dashboard par bhejo
        if (isOrganizer) {
            window.location.replace("organizer-dashboard.html");
            return;
        }

        if (loadingEl) loadingEl.classList.add("hidden");
        if (mainEl) mainEl.classList.remove("hidden");

        var name =
            (prof.data && prof.data.full_name) ||
            (user.user_metadata && user.user_metadata.full_name) ||
            user.email.split("@")[0];

        var h = new Date().getHours();
        var part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";

        var greetEl = document.getElementById("greeting");
        var todayEl = document.getElementById("todayText");
        var roleEl = document.getElementById("roleText");

        if (greetEl) greetEl.textContent = part + ", " + name + " 👋";
        if (todayEl) {
            todayEl.textContent = new Date().toLocaleDateString("en-GB", {
                weekday: "long", day: "numeric", month: "long", year: "numeric"
            });
        }
        if (roleEl) roleEl.textContent = "Student · " + user.email;

        loadStudentData();
    } catch (err) {
        console.error("Dashboard init error:", err);
        if (loadingEl) loadingEl.classList.add("hidden");
        if (mainEl) mainEl.classList.remove("hidden");
    }
}

function getLinkedInUrl(c, codeParam) {
    var d = c.event_date ? new Date(c.event_date) : new Date();
    var verifyUrl = window.location.origin + "/certificate.html" + codeParam;
    var params = new URLSearchParams({
        startTask: "CERTIFICATION_NAME",
        name: c.event_name || "Event Certificate",
        organizationName: "Smart Event Portal",
        issueYear: String(d.getFullYear()),
        issueMonth: String(d.getMonth() + 1),
        certId: c.certificate_code || c.id || "",
        certUrl: verifyUrl
    });
    return "https://www.linkedin.com/profile/add?" + params.toString();
}

// 2) STRICT READ-ONLY STUDENT DATA (Registrations + Issued Certificates + Upcoming)
async function loadStudentData() {
    try {
        var today = new Date().toISOString().slice(0, 10);
        var res = await Promise.all([
            sb.from("registrations").select("id, attended, events(id, name, event_date, icon, venue)").eq("user_id", user.id),
            sb.from("certificates").select("id, certificate_code, event_name, event_date").eq("user_id", user.id),
            sb.from("events").select("*").gte("event_date", today).order("event_date").limit(5)
        ]);

        var regs = res[0].data || [];
        var certs = res[1].data || [];
        var upcoming = res[2].data || [];

        if (document.getElementById("statRegs")) document.getElementById("statRegs").textContent = regs.length;
        if (document.getElementById("statAttended")) document.getElementById("statAttended").textContent = regs.filter(function (r) { return r.attended; }).length;
        if (document.getElementById("statCerts")) document.getElementById("statCerts").textContent = certs.length;
        if (document.getElementById("statUpcoming")) document.getElementById("statUpcoming").textContent = upcoming.length;

        var regBox = document.getElementById("myRegs");
        if (regBox) {
            regBox.innerHTML = regs.map(function (r) {
                var e = r.events || {};
                return '<div class="ev-item"><span class="ev-icon">' + esc(e.icon || "📅") + '</span><div class="ev-info"><b>' +
                    esc(e.name || "Event") + "</b><br><small>" + (e.event_date ? niceDate(e.event_date) : "") + "</small></div>" +
                    (r.attended ? '<span class="badge green">Attended</span>' : '<span class="badge">Registered</span>') + "</div>";
            }).join("") || '<p class="empty">You have not registered for any event yet.</p>';
        }

        var certBox = document.getElementById("myCerts");
        if (certBox) {
            certBox.innerHTML = certs.map(function (c) {
                var codeParam = c.certificate_code ? "?code=" + encodeURIComponent(c.certificate_code) : "?id=" + encodeURIComponent(c.id);
                return '<div class="ev-item"><span class="ev-icon">🎓</span><div class="ev-info"><b>' +
                    esc(c.event_name || "Certificate") + '</b><br><small>' +
                    (c.event_date ? niceDate(c.event_date) : "") +
                    (c.certificate_code ? " · Code: " + esc(c.certificate_code) : "") + '</small>' +
                    '<div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:8px;">' +
                        '<a href="certificate.html' + codeParam + '">View / Download</a>' +
                        '<a href="' + getLinkedInUrl(c, codeParam) + '" target="_blank" rel="noopener" ' +
                            'style="background:#0a66c2; color:#fff; padding:4px 10px; border-radius:6px; font-size:0.78rem; text-decoration:none; font-weight:600;">' +
                            'in Add to LinkedIn</a>' +
                    '</div></div></div>';
            }).join("") || '<p class="empty">No certificates issued yet.</p>';
        }
    } catch (err) {
        console.error("loadStudentData error:", err);
    }
}

// 3) LOGOUT
var logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
    logoutBtn.addEventListener("click", async function () {
        await sb.auth.signOut();
        window.location.replace("login.html");
    });
}

// 4) DELETE ACCOUNT (2-Click Safe Confirm)
var deleteBtn = document.getElementById("deleteAccountBtn");
if (deleteBtn) {
    var deleteArmed = false;
    deleteBtn.addEventListener("click", async function () {
        if (!deleteArmed) {
            deleteArmed = true;
            deleteBtn.textContent = "Click again to confirm delete";
            toast("Click Delete Account once more within 5s to permanently delete.");
            setTimeout(function () {
                deleteArmed = false;
                deleteBtn.textContent = "Delete Account";
            }, 5000);
            return;
        }

        try {
            var res = await sb.rpc("delete_user");
            if (res.error) {
                toast("Error: " + res.error.message);
                return;
            }
            await sb.auth.signOut();
            toast("Your account has been permanently deleted.");
            setTimeout(function () { window.location.replace("index.html"); }, 1200);
        } catch (err) {
            console.error(err);
            toast("Something went wrong. Please try again.");
        }
    });
}

start();