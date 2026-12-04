var user = null;
var currentEvent = null;
var participants = [];
var filteredParticipants = [];

function toast(text) {
  var m = document.getElementById("dashMsg");
  if (!m) return;
  m.textContent = text;
  m.style.display = "block";
  setTimeout(function () { m.style.display = "none"; }, 3500);
}
function showSuccessPopup(count, eventName) {
  var old = document.getElementById("certSuccessPopup");
  if (old) old.remove();

  var overlay = document.createElement("div");
  overlay.id = "certSuccessPopup";
  overlay.style.cssText =
    "position:fixed; inset:0; z-index:9999; background:rgba(15,23,42,0.78); " +
    "backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:16px;";

  overlay.innerHTML =
    '<div style="background:#1e293b; border:1px solid rgba(16,185,129,0.5); border-radius:16px; ' +
      'max-width:390px; width:100%; padding:28px 24px; text-align:center; ' +
      'box-shadow:0 24px 60px rgba(0,0,0,0.6); color:#f8fafc; font-family:inherit;">' +
      '<div style="width:62px; height:62px; margin:0 auto 14px; border-radius:50%; ' +
        'background:rgba(16,185,129,0.16); border:2px solid #10b981; display:flex; ' +
        'align-items:center; justify-content:center; font-size:30px;">✅</div>' +
      '<h3 style="margin:0 0 8px; font-size:20px; color:#10b981;">Sent Successfully!</h3>' +
      '<p style="margin:0 0 20px; font-size:14px; color:#cbd5e1; line-height:1.5;">' +
        '<b>' + count + '</b> certificate(s) for <b>' + esc(eventName) + '</b> have been generated and emailed to participants.' +
      '</p>' +
      '<button id="closeSuccessPopup" style="background:linear-gradient(135deg,#10b981,#059669); ' +
        'color:#fff; border:none; padding:10px 28px; border-radius:8px; font-size:14px; ' +
        'font-weight:700; cursor:pointer; width:100%;">OK, Got it!</button>' +
    '</div>';

  document.body.appendChild(overlay);

  document.getElementById("closeSuccessPopup").addEventListener("click", function () {
    overlay.remove();
  });
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) overlay.remove();
  });
} 

