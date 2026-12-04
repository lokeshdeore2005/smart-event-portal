/* ==========================================================
   registration.js  -->  AUTO FILL EVENT + VALIDATION + SAVE TO SUPABASE
   ========================================================== */

var params = new URLSearchParams(window.location.search);
var eventId = params.get("id");
var eventFromUrl = params.get("event") || "Not Selected";

document.getElementById("selectedEvent").textContent = eventFromUrl;
document.getElementById("eventName").value = eventFromUrl;

var form = document.getElementById("registrationForm");
var successMsg = document.getElementById("successMsg");
var currentUser = null;

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showBox(text, ok) {
    successMsg.textContent = text;
    successMsg.style.display = "block";
    successMsg.style.background = ok ? "" : "#fdecea";
    successMsg.style.color = ok ? "" : "#C0392B";
    window.scrollTo(0, 0);
}

sb.auth.getUser().then(async function (r) {
    currentUser = r.data.user;
    if (!currentUser) {
        showBox("Please login first to register for this event.", false);
        successMsg.innerHTML += ' <a href="login.html">Go to Login</a>';
    } else {
        document.getElementById("email").value = currentUser.email;
        var prof = await sb.from("profiles").select("role, full_name").eq("id", currentUser.id).maybeSingle();
        var uRole = await sb.from("user_roles").select("role").eq("user_id", currentUser.id).maybeSingle();

        var existingRole = (uRole.data && uRole.data.role) || (prof.data && prof.data.role) || (currentUser.user_metadata && currentUser.user_metadata.role);
        if (existingRole && document.getElementById("role")) {
            document.getElementById("role").value = existingRole;
        }
        if (prof.data && prof.data.full_name && !document.getElementById("fullName").value) {
            document.getElementById("fullName").value = prof.data.full_name;
        }
    }
    if (!eventId) showBox("Please choose an event from the Events page first.", false);
});

form.addEventListener("submit", async function (e) {
    e.preventDefault();
    var f = {
        name: document.getElementById("fullName").value.trim(),
        roll: document.getElementById("rollNo").value.trim(),
        prn: document.getElementById("prn").value.trim(),
        email: document.getElementById("email").value.trim(),
        role: document.getElementById("role").value,
        college: document.getElementById("college").value.trim(),
        branch: document.getElementById("branch").value,
        year: document.getElementById("year").value
    };
    var errs = {
        errName: !f.name && "Please enter your full name.",
        errRoll: !f.roll && "Please enter your roll number.",
        errPrn: !f.prn && "Please enter your PRN.",
        errEmail: !f.email ? "Please enter your email." : (!isValidEmail(f.email) && "Please enter a valid email address."),
        errRole: !f.role && "Please select your role.",
        errCollege: !f.college && "Please enter your college name.",
        errBranch: !f.branch && "Please select your branch.",
        errYear: !f.year && "Please select your year."
    };
    var valid = true;
    for (var id in errs) {
        var el = document.getElementById(id);
        if (el) el.textContent = errs[id] || "";
        if (errs[id]) valid = false;
    }
    successMsg.style.display = "none";
    if (!valid) return;
    if (!currentUser) return showBox("Please login first to register.", false);
    if (!eventId) return showBox("Please choose an event from the Events page first.", false);

    var roleRes = await sb.from("profiles").upsert({
        id: currentUser.id,
        full_name: f.name,
        email: f.email,
        role: f.role
    });

    await sb.from("user_roles").delete().eq("user_id", currentUser.id);
    await sb.from("user_roles").insert({ user_id: currentUser.id, role: f.role });
    await sb.auth.updateUser({ data: { role: f.role, full_name: f.name } });

    var res = await sb.from("registrations").insert({
        user_id: currentUser.id,
        event_id: eventId,
        full_name: f.name,
        roll_number: f.roll,
        prn: f.prn,
        email: f.email,
        college: f.college,
        branch: f.branch,
        year: f.year
    });

  if (res.error) {
    console.error("DB ERROR DETAILS:", res.error); 
    // Duplicate registration ko cleanly handle karne ke liye
    if (res.error.message.includes("registrations_user_id_event_id_key") || res.error.code === "23505") {
        return showBox("You are already registered for this event.");
    }
    return showBox("Error: " + res.error.message);
}

// SUCCESS HONE PAR YEH CHALEGA:
var modal = document.getElementById("successModal");
if (modal) {
    modal.style.display = "flex";
    setTimeout(function() {
        modal.style.display = "none";
        window.location.reload(); 
    }, 3000);
} else {
    // Fallback agar HTML mein modal tag na mile
    showBox("Registration submitted successfully!");
    setTimeout(function() { window.location.reload(); }, 2000);
}
    form.reset();
    document.getElementById("eventName").value = eventFromUrl;
    document.getElementById("email").value = currentUser.email;
    document.getElementById("role").value = f.role;
});