"use strict";

function checkDate(value, kn) {
	const day = new Date(value + "T00:00:00Z");
	if (day.toISOString().slice(0, 10) !== value) throw Error("Invalid date");
	const dateFormat = new Intl.DateTimeFormat(kn ? "kn-IN" : "en-GB", {
		weekday: "long",
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "Asia/Kolkata",
	});
	return dateFormat.format(day);
}
function calendar(id, summary, address, start, kn, allDay = false) {
	const stamp = (date) =>
		date.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
	const escape = (text) =>
		text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Wedding Invitation//EN",
		"BEGIN:VEVENT",
		"UID:" + id + "-" + start.slice(0, 10) + "@hariprasad-harshitha.local",
		"DTSTAMP:" + stamp(new Date()),
		...(allDay
			? ["DTSTART;VALUE=DATE:" + start.replace(/-/g, "")]
			: ["DTSTART:" + stamp(new Date(start)), "DURATION:PT1H"]),
		"SUMMARY:" + escape(summary),
		...(address ? ["LOCATION:" + escape(address)] : []),
		"END:VEVENT",
		"END:VCALENDAR",
		"",
	];
	// Calendar lines are limited to 75 UTF-8 bytes, including continuation spaces.
	const encoder = new TextEncoder();
	const file = lines
		.map((line) => {
			let folded = "", bytes = 0;
			for (const char of line) {
				const size = encoder.encode(char).length;
				if (bytes + size > 75) {
					folded += "\r\n ";
					bytes = 1;
				}
				folded += char;
				bytes += size;
			}
			return folded;
		})
		.join("\r\n");
	const link = $("#" + id + "Calendar");
	if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
	link.href = URL.createObjectURL(
		new Blob([file], { type: "text/calendar;charset=utf-8" }),
	);
	link.setAttribute("aria-label", kn ? summary + " ದಿನಾಂಕವನ್ನು ಕ್ಯಾಲೆಂಡರ್‌ಗೆ ಸೇರಿಸಿ" : "Add " + summary + " to calendar");
}
function updateLabels(kn) {
	for (const attr of ["aria-label", "title", "alt"]) {
		for (const el of document.querySelectorAll("[data-kn-" + attr + "]")) {
			const original = "data-en-" + attr;
			if (!el.hasAttribute(original)) el.setAttribute(original, el.getAttribute(attr));
			el.setAttribute(attr, el.getAttribute(kn ? "data-kn-" + attr : original));
		}
	}
}

function updateContent(data, kn) {
	document.documentElement.lang = kn ? "kn" : "en";
	const button = $("#language");
	button.lang = kn ? "en" : "kn";
	$("#language span").textContent = kn ? "English" : "ಕನ್ನಡ";
	button.setAttribute("aria-label", kn ? "Switch to English" : "ಕನ್ನಡಕ್ಕೆ ಬದಲಿಸಿ");
	for (const el of document.querySelectorAll("[data-kn]")) {
		el.dataset.en ??= el.textContent;
		el.textContent = kn ? el.dataset.kn : el.dataset.en;
	}
	updateLabels(kn);
	status(!player.paused);
	const details = kn ? data.kn : data.en;
	const { groom, bride, wedding_venue: venue } = details;

	const {
		wedding_date,
		mehendi_date,
		wedding_muhurath,
		wedding_venue_plus_code: code,
	} = data;
	for (const value of [
		venue,
		code,
		...[groom, bride].flatMap((p) => [
			p.name,
			p.father_name,
			p.mother_name,
			p.address,
		]),
	]) {
		if (typeof value !== "string" || !value.trim())
			throw Error("Incomplete invitation details");
	}
	const date = checkDate(wedding_date, kn);
	const mehendi = checkDate(mehendi_date, kn);
	const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(
		wedding_muhurath.trim(),
	);
	if (!match) throw Error("Invalid wedding time");
	const hour =
		(Number(match[1]) % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0);
	const start =
		wedding_date +
		"T" +
		String(hour).padStart(2, "0") +
		":" +
		match[2] +
		":00+05:30";
	const and = kn ? " ಮತ್ತು " : " & ";
	const names = groom.name + and + bride.name;
	const period = hour < 5 ? "ರಾತ್ರಿ" : hour < 12 ? "ಬೆಳಿಗ್ಗೆ"
		: hour < 16 ? "ಮಧ್ಯಾಹ್ನ" : hour < 19 ? "ಸಂಜೆ" : "ರಾತ್ರಿ";
	const time = kn
		? period + " " + match[1] + ":" + match[2] + " IST"
		: wedding_muhurath + " IST";
	const fields = {
		date,
		time,
		names,
		venue,
		code: kn ? "ಪ್ಲಸ್ ಕೋಡ್ · " + code.split(" ")[0] : "Plus code · " + code,
		place: venue.split(",").slice(-2).join(",").trim(),
	};
	for (const role of ["groom", "bride"]) {
		const person = details[role];
		fields[role] = person.name;
		fields[role + "Parents"] =
			person.father_name + and + person.mother_name;
		fields[role + "Address"] = person.address;
	}
	document
		.querySelectorAll("[data-field]")
		.forEach((el) => {
			const value = fields[el.dataset.field];
			if (el.matches(".name-trigger")) {
				// Preserve the greeting and sparkle elements inside each button.
				if (!el.firstChild) el.append(value);
				else el.firstChild.nodeValue = value;
				el.title = kn ? value + " ಅವರಿಗೆ ಕೈ ಬೀಸಿ" : "Wave hello to " + value;
			} else el.textContent = value;
		});
	function showDate(selector, day, value) {
		const element = $(selector);
		const [weekday, ...fullDate] = day.split(", ");
		const label = document.createElement("span");
		label.className = "weekday label";
		label.textContent = weekday;
		const text = document.createElement("span");
		text.className = "full-date";
		text.textContent = fullDate.join(", ");
		element.dateTime = value;
		element.setAttribute("aria-label", day);
		element.replaceChildren(label, text);
	}
	showDate("#mehendiDate", mehendi, mehendi_date);
	showDate("#weddingDate", date, start);
	calendar("mehendi", names + (kn ? " · ಮೆಹಂದಿ" : " · Mehendi"), "", mehendi_date, kn, true);
	calendar("wedding", names + (kn ? " · ವಿವಾಹ" : " · Wedding"), venue, start, kn);
	$("#saveDate").href = $("#weddingCalendar").href;

	const title = kn ? "ವಿವಾಹ ಆಮಂತ್ರಣ" : "Wedding Invitation";
	document.title = names + " | " + title + " · " + date;
	const query = encodeURIComponent(code);
	if (!$(".venue iframe").hasAttribute("src"))
		$(".venue iframe").src =
			"https://www.google.com/maps?q=" + query + "&z=17&output=embed";
	$(".venue .btn").href =
		"https://www.google.com/maps/search/?api=1&query=" + query;
	$("#directions").href = $(".venue .btn").href;
	const url = /^https?:$/.test(location.protocol)
		? location.origin + location.pathname
		: "";
	const invitation = kn
		? `${names} ಅವರ ವಿವಾಹಕ್ಕೆ ನಿಮ್ಮನ್ನು ಆತ್ಮೀಯವಾಗಿ ಆಹ್ವಾನಿಸುತ್ತೇವೆ.\n${date} · ${time}\n${venue}`
		: `Please join us for the wedding of ${names} on ${date} at ${time} at ${venue}.`;
	const message = encodeURIComponent(invitation + "\n" + url);
	$("#whatsapp").href = "https://wa.me/?text=" + message;
	$("#email").href =
		"mailto:?subject=" +
		encodeURIComponent(names + " · " + title) +
		"&body=" +
		message;

	return start;
}