function niceDate(d) {
  if (!d) return "";
  return new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function makeCertCode() {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var rand = "";
  for (var i = 0; i < 6; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return "RCPIT-2026-" + rand;
}

function esc(str) {
  if (!str) return "";
  return String(str).replace(/[&<>'"]/g, function (match) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;"
    }[match];
  });
}

async function start() {
  var loadingEl = document.getElementById("loading");
  var mainEl = document.getElementById("orgMain");
  try {
    var r = await sb.auth.getUser();
    if (!r.data || !r.data.user) {
      window.location.replace("login.html");
      return;
    }
    user = r.data.user;
    var rolesRes = await sb.from("user_roles").select("role").eq("user_id", user.id);
    var profRes = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    var isOrganizer =
      (user.user_metadata && (user.user_metadata.role === "organizer" || user.user_metadata.role === "admin")) ||
      (profRes.data && (profRes.data.role === "organizer" || profRes.data.role === "admin")) ||
      (rolesRes.data || []).some(function (x) { return x.role === "organizer" || x.role === "admin"; });
    if (!isOrganizer) {
      window.location.replace("dashboard.html");
      return;
    }
    if (loadingEl) loadingEl.classList.add("hidden");
    if (mainEl) mainEl.classList.remove("hidden");
    var name =
      (profRes.data && profRes.data.full_name) ||
      (user.user_metadata && user.user_metadata.full_name) ||
      user.email.split("@")[0];
    var greetEl = document.getElementById("orgGreeting");
    var emailEl = document.getElementById("orgEmail");
    if (greetEl) greetEl.textContent = "Welcome, " + name + " 👋";
    if (emailEl) emailEl.textContent = "Organizer • " + user.email;
    loadTemplates();
    loadMyEvents();
    loadHackathons();
  } catch (err) {
    console.error("Organizer init error:", err);
    if (loadingEl) loadingEl.classList.add("hidden");
    if (mainEl) mainEl.classList.remove("hidden");
  }
}

// LOAD TEMPLATES (Built-in + Custom Dropdown Auto-Select + Thumbnail Preview Gallery)
async function loadTemplates(autoSelectId) {
  try {
    var res = await sb.from("certificate_templates").select("id, name, bg_path");
    if (res.error) {
      console.error("Load templates error:", res.error);
    }
    var list = res.data || [];

    var builtInOptions =
      '<option value="classic">Classic Academic (Built-in)</option>' +
      '<option value="modern">Modern Tech (Built-in)</option>' +
      '<option value="royal">Royal Gold (Built-in)</option>' +
      '<option value="dark">Dark Elegance (Built-in)</option>';

    var customOptions = list.map(function (t) {
      return '<option value="' + t.id + '">🎨 ' + esc(t.name) + " (Custom)</option>";
    }).join("");

    var evTpl = document.getElementById("evTemplate");
    var issueTpl = document.getElementById("issueTemplate");

    if (evTpl) {
      var prevEv = evTpl.value;
      evTpl.innerHTML = builtInOptions + customOptions;
      if (autoSelectId) evTpl.value = autoSelectId;
      else if (prevEv) evTpl.value = prevEv;
    }

    if (issueTpl) {
      var prevIssue = issueTpl.value;
      issueTpl.innerHTML = builtInOptions + customOptions;
      if (autoSelectId) issueTpl.value = autoSelectId;
      else if (prevIssue) issueTpl.value = prevIssue;
    }

    // Uploaded Custom Templates Preview Gallery (uploadForm ke theek neeche)
    var uploadFormEl = document.getElementById("uploadForm");
    if (uploadFormEl && uploadFormEl.parentNode) {
      var gallery = document.getElementById("uploadedTemplatesGallery");
      if (!gallery) {
        gallery = document.createElement("div");
        gallery.id = "uploadedTemplatesGallery";
        gallery.style.cssText = "margin-top: 16px; border-top: 1px solid rgba(255,255,255,0.12); padding-top: 12px;";
        uploadFormEl.parentNode.appendChild(gallery);
      }

      if (!list.length) {
        gallery.innerHTML = '<p style="font-size: 13px; color: #94a3b8; margin: 0;">No custom templates uploaded yet.</p>';
      } else {
        gallery.innerHTML =
          '<p style="font-size: 13px; font-weight: 600; color: #38bdf8; margin: 0 0 10px 0;">✅ Uploaded Custom Templates (' + list.length + '):</p>' +
          '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px;">' +
          list.map(function (t) {
            var pub = sb.storage.from("certificate-templates").getPublicUrl(t.bg_path);
            var imgUrl = pub && pub.data ? pub.data.publicUrl : "";
            return (
              '<div style="background: rgba(15,23,42,0.7); border: 1px solid rgba(56,189,248,0.3); border-radius: 8px; padding: 6px; text-align: center;">' +
                '<img src="' + imgUrl + '" alt="' + esc(t.name) + '" style="width: 100%; height: 70px; object-fit: cover; border-radius: 4px; background: #0f172a;">' +
                '<div style="font-size: 12px; color: #f8fafc; margin-top: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="' + esc(t.name) + '">' + esc(t.name) + '</div>' +
              '</div>'
            );
          }).join("") +
          '</div>';
      }
    }
  } catch (err) {
    console.error("loadTemplates error:", err);
  }
}

var createForm = document.getElementById("createForm");
if (createForm) {
  createForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var ev = {
      name: document.getElementById("evName").value.trim(),
      event_date: document.getElementById("evDate").value,
      category: document.getElementById("evCategory").value,
      venue: document.getElementById("evVenue").value.trim() || "TBA",
      description: document.getElementById("evDesc").value.trim(),
      template_id: document.getElementById("evTemplate").value || null,
      created_by: user.id
    };
    if (!ev.name || !ev.event_date) return toast("Event name and date are required.");
    var colorInput = document.getElementById("evColor");
    var chosenColor = colorInput ? colorInput.value : "#1e70b8";
    localStorage.setItem("cert_color_" + ev.name, chosenColor);
    var res = await sb.from("events").insert(ev);
    if (res.error && /template_id|uuid/i.test(res.error.message)) {
      localStorage.setItem("cert_tpl_" + ev.name, ev.template_id);
      delete ev.template_id;
      res = await sb.from("events").insert(ev);
    }
    toast(res.error ? res.error.message : "Event created!");
    if (!res.error) {
      showEventSuccessPopup("Event Created Successfully!");
      e.target.reset();
      loadMyEvents();
      loadHackathons();
      loadAnalyticsChart();
    }
  });
}

