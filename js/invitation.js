"use strict";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
	weekday: "long",
	day: "numeric",
	month: "long",
	year: "numeric",
	timeZone: "Asia/Kolkata",
});
function checkDate(value) {
	const day = new Date(value + "T00:00:00Z");
	if (day.toISOString().slice(0, 10) !== value) throw Error("Invalid date");
	return dateFormat.format(day);
}
function calendar(id, summary, address, start, allDay = false) {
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
	const file = lines
		.map((line) => line.replace(/(.{65})(?=.)/gu, "$1\r\n "))
		.join("\r\n");
	const link = $("#" + id + "Calendar");
	link.href = URL.createObjectURL(
		new Blob([file], { type: "text/calendar;charset=utf-8" }),
	);
	link.setAttribute("aria-label", "Add " + summary + " to calendar");
}
function render(data) {
	const {
		groom,
		bride,
		wedding_date,
		mehendi_date,
		wedding_muhurath,
		wedding_venue: venue,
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
	const date = checkDate(wedding_date);
	const mehendi = checkDate(mehendi_date);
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
	const names = groom.name + " & " + bride.name;
	const time = wedding_muhurath + " IST";
	const fields = {
		date,
		time,
		names,
		venue,
		code: "Plus code · " + code,
		place: venue.split(",").slice(-2).join(",").trim(),
	};
	for (const role of ["groom", "bride"]) {
		const person = data[role];
		fields[role] = person.name;
		fields[role + "Parents"] =
			person.father_name + " & " + person.mother_name;
		fields[role + "Address"] = person.address;
	}
	document
		.querySelectorAll("[data-field]")
		.forEach((el) => (el.textContent = fields[el.dataset.field]));
	function showDate(selector, day, value) {
		const element = $(selector);
		const [weekday, fullDate] = day.split(", ");
		const label = document.createElement("span");
		label.className = "weekday label";
		label.textContent = weekday;
		const text = document.createElement("span");
		text.className = "full-date";
		text.textContent = fullDate;
		element.dateTime = value;
		element.setAttribute("aria-label", day);
		element.replaceChildren(label, text);
	}
	showDate("#mehendiDate", mehendi, mehendi_date);
	showDate("#weddingDate", date, start);
	calendar("mehendi", names + " · Mehendi", "", mehendi_date, true);
	calendar("wedding", names + " · Wedding", venue, start);
	$("#saveDate").href = $("#weddingCalendar").href;

	document.title = names + " | Wedding Invitation · " + date;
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
	const message = encodeURIComponent(
		"Please join us for the wedding of " +
			names +
			" on " +
			date +
			" at " +
			time +
			" at " +
			venue +
			".\n" +
			url,
	);
	$("#whatsapp").href = "https://wa.me/?text=" + message;
	$("#email").href =
		"mailto:?subject=" +
		encodeURIComponent(names + " · Wedding Invitation") +
		"&body=" +
		message;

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
					? "Today is our wedding day!"
					: "Thank you for your blessings";
		}
	}
	tick();
	const welcome = wireGreetings();
	const opening = openLetter(welcome);
	animate();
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