function render(data) {
	let kn = false;
	try {
		kn = localStorage.getItem("invitation-language") === "kn";
	} catch { /* Storage may be disabled. */ }
	const start = updateContent(data, kn);
	const wedding_date = data.wedding_date;
	const wedding = Date.parse(start);
	const midnight = Date.parse(wedding_date + "T00:00:00+05:30") + 86400000;
	function tick() {
		const seconds = Math.max(0, Math.ceil((wedding - Date.now()) / 1000));
		const parts = [
			Math.floor(seconds / 86400),
			Math.floor(seconds / 3600) % 24,
			Math.floor(seconds / 60) % 60,
			seconds % 60,
		];
		document.querySelectorAll(".timer span").forEach((el, i) => {
			const value = String(parts[i]).padStart(2, "0");
			if (el.textContent !== value) {
				el.textContent = value;
				el.classList.add("changed");
				el.onanimationend = () => el.classList.remove("changed");
			}
		});
		if (seconds) setTimeout(tick, 1000);
		else {
			$(".timer").style.display = "none";
			$("#countTitle").textContent =
				Date.now() < midnight
					? (kn ? "ಇಂದು ನಮ್ಮ ಮದುವೆ!" : "Today is our wedding day!")
					: (kn ? "ನಿಮ್ಮ ಆಶೀರ್ವಾದಕ್ಕೆ ಧನ್ಯವಾದಗಳು" : "Thank you for your blessings");
		}
	}
	tick();
	const welcome = wireGreetings();
	const opening = openLetter(welcome);
	animate();
	if (kn) updateLabels(kn);
	$("#language").onclick = () => {
		kn = !kn;
		updateContent(data, kn);
		if (Date.now() >= wedding) tick();
		try {
			localStorage.setItem("invitation-language", document.documentElement.lang);
		} catch { /* Switching still works for this visit. */ }
	};
	return opening;
}

async function loadInvitation(file) {
	const loader = $("#loading");
	loader.classList.add("busy");
	document.documentElement.classList.add("unsealing");
	$("#local").hidden = true;
	$("#notice").textContent = "Opening the invitation…";
	try {
		if (file)
			return await render(
				JSON.parse((await file.text()).replace(/^\uFEFF/, "")),
			);
		const response = await fetch("./data.json", {
			cache: "no-store",
		});
		if (!response.ok) throw Error("data.json " + response.status);
		await render(await response.json());
	} catch (error) {
		console.error(error);
		loader.classList.remove("busy", "opening");
		document.documentElement.classList.remove("unsealing");
		$("#local").hidden = !file;
		$("#notice").textContent = file
			? "Please check the details in data.json and select it again."
			: "We couldn’t load the invitation. Please refresh or try again later.";
		$("#retry").hidden = !!file;
	}
}
if (location.protocol === "file:") {
	$("#notice").textContent =
		"Select data.json from the invitation folder to preview the page.";
	$("#local").hidden = false;
	$("#local").onchange = (event) => {
		const file = event.target.files[0];
		if (file) loadInvitation(file);
		event.target.value = "";
	};
} else loadInvitation();
$("#retry").onclick = () => location.reload();