async function loadMyEvents() {
  var res = await sb.from("events")
    .select("*, registrations(id), certificates(id)")
    .eq("created_by", user.id)
    .order("event_date", { ascending: false });
  var events = res.data || [];
  var totalP = 0, totalC = 0;
  events.forEach(function (ev) {
    totalP += (ev.registrations || []).length;
    totalC += (ev.certificates || []).length;
  });
  if (document.getElementById("statEvents")) document.getElementById("statEvents").textContent = events.length;
  if (document.getElementById("statParticipants")) document.getElementById("statParticipants").textContent = totalP;
  if (document.getElementById("statIssued")) document.getElementById("statIssued").textContent = totalC;
  var box = document.getElementById("myEvents");
  if (!box) return;
  box.innerHTML = events.map(function (ev) {
    return '<div class="ev-item clickable" data-id="' + ev.id + '"><span class="ev-icon">' + esc(ev.icon || "📅") +
      '</span><div class="ev-info"><b>' + esc(ev.name) + '</b><br><small>' + niceDate(ev.event_date) + ' • ' +
      esc(ev.category) + '</small></div><span class="badge">' + (ev.registrations || []).length + ' registered</span></div>';
  }).join("") || '<p class="empty">You have not created any events yet.</p>';

  box.querySelectorAll(".ev-item").forEach(function (item) {
    item.addEventListener("click", function () {
      box.querySelectorAll(".ev-item").forEach(function (x) { x.classList.remove("selected"); });
      item.classList.add("selected");
      var ev = events.find(function (x) { return x.id === item.getAttribute("data-id"); });
      showParticipants(ev);
    });
  });
}

async function showParticipants(ev) {
  currentEvent = ev;
  var partPanel = document.getElementById("partPanel");
  if (partPanel) partPanel.classList.remove("hidden");
  if (document.getElementById("partTitle")) {
    document.getElementById("partTitle").textContent = "👥 Participants – " + ev.name;
  }
  var savedTpl = ev.template_id || localStorage.getItem("cert_tpl_" + ev.name) || "classic";
  var savedColor = localStorage.getItem("cert_color_" + ev.name) || "#1e70b8";
  if (document.getElementById("issueTemplate")) document.getElementById("issueTemplate").value = savedTpl;
  if (document.getElementById("issueColor")) document.getElementById("issueColor").value = savedColor;

  var list = document.getElementById("partList");
  list.innerHTML = "<p style='text-align:center; color:var(--neon-cyan);'>Loading...</p>";
  var res = await sb.from("registrations")
    .select("id, user_id, full_name, roll_number, email, branch, year, college, attended, certificates(certificate_code)")
    .eq("event_id", ev.id)
    .order("created_at");
  participants = res.data || [];
  filteredParticipants = participants;

  if (!participants.length) {
    list.innerHTML = '<p class="empty">No one has registered yet.</p>';
    return;
  }

  var colleges = [];
  participants.forEach(function (p) {
    if (p.college && colleges.indexOf(p.college) === -1) colleges.push(p.college);
  });

  var filterHtml =
    '<div style="margin-bottom: 20px; display: flex; align-items: center; gap: 15px; background: rgba(15, 23, 42, 0.5); padding: 15px; border-radius: 8px; border: 1px solid var(--dark-border);">' +
      '<label style="font-weight: bold; color: var(--neon-cyan);">Filter by College:</label>' +
      '<select id="collegeFilter" style="padding: 10px; border-radius: 6px; background: var(--bg-card); color: var(--text-main); border: 1px solid var(--dark-border); outline: none;">' +
        '<option value="All">All Colleges</option>' +
        colleges.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join("") +
      '</select>' +
      '<span style="color: var(--text-muted); font-size: 13px;">Certificates will be issued ONLY to the filtered list.</span>' +
    '</div>' +
    '<div id="tableContainer"></div>';

  list.innerHTML = filterHtml;
  document.getElementById("collegeFilter").addEventListener("change", function (e) {
    var val = e.target.value;
    filteredParticipants = val === "All" ? participants : participants.filter(function (p) { return p.college === val; });
    renderTable();
  });
  renderTable();
}

function renderTable() {
  var container = document.getElementById("tableContainer");
  if (!filteredParticipants.length) {
    container.innerHTML = '<p class="empty" style="text-align:center;">No participants found for this college.</p>';
    return;
  }

  container.style.display = "grid";
  container.style.gridTemplateColumns = "repeat(auto-fill, minmax(280px, 1fr))";
  container.style.gap = "15px";

  container.innerHTML = filteredParticipants.map(function (p) {
    var code = certCode(p);
    return '<div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-card); padding:15px; border-radius:8px; border:1px solid var(--dark-border); transition: 0.3s; width: 100%; box-sizing: border-box;">' +
      '<div><b style="color:var(--text-main); font-size:16px;">' + esc(p.full_name) + '</b><br><small style="color:var(--text-muted);">' + esc(p.college || "N/A") + ' • ' + esc(p.branch) + '</small></div>' +
      '<div>' + (code ? '<span style="color:var(--neon-cyan); font-weight:bold; text-shadow: 0 0 5px rgba(6,182,212,0.4);">' + esc(code) + '</span>' : '<span style="color:var(--neon-purple); font-weight:bold;">Pending</span>') + '</div>' +
    '</div>';
  }).join("");
}

function certCode(p) {
  var c = p.certificates;
  return c && (c.certificate_code || (c[0] && c[0].certificate_code));
}

// GENERATE & SEND CERTIFICATES (WITH EMAILJS)
var issueBtn = document.getElementById("issueBtn");
if (issueBtn) {
  issueBtn.addEventListener("click", async function () {
    if (!currentEvent) return;
    var pending = filteredParticipants.filter(function (p) { return !certCode(p); });
    if (!pending.length) return toast("All filtered participants already have certificates.");

    var tplEl = document.getElementById("issueTemplate");
    var colEl = document.getElementById("issueColor");
    var selectedTpl = tplEl ? tplEl.value : (currentEvent.template_id || null);
    var selectedColor = colEl ? colEl.value : "#1e70b8";

    localStorage.setItem("cert_tpl_" + currentEvent.name, selectedTpl);
    localStorage.setItem("cert_color_" + currentEvent.name, selectedColor);

    var btn = this;
    btn.disabled = true;
    btn.textContent = "Generating & Sending...";

    var rows = pending.map(function (p) {
      var r = {
        registration_id: p.id,
        user_id: p.user_id,
        event_id: currentEvent.id,
        certificate_code: makeCertCode(),
        student_name: p.full_name,
        event_name: currentEvent.name,
        event_date: currentEvent.event_date,
        issued_by: user.id,
        theme_color: selectedColor
      };
      p.new_code = r.certificate_code;
      if (selectedTpl) r.template_id = selectedTpl;
      return r;
    });

    var ins = await sb.from("certificates").insert(rows);
    if (ins.error) {
      console.error("Database Insert Error: ", ins.error);
      toast("Error: " + ins.error.message);
    } else {
      await sb.from("registrations").update({ attended: true })
        .in("id", pending.map(function (p) { return p.id; }));

      pending.forEach(function (p) {
        var verifyLink = window.location.origin + "/certificate.html?code=" + p.new_code;
        var emailParams = {
          to_email: p.email,
          student_name: p.full_name,
          event_name: currentEvent.name,
          certificate_link: verifyLink
        };

        emailjs.send("service_abvuwvc", "template_01qzx3v", emailParams)
          .then(function (response) {
            console.log("Email sent to " + p.email, response.status, response.text);
          }, function (error) {
            console.error("Email failed for " + p.email, error);
          });
      });
      toast(pending.length + " certificates generated & emails are sending!");
      showSuccessPopup(pending.length, currentEvent.name);
    }
    btn.disabled = false;
    btn.textContent = "🎓 Generate & Send";
    showParticipants(currentEvent);
    loadMyEvents();
    loadAnalyticsChart();
  });
}

// UPLOAD CUSTOM CERTIFICATE TEMPLATE
var uploadForm = document.getElementById("uploadForm");
if (uploadForm) {
  uploadForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var name = document.getElementById("tplName").value.trim();
    var file = document.getElementById("tplFile").files[0];
    if (!name || !file) return toast("Please enter a template name and choose an image file.");

    var submitBtn = uploadForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Uploading...";
    }

    var filePath = Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9.]/g, "_");
    var up = await sb.storage.from("certificate-templates").upload(filePath, file);
    if (up.error) {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Upload Template"; }
      return toast("Upload failed: " + up.error.message);
    }

    var ins = await sb.from("certificate_templates").insert({
      name: name,
      bg_path: filePath,
      created_by: user.id
    }).select("id");

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Upload Template";
    }

    if (ins.error) {
      return toast("Database error: " + ins.error.message);
    }

    var newId = ins.data && ins.data[0] ? ins.data[0].id : null;
    toast("✅ Custom template uploaded & added to template list!");
    e.target.reset();
    loadTemplates(newId);
  });
}

async function loadHackathons() {
  var spSelect = document.getElementById("spEvent");
  if (!spSelect) return;
  var res = await sb.from("events").select("id, name").eq("category", "Hackathon");
  spSelect.innerHTML = '<option value="">All hackathons</option>' +
    (res.data || []).map(function (e) { return '<option value="' + e.id + '">' + esc(e.name) + '</option>'; }).join("");
}

var sponsorForm = document.getElementById("sponsorForm");
if (sponsorForm) {
  sponsorForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var name = document.getElementById("spName").value.trim();
    if (!name) return toast("Sponsor name is required.");
    var file = document.getElementById("spLogo").files[0];
    var logoPath = null;
    if (file) {
      logoPath = Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9.]/g, "_");
      var up = await sb.storage.from("sponsor-logos").upload(logoPath, file);
      if (up.error) return toast("Logo upload failed: " + up.error.message);
    }
    var res = await sb.from("sponsors").insert({
      name: name,
      website_url: document.getElementById("spWebsite").value.trim() || null,
      description: document.getElementById("spDesc").value.trim() || null,
      event_id: document.getElementById("spEvent").value || null,
      logo_path: logoPath
    });
    toast(res.error ? res.error.message : "Sponsor added!");
    if (!res.error) e.target.reset();
  });
}

var logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
  logoutBtn.addEventListener("click", async function () {
    await sb.auth.signOut();
    window.location.replace("login.html");
  });
}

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
      toast("Aapka Organizer account permanently delete ho gaya hai.");
      setTimeout(function () { window.location.replace("index.html"); }, 1200);
    } catch (err) {
      console.error(err);
      toast("Kuch gadbad ho gayi, dubara try karein.");
    }
  });
}

var exportCsvBtn = document.getElementById("exportCsvBtn");
if (exportCsvBtn) {
  exportCsvBtn.addEventListener("click", function () {
    if (typeof participants === "undefined" || !participants.length) {
      toast("No participants found for this event to export.");
      return;
    }

    var headers = ["Name", "Email", "Roll/PRN", "Department", "Attended", "Certificate Status"];
    var rows = participants.map(function (p) {
      return [
        p.full_name || p.student_name || p.name || "",
        p.email || p.student_email || "",
        p.roll_number || p.roll_no || p.prn || "-",
        p.department || p.branch || "-",
        p.attended ? "Present" : "Absent",
        p.certificate_issued || certCode(p) ? "Issued" : "Pending"
      ].map(function (val) {
        return '"' + String(val).replace(/"/g, '""') + '"';
      }).join(",");
    });

    var csvContent = headers.join(",") + "\n" + rows.join("\n");
    var blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);

    var a = document.createElement("a");
    a.href = url;
    a.download = "event-attendance-report.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast("CSV report downloaded successfully!");
  });
}

var csvFileInput = document.getElementById("csvFileInput");
if (csvFileInput) {
  csvFileInput.addEventListener("change", function (e) {
    var file = e.target.files[0];
    if (!file) return;
    if (!currentEvent) {
      toast("Please select an event from the list first!");
      return;
    }
    csvFileInput.value = "";
    toast("Reading CSV file...");
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async function (results) {
        var data = results.data;
        if (!data || !data.length) {
          toast("CSV file is empty or invalid format.");
          return;
        }
        var rowsToInsert = data.map(function (row) {
          return {
            user_id: user.id,
            event_id: currentEvent.id,
            full_name: row.Name || row.name || row.FullName || "Unknown",
            email: row.Email || row.email || "no-email@example.com",
            roll_number: row.RollNo || row.roll_number || row.Roll || "N/A",
            prn: row.PRN || row.prn || "N/A",
            college: row.College || row.college || "N/A",
            branch: row.Branch || row.branch || "N/A",
            year: row.Year || row.year || "N/A"
          };
        });
        toast("Uploading " + rowsToInsert.length + " participants...");
        var res = await sb.from("registrations").insert(rowsToInsert);
        if (res.error) {
          console.error("CSV Upload Error:", res.error);
          toast("Error uploading: " + res.error.message);
        } else {
          toast("Successfully imported " + rowsToInsert.length + " participants!");
          showParticipants(currentEvent);
          loadMyEvents();
          loadAnalyticsChart();
        }
      },
      error: function (err) {
        toast("Error parsing CSV: " + err.message);
      }
    });
  });
}

start();

var analyticsChartInstance = null;

async function loadAnalyticsChart() {
  var canvas = document.getElementById("analyticsChart");
  if (!canvas || typeof Chart === "undefined") return;

  var container = canvas.parentElement;

  try {
    var authRes = await sb.auth.getUser();
    var u = authRes && authRes.data ? authRes.data.user : null;
    if (!u) return;

    var evRes = await sb
      .from("events")
      .select("*")
      .order("created_at", { ascending: false });

    if (evRes.error) {
      console.error("Events query error:", evRes.error);
      return;
    }

    var allEvents = evRes.data || [];
    var myEvents = allEvents
      .filter(function (ev) {
        return (
          ev.organizer_id === u.id ||
          ev.created_by === u.id ||
          ev.user_id === u.id ||
          (ev.organizer_email && ev.organizer_email === u.email)
        );
      })
      .slice(0, 8);

    var emptyMsg = container ? container.querySelector(".analytics-empty-msg") : null;
    if (!myEvents.length) {
      if (analyticsChartInstance) {
        analyticsChartInstance.destroy();
        analyticsChartInstance = null;
      }
      canvas.style.display = "none";
      if (container) {
        if (!emptyMsg) {
          emptyMsg = document.createElement("div");
          emptyMsg.className = "analytics-empty-msg";
          emptyMsg.style.cssText = "padding: 40px 16px; text-align: center; color: #94a3b8; font-size: 0.95rem;";
          container.appendChild(emptyMsg);
        }
        emptyMsg.textContent = "No events created yet. Create your first event to see analytics!";
        emptyMsg.style.display = "block";
      }
      return;
    }

    canvas.style.display = "block";
    if (emptyMsg) emptyMsg.style.display = "none";

    var myEventIds = myEvents.map(function (ev) { return ev.id; });
    var regRes = await sb.from("registrations").select("*").in("event_id", myEventIds);
    var certRes = await sb.from("certificates").select("*").in("event_id", myEventIds);

    var regs = regRes.data || [];
    var certs = certRes.data || [];

    var labels = [];
    var regCounts = [];
    var attCounts = [];
    var certCounts = [];

    myEvents.forEach(function (ev) {
      labels.push(ev.title || ev.name || ev.event_name || "Event");
      var evRegs = regs.filter(function (r) { return r.event_id === ev.id; });
      regCounts.push(evRegs.length);
      attCounts.push(evRegs.filter(function (r) {
        return r.attended === true || r.status === "attended" || r.status === "Attended";
      }).length);
      certCounts.push(certs.filter(function (c) { return c.event_id === ev.id; }).length);
    });

    if (analyticsChartInstance) {
      analyticsChartInstance.destroy();
    }

    analyticsChartInstance = new Chart(canvas.getContext("2d"), {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          { label: "Registered", data: regCounts, backgroundColor: "#06b6d4", borderRadius: 6 },
          { label: "Attended", data: attCounts, backgroundColor: "#8b5cf6", borderRadius: 6 },
          { label: "Certificates Issued", data: certCounts, backgroundColor: "#10b981", borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: "#cbd5e1", font: { size: 12 } } }
        },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: "#94a3b8", stepSize: 1 }, grid: { color: "rgba(255, 255, 255, 0.06)" } }
        }
      }
    });
  } catch (err) {
    console.error("Chart error:", err);
  }
}

loadAnalyticsChart();
function showEventSuccessPopup(message = "Event Created Successfully!") {
  const popup = document.createElement("div");
  popup.textContent = "✅ " + message;
  popup.style.cssText = `
    position: fixed;
    top: 24px;
    right: 24px;
    background: #1a2035;
    color: #A8C9C8;
    border: 2px solid #8b5cf6;
    padding: 14px 22px;
    border-radius: 10px;
    font-weight: 600;
    font-size: 15px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    z-index: 9999;
    transition: opacity 0.3s ease;
  `;

  document.body.appendChild(popup);

  setTimeout(() => {
    popup.style.opacity = "0";
    setTimeout(() => popup.remove(), 300);
  }, 3000);
}